#include "pdfanimado_voz.h"
#include "ggml-cpu.h"
#include "model-paths.h"
#include "wav.h"
#include "zac.h"
#include "zonos3.h"
#include <algorithm>
#include <atomic>
#include <cstdio>
#include <cstring>
#include <memory>
#include <mutex>
#include <string>
#include <thread>

namespace {
struct Motor {
  zonos3_model lm; zac_model dec; bool tem_lm = false, tem_dec = false, economia = false; int threads = 0; std::string a, b;
  bool abrir_dec() {
    if (tem_dec) return true;
    tem_dec = true; if (!zac_load(dec, b.c_str(), false)) { tem_dec = false; return false; }
    if (ggml_backend_is_cpu(dec.backend)) ggml_backend_cpu_set_n_threads(dec.backend, threads);
    return true;
  }
  void soltar_dec() { if (economia && tem_dec) { zac_free(dec); tem_dec = false; } }
  ~Motor() { if (tem_dec) zac_free(dec); if (tem_lm) zonos3_model_free(lm); }
};
std::mutex trava;
std::unique_ptr<Motor> motor;
std::atomic<bool> cancelar{false}, aberto{false}, economia{false};
int falhar(char* e, int n, const std::string& m, int c = 1) { if (e && n > 0) snprintf(e, (size_t)n, "%s", m.c_str()); return c; }
}

extern "C" int pv_abrir(const char* a, const char* b, int threads, char* erro, int n) {
  std::lock_guard<std::mutex> l(trava);
  if (motor && motor->a == a && motor->b == b && motor->economia == economia) return 0;
  aberto = false; motor.reset();
  auto m = std::make_unique<Motor>(); m->a = a; m->b = b; m->economia = economia;
  m->threads = threads > 0 ? threads : (int)std::clamp(std::thread::hardware_concurrency() / 2, 2u, 4u);
  if (economia) setenv("PV_ECONOMIA", "1", 1); else unsetenv("PV_ECONOMIA");
  m->tem_lm = true;
  if (!zonos3_model_load(m->lm, a, false)) return falhar(erro, n, "Não foi possível abrir o motor de voz.");
  if (!economia && !m->abrir_dec()) return falhar(erro, n, "Não foi possível abrir o decodificador de voz.");
  if (ggml_backend_is_cpu(m->lm.backend)) ggml_backend_cpu_set_n_threads(m->lm.backend, m->threads);
  motor = std::move(m); aberto = true;
  return 0;
}

extern "C" int pv_falar(const char* texto, const char* voz, uint32_t semente, double ritmo, const char* saida, double* segundos, char* erro, int n) {
  std::lock_guard<std::mutex> l(trava);
  cancelar = false;
  if (!motor) return falhar(erro, n, "O motor de voz não está aberto.");
  try {
    const auto& lim = zonos3_generation();
    std::vector<int32_t> ref; std::string msg;
    if (!mp_load_reference_codes(voz, ref, msg, lim.reference_max_frames)) return falhar(erro, n, "Voz não encontrada: " + msg);
    zonos3_prompt_options o; o.reference_codes = ref.data(); o.reference_frames = (int)ref.size() / 10;
    // Mesmo volume pedido para todas as vozes (-18 LUFS); faixa e velocidade ficam a cargo do modelo.
    o.condition_buckets.assign(motor->lm.hp.cond_bucket_counts.begin(), motor->lm.hp.cond_bucket_counts.end());
    const int k = zonos3_condition_index(motor->lm, "loudness");
    if (k >= 0) { const int f = zonos3_condition_bucket(motor->lm, k, -18.0); if (f >= 0) o.condition_buckets[k] = f; }
    const int r = ritmo > 0 ? zonos3_condition_index(motor->lm, "speaking_rate") : -1;
    if (r >= 0) { const int f = zonos3_condition_bucket(motor->lm, r, ritmo); if (f >= 0) o.condition_buckets[r] = f; }
    zonos3_prompt p;
    if (!zonos3_build_prompt(motor->lm, texto, o, p, &msg)) return falhar(erro, n, "Texto não aceito: " + msg);
    const int max = std::min(lim.max_frames, (int)motor->lm.hp.n_ctx_train - p.n_rows);
    if (max < 15) return falhar(erro, n, "Frase longa demais.");
    zonos3_sampling s; s.seed = semente;
    std::vector<int32_t> novos; int fim = -1;
    const int q = zonos3_generate(motor->lm, p, max, s, 1.0f, novos, fim, true, nullptr, [](int, const int32_t*, int) { return !cancelar.load(); });
    if (cancelar) return falhar(erro, n, "Leitura cancelada.", 2);
    if (q <= 0) return falhar(erro, n, "O motor não gerou fala para este texto.");
    std::vector<int32_t> cod = zonos3_prefill_codes(motor->lm, p); cod.insert(cod.end(), novos.begin(), novos.end());
    std::vector<float> som;
    if (motor->economia) zonos3_model_descansar(motor->lm);
    struct Solta { ~Solta() { motor->soltar_dec(); } } solta;
    if (!motor->abrir_dec()) return falhar(erro, n, "Não foi possível abrir o decodificador de voz.");
    if (!zac_decode(motor->dec, cod.data(), p.prefill_frames + q, (int)motor->lm.hp.n_codebooks, fim, som)) return falhar(erro, n, "Falha ao transformar a fala em som.");
    som.erase(som.begin(), som.begin() + std::min(som.size(), (size_t)p.prefill_frames * zac_samples_per_frame(motor->dec)));
    if (som.empty()) return falhar(erro, n, "O motor devolveu silêncio.");
    const float g = zac_output_gain(motor->dec, -1.0); for (float& v : som) v *= g;
    zonos3_soft_limit(som.data(), som.size());
    if (cancelar) return falhar(erro, n, "Leitura cancelada.", 2);
    if (!wav_pcm16_write(saida, som, motor->dec.sample_rate)) return falhar(erro, n, "Não foi possível gravar o áudio.");
    if (segundos) *segundos = (double)som.size() / motor->dec.sample_rate;
    return 0;
  } catch (const std::exception& e) { return falhar(erro, n, e.what()); }
}
extern "C" void pv_economia(int l) { economia = l != 0; }
extern "C" void pv_cancelar(void) { cancelar = true; }
extern "C" void pv_fechar(void) { cancelar = true; std::lock_guard<std::mutex> l(trava); aberto = false; motor.reset(); }
extern "C" int pv_aberto(void) { return aberto ? 1 : 0; }
