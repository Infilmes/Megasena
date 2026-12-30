#include "pdfanimado_legenda.h"
#include "parakeet.h"
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

namespace {
std::mutex trava;
std::atomic<bool> cancelar{false};
constexpr int TAXA = 16000, MAX = 30 * TAXA, MIN = 20 * TAXA;
char* falhar(char* e, int n, const char* m) { if (e && n > 0) snprintf(e, (size_t)n, "%s", m); return nullptr; }

struct Wav {
  FILE* f = nullptr; int64_t amostras = 0; long inicio = 0;
  ~Wav() { if (f) fclose(f); }
  bool abrir(const char* c) {
    f = fopen(c, "rb"); if (!f) return false;
    uint8_t b[16]; if (fread(b, 1, 12, f) != 12 || memcmp(b, "RIFF", 4) || memcmp(b + 8, "WAVE", 4)) return false;
    bool fmt = false;
    while (fread(b, 1, 8, f) == 8) {
      uint32_t n; memcpy(&n, b + 4, 4);
      if (!memcmp(b, "fmt ", 4)) {
        if (n < 16 || fread(b, 1, 16, f) != 16) return false;
        uint16_t tipo, canais, bits; uint32_t taxa; memcpy(&tipo, b, 2); memcpy(&canais, b + 2, 2); memcpy(&taxa, b + 4, 4); memcpy(&bits, b + 14, 2);
        if ((tipo != 1 && tipo != 0xFFFE) || canais != 1 || taxa != (uint32_t)TAXA || bits != 16) return false;
        fmt = true; fseek(f, (long)(n - 16 + (n & 1)), SEEK_CUR);
      } else if (!memcmp(b, "data", 4)) {
        if (!fmt) return false;
        inicio = ftell(f); fseek(f, 0, SEEK_END); const int64_t resto = ftell(f) - inicio;
        amostras = std::min<int64_t>(n ? n : resto, resto) / 2; return true;
      } else fseek(f, (long)(n + (n & 1)), SEEK_CUR);
    }
    return false;
  }
  bool ler(int64_t de, int n, std::vector<float>& out) {
    std::vector<int16_t> t((size_t)n); if (fseek(f, inicio + (long)(de * 2), SEEK_SET) || fread(t.data(), 2, (size_t)n, f) != (size_t)n) return false;
    out.resize((size_t)n); for (int i = 0; i < n; i++) out[i] = t[i] / 32768.0f; return true;
  }
};
// Onde cortar: o ponto mais quieto (janela de 0,2 s) depois dos 20 s do trecho.
int corte(const std::vector<float>& x) {
  if ((int)x.size() < MAX) return (int)x.size();
  const int j = TAXA / 5; double melhor = 1e30; int onde = MAX;
  for (int i = MIN; i + j <= MAX; i += j / 2) { double e = 0; for (int k = 0; k < j; k++) e += (double)x[i + k] * x[i + k]; if (e < melhor) { melhor = e; onde = i + j / 2; } }
  return onde;
}
}

extern "C" char* pl_transcrever(const char* modelo, const char* caminho, int threads, pl_progresso prog, void* quem, char* erro, int n) {
  std::lock_guard<std::mutex> l(trava);
  cancelar = false;
  try {
    Wav w; if (!w.abrir(caminho)) return falhar(erro, n, "Não foi possível ler o som deste arquivo.");
    if (w.amostras < TAXA / 10) return falhar(erro, n, "O som deste arquivo é curto demais.");
    parakeet_log_set([](enum ggml_log_level, const char*, void*) {}, nullptr);
    auto cp = parakeet_context_default_params(); cp.use_gpu = false;
    struct Ctx { parakeet_context* c; ~Ctx() { if (c) parakeet_free(c); } } ctx{parakeet_init_from_file_with_params(modelo, cp)};
    if (!ctx.c) return falhar(erro, n, "Não foi possível abrir o reconhecedor de fala.");
    auto fp = parakeet_full_default_params(PARAKEET_SAMPLING_GREEDY);
    fp.n_threads = threads > 0 ? threads : (int)std::clamp(std::thread::hardware_concurrency() / 2, 2u, 4u);
    fp.no_context = true;
    fp.abort_callback = [](void*) { return cancelar.load(); };
    std::string saida; std::vector<float> x;
    for (int64_t pos = 0; pos < w.amostras;) {
      if (cancelar) return falhar(erro, n, "CANCELADO");
      if (!w.ler(pos, (int)std::min<int64_t>(MAX, w.amostras - pos), x)) return falhar(erro, n, "O som deste arquivo está incompleto.");
      const int c = corte(x); x.resize((size_t)c);
      float pico = 0; for (float v : x) pico = std::max(pico, std::fabs(v));
      if (pico > 0.003f && c >= TAXA / 10) {   // trecho mudo: nada a reconhecer
        const int r = parakeet_full(ctx.c, fp, x.data(), c);
        if (cancelar) return falhar(erro, n, "CANCELADO");
        if (r != 0) return falhar(erro, n, "O reconhecimento de fala falhou neste trecho.");
        const int64_t base = pos * 1000 / TAXA; std::string palavra; int64_t a = 0, b = 0;
        const auto fechar = [&] {
          size_t i = 0; while (i < palavra.size() && palavra[i] == ' ') i++;
          if (i < palavra.size()) saida += std::to_string(base + a * 10) + '\t' + std::to_string(base + std::max(b, a + 1) * 10) + '\t' + palavra.substr(i) + '\n';
          palavra.clear();
        };
        for (int s = 0; s < parakeet_full_n_segments(ctx.c); s++) for (int t = 0; t < parakeet_full_n_tokens(ctx.c, s); t++) {
          const auto d = parakeet_full_get_token_data(ctx.c, s, t);
          char txt[256]; parakeet_token_to_text(parakeet_token_to_str(ctx.c, d.id), false, txt, sizeof txt);
          for (char* q = txt; *q; q++) if (*q == '\t' || *q == '\n') *q = ' ';
          if (d.is_word_start || txt[0] == ' ') fechar();
          if (palavra.empty()) a = d.t0;
          palavra += txt; b = d.t1;
        }
        fechar();
      }
      pos += c; if (prog) prog(quem, (double)pos / (double)w.amostras);
    }
    return strdup(saida.c_str());
  } catch (const std::exception& e) { return falhar(erro, n, e.what()); }
}
extern "C" void pl_cancelar(void) { cancelar = true; }
extern "C" void pl_liberar(char* t) { free(t); }
