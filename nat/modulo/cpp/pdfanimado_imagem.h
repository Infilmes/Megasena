// API C pequena e estável do motor de imagem do PDF Animado sobre a API C do stable-diffusion.cpp (MIT).
// Usada pelo JNI (Android) e pelo Swift (iOS). Uma geração por vez; o contexto é criado e liberado a cada pedido,
// para devolver a memória ao sistema entre as etapas do app.
#pragma once
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
typedef struct {
  const char* dit;        // z_image_turbo-Q?_K.gguf
  const char* llm;        // Qwen3-4B-Instruct-2507-Q4_K_M.gguf
  const char* vae;        // vae do Z-Image (safetensors)
  const char* prompt;
  int largura, altura, passos;
  int64_t semente;
  int threads;            // 0 = automático
  int mmap;               // 1 = pesos mapeados do arquivo (memória própria ~0,7 GB no CI)
  int vae_ladrilhos;      // 1 = VAE em ladrilhos
  const char* saida_png;  // caminho do PNG de saída
  const char* partida_png;// opcional: imagem de partida (Editar/Variar)
  float forca;            // 0..1 com partida
  float ruido;            // >0 com partida: acabamento em um passo só, começando neste ruído (0..1)
  float poros;            // >0 com partida menor: textura de pele na ampliação (6 = padrão); 0 = sem
  const char* vae_leve;   // opcional: decodificador leve (TAEF1, MIT) no lugar do VAE completo
} pa_pedido;
// etapa: "texto", "imagem", "vae", "carregando"... ; feito/total podem ser 0 quando desconhecidos.
typedef void (*pa_progresso)(const char* etapa, int64_t feito, int64_t total, void* dados);
// 0 = ok; diferente de 0 = erro (texto em erro). 2 = cancelado.
int pa_gerar(const pa_pedido* p, pa_progresso cb, void* dados, char* erro, int tamanho_erro);
void pa_cancelar(void);
const char* pa_versao(void);
#ifdef __cplusplus
}
#endif
