// API C pequena do motor de voz do app sobre o zonos3.cpp (MIT, Zyphra) e os pesos ZONOS3-Mini (Apache-2.0).
// Usada pelo JNI (Android) e pelo Swift (iOS). Fica carregado entre as frases; pv_fechar devolve a memória.
#pragma once
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
// Abre os dois arquivos do motor. Já aberto com os mesmos arquivos: não faz nada. threads 0 = automático (até 4).
int pv_abrir(const char* motor_gguf, const char* decodificador_gguf, int threads, char* erro, int tamanho_erro);
// Fala um texto já por extenso com a voz guardada (códigos .npy) e grava WAV 44,1 kHz mono de 16 bits.
// ritmo: letras por segundo (0 = natural da voz). 0 = ok, 2 = cancelado, 1 = erro (texto em erro). segundos recebe a duração do áudio.
int pv_falar(const char* texto, const char* voz_npy, uint32_t semente, double ritmo, const char* saida_wav, double* segundos, char* erro, int tamanho_erro);
// 1 = aparelho com pouca memória: lê o modelo direto do armazenamento e só abre o decodificador na hora do som. Vale no próximo pv_abrir.
void pv_economia(int ligada);
void pv_cancelar(void);
void pv_fechar(void);
int pv_aberto(void);
#ifdef __cplusplus
}
#endif
