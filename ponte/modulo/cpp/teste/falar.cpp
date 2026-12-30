// Prova da ponte fora do app: abre uma vez e fala várias frases. uso: falar motor.gguf dec.gguf threads saida voz.npy texto [voz.npy texto]...
#include "pdfanimado_voz.h"
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <string>
int main(int c, char** v) {
  if (c < 7) return 2;
  using R = std::chrono::steady_clock; char e[512] = {0}; auto t = R::now(); auto s = [&] { double d = std::chrono::duration<double>(R::now() - t).count(); t = R::now(); return d; };
  if (pv_falar("oi", v[5], 1, 0, "/dev/null", nullptr, e, 512) != 1) { puts("ERRO: falou sem abrir"); return 1; }
  pv_economia(getenv("ECO") != nullptr);
  if (pv_abrir(v[1], v[2], atoi(v[3]), e, 512)) { printf("ERRO %s\n", e); return 1; }
  printf("abrir %.2f s\n", s());
  for (int i = 5, k = 1; i + 1 < c; i += 2, k++) {
    double a = 0; std::string o = std::string(v[4]) + "-" + std::to_string(k) + ".wav";
    if (pv_falar(v[i + 1], v[i], 7, 0, o.c_str(), &a, e, 512)) { printf("ERRO %s\n", e); return 1; }
    printf("frase %d: %.2f s de fala em %.2f s\n", k, a, s());
  }
  if (pv_falar("oi", "/nao/existe.npy", 1, 0, "/dev/null", nullptr, e, 512) != 1) { puts("ERRO: aceitou voz inexistente"); return 1; }
  pv_fechar(); return pv_aberto();
}
