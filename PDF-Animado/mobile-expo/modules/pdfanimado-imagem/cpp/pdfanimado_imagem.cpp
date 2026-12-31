#include "pdfanimado_imagem.h"
#include "poros.h"
#include "stable-diffusion.h"
#include <atomic>
#include <cstdio>
#include <cstring>
#include <mutex>
#include <string>
#include <vector>
#ifdef __APPLE__
#include <objc/message.h>
#include <objc/runtime.h>
extern "C" id MTLCreateSystemDefaultDevice(void);
// As contas do motor na placa pedem a família Apple7 (A14, iPhone 12 em diante, e M1). Nos anteriores
// (XS, XR, 11, SE 2) ele cairia sem aviso: ali o processador assume.
static bool placa_serve() {
  id d = MTLCreateSystemDefaultDevice();
  if (!d) return false;
  bool ok = ((BOOL(*)(id, SEL, long))objc_msgSend)(d, sel_registerName("supportsFamily:"), 1007);
  ((void (*)(id, SEL))objc_msgSend)(d, sel_registerName("release"));
  return ok;
}
#endif
#ifdef __ANDROID__
#include <android/log.h>
#endif
#define STB_IMAGE_WRITE_STATIC
#define STB_IMAGE_WRITE_IMPLEMENTATION
#include "stb_image_write.h"
#define STB_IMAGE_STATIC
#define STB_IMAGE_IMPLEMENTATION
#include "stb_image.h"
#define STB_IMAGE_RESIZE_IMPLEMENTATION
#define STB_IMAGE_RESIZE_STATIC
#include "stb_image_resize.h"

static std::mutex g_mutex;
static std::atomic<sd_ctx_t*> g_ctx{nullptr};
static std::atomic<bool> g_cancelado{false};

struct Ponte { pa_progresso cb; void* dados; };
static void progresso(const sd_generation_progress_t* p, void* d) {
  auto* b = static_cast<Ponte*>(d);
  if (b && b->cb && p) b->cb(p->stage ? p->stage : "", p->completed, p->total, b->dados);
}
static void registrar(enum sd_log_level_t nivel, const char* texto, void*) {
#ifdef __ANDROID__
  if (nivel >= SD_LOG_INFO) __android_log_print(nivel >= SD_LOG_ERROR ? ANDROID_LOG_ERROR : ANDROID_LOG_INFO, "PdfAnimadoImagem", "%s", texto ? texto : "");
#else
  (void)nivel; (void)texto;
#endif
}
static int falhar(char* erro, int n, const std::string& m) {
  if (erro && n > 0) { std::snprintf(erro, n, "%s", m.c_str()); }
  return 1;
}
#define CHECA(x, msg) do { if ((x) != SD_STATUS_OK) { const char* e = sd_get_last_error(); return falhar(erro, n_erro, std::string(msg) + ": " + (e ? e : "")); } } while (0)

extern "C" const char* pa_versao(void) { return "pdfanimado-imagem 0.1 (stable-diffusion.cpp)"; }
extern "C" void pa_cancelar(void) {
  g_cancelado = true;
  sd_ctx_t* c = g_ctx.load();
  if (c) sd_cancel_generation(c, SD_CANCEL_ALL);
}

