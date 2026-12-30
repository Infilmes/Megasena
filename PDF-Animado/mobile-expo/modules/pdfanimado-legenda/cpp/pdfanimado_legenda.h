// API C pequena da legenda pela fala: whisper.cpp (MIT) com o Parakeet TDT 0.6B v3 da NVIDIA (CC-BY-4.0).
#pragma once
#ifdef __cplusplus
extern "C" {
#endif
typedef void (*pl_progresso)(void* quem, double fracao);
// Lê um WAV PCM 16 kHz mono de 16 bits e devolve uma palavra por linha: "inicio_ms\tfim_ms\tpalavra\n" (liberar com pl_liberar).
// Abre o modelo, transcreve em trechos cortados nas pausas e fecha: a memória volta ao aparelho no fim.
// Devolve NULL em erro; erro começa com "CANCELADO" quando pl_cancelar foi chamado.
char* pl_transcrever(const char* modelo, const char* wav, int threads, pl_progresso p, void* quem, char* erro, int tamanho_erro);
void pl_cancelar(void);
void pl_liberar(char* texto);
#ifdef __cplusplus
}
#endif
