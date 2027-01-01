#include "pdfanimado_imagem.h"
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <string>
static auto t0 = std::chrono::steady_clock::now();
static double s() { return std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count(); }
static void cb(const char* e, int64_t f, int64_t t, void* d) { auto* u = (std::string*)d; std::string k = std::string(e) + (t < 50 ? std::to_string(f) : ""); if (k != *u) { *u = k; printf("%7.1fs %s %lld/%lld\n", s(), e, (long long)f, (long long)t); fflush(stdout); } }
int main(int c, char** v) { // pasta larg alt passos threads saida pedido
  std::string p = v[1], a = p + "/" + getenv("DIT"), b = p + "/" + getenv("LLM"), d = p + "/z_image_vae.safetensors", u; char erro[1024] = {0};
  pa_pedido q{}; q.dit = a.c_str(); q.llm = b.c_str(); q.vae = d.c_str(); q.prompt = v[7]; q.largura = atoi(v[2]); q.altura = atoi(v[3]); q.passos = atoi(v[4]); q.semente = getenv("SEM") ? atoi(getenv("SEM")) : 7; q.threads = atoi(v[5]); q.mmap = 1; q.vae_ladrilhos = getenv("LADR") ? atoi(getenv("LADR")) : 1; q.saida_png = v[6];
  std::string l = p + "/taef1.safetensors"; if (getenv("LEVE")) q.vae_leve = l.c_str();
  if (getenv("PARTIDA")) { q.partida_png = getenv("PARTIDA"); q.forca = (float)atof(getenv("FORCA")); }
  if (getenv("POROS")) q.poros = (float)atof(getenv("POROS"));
  if (getenv("RUIDO")) q.ruido = (float)atof(getenv("RUIDO"));
  int r = pa_gerar(&q, cb, &u, erro, sizeof erro); printf("rc=%d %.1fs %s\n", r, s(), erro); return r; }