extern "C" int pa_gerar(const pa_pedido* p, pa_progresso cb, void* dados, char* erro, int n_erro) {
  std::lock_guard<std::mutex> trava(g_mutex);
  g_cancelado = false;
  sd_set_log_callback(registrar, nullptr, false);
  if (!p || !p->dit || !p->llm || !p->vae || !p->prompt || !p->saida_png) return falhar(erro, n_erro, "pedido incompleto");
  sd_ctx_opt_t* co = sd_ctx_opt_create();
  CHECA(sd_opt_set_string((sd_opt_t*)co, "diffusion_model_path", p->dit), "dit");
  CHECA(sd_opt_set_string((sd_opt_t*)co, "llm_path", p->llm), "llm");
  CHECA(sd_opt_set_string((sd_opt_t*)co, "vae_path", p->vae), "vae");
  if (p->threads > 0) CHECA(sd_opt_set_int((sd_opt_t*)co, "n_threads", p->threads), "threads");
  CHECA(sd_opt_set_bool((sd_opt_t*)co, "enable_mmap", p->mmap != 0), "mmap");
  if (p->vae_leve && *p->vae_leve) CHECA(sd_opt_set_string((sd_opt_t*)co, "taesd_path", p->vae_leve), "vae leve");
#ifdef __APPLE__
  if (!placa_serve()) CHECA(sd_opt_set_string((sd_opt_t*)co, "backend", "cpu"), "processador");
#endif
  sd_opt_set_string((sd_opt_t*)co, "attn_type", "off,diffusion=flash");
  sd_ctx_t* ctx = nullptr;
  sd_status_t st = sd_ctx_create(co, &ctx);
  sd_opt_free((sd_opt_t*)co);
  if (st != SD_STATUS_OK || !ctx) { const char* e = sd_get_last_error(); return falhar(erro, n_erro, std::string("abrir motor: ") + (e ? e : "")); }
  g_ctx = ctx;
  Ponte ponte{cb, dados};
  sd_ctx_set_progress_callback(ctx, progresso, &ponte, nullptr);
  sd_img_gen_opt_t* io = sd_img_gen_opt_create();
  int r = 0;
  sd_tensor_t* partida = nullptr;
  auto opt = (sd_opt_t*)io;
  if (sd_opt_set_string(opt, "prompt", p->prompt) != SD_STATUS_OK || sd_opt_set_int(opt, "width", p->largura) != SD_STATUS_OK ||
      sd_opt_set_int(opt, "height", p->altura) != SD_STATUS_OK || sd_opt_set_int(opt, "sample.steps", p->passos) != SD_STATUS_OK ||
      sd_opt_set_int(opt, "seed", p->semente) != SD_STATUS_OK || sd_opt_set_float(opt, "sample.guidance.txt_cfg", 1.0) != SD_STATUS_OK ||
      sd_opt_set_bool(opt, "vae_tiling.enabled", p->vae_ladrilhos != 0) != SD_STATUS_OK) {
    const char* e = sd_get_last_error(); r = falhar(erro, n_erro, std::string("opções: ") + (e ? e : ""));
  }
  if (!r && p->partida_png && *p->partida_png) {
    int w = 0, h = 0, c = 0;
    unsigned char* px = stbi_load(p->partida_png, &w, &h, &c, 3);
    if (!px) r = falhar(erro, n_erro, "não abriu a imagem de partida");
    else {
      // A partida pode vir menor (a prévia da primeira etapa): amplia aqui para o tamanho do pedido.
      std::vector<unsigned char> maior;
      const unsigned char* dado = px;
      if (w != p->largura || h != p->altura) {
        maior.resize((size_t)p->largura * p->altura * 3);
        stbir_resize_uint8(px, w, h, 0, maior.data(), p->largura, p->altura, 0, 3);
        poros::aplicar(maior.data(), p->largura, p->altura, p->poros, (uint64_t)p->semente);
        dado = maior.data(); w = p->largura; h = p->altura;
      }
      int64_t forma[3] = {3, w, h};
      partida = sd_tensor_create(SD_TENSOR_U8, 3, forma, dado, (size_t)w * h * 3);
      stbi_image_free(px);
      if (!partida || sd_opt_set_tensor(opt, "init_image", partida) != SD_STATUS_OK || sd_opt_set_float(opt, "strength", p->forca) != SD_STATUS_OK)
        r = falhar(erro, n_erro, "imagem de partida");
    }
  }
  if (!r && partida && p->ruido > 0) {
    const float um[2] = {p->ruido, 0.f};
    if (sd_opt_set_floats(opt, "sample.sigmas", um, 2) != SD_STATUS_OK || sd_opt_set_float(opt, "strength", 0.99) != SD_STATUS_OK) r = falhar(erro, n_erro, "passo único");
  }
  sd_result_t* res = nullptr;
  if (!r) {
    st = sd_generate_image(ctx, io, &res);
    if (g_cancelado) r = 2, falhar(erro, n_erro, "cancelado");
    else if (st != SD_STATUS_OK || !res || sd_result_get_image_count(res) < 1) { const char* e = sd_get_last_error(); r = falhar(erro, n_erro, std::string("gerar: ") + (e ? e : "")); }
  }
  if (!r) {
    const sd_tensor_t* img = sd_result_get_image(res, 0);
    int c = (int)sd_tensor_dim(img, 0), w = (int)sd_tensor_dim(img, 1), h = (int)sd_tensor_dim(img, 2);
    if (sd_tensor_type(img) != SD_TENSOR_U8 || !stbi_write_png(p->saida_png, w, h, c, sd_tensor_data(img), w * c)) r = falhar(erro, n_erro, "gravar PNG");
  }
  if (res) sd_result_free(res);
  if (partida) sd_tensor_free(partida);
  sd_opt_free(opt);
  g_ctx = nullptr;
  sd_ctx_free(ctx);
  return r;
}
