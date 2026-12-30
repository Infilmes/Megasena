// Prova fora do app. uso: ouvir modelo som.wav threads
#include "pdfanimado_legenda.h"
#include <cstdio>
#include <cstdlib>
int main(int c, char** v) {
  if (c < 4) return 2;
  char e[512] = {0};
  if (pl_transcrever(v[1], "/nao/existe.wav", 2, nullptr, nullptr, e, 512)) { puts("ERRO: leu arquivo inexistente"); return 1; }
  char* t = pl_transcrever(v[1], v[2], atoi(v[3]), [](void*, double f) { fprintf(stderr, "%.0f%% ", f * 100); }, nullptr, e, 512);
  if (!t) { printf("ERRO %s\n", e); return 1; }
  fputs(t, stdout); pl_liberar(t); return 0;
}
