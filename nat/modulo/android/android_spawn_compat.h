// O Bionic só declara posix_spawn* a partir do Android 9 (API 28); o app aceita Android 8 (API 26). O motor de
// imagem nunca usa o caminho de vídeo/ffmpeg que chama essas funções; aqui elas são declaradas como "weak" para o
// stable-diffusion.cpp compilar. Em aparelho com Android 8 a chamada nunca acontece no Ilustrar.
#pragma once
#if defined(__ANDROID__) && __ANDROID_API__ < 28
#include <spawn.h>
#ifdef __cplusplus
extern "C" {
#endif
int posix_spawn(pid_t*, const char*, const posix_spawn_file_actions_t*, const posix_spawnattr_t*, char* const[], char* const[]) __attribute__((weak));
int posix_spawnp(pid_t*, const char*, const posix_spawn_file_actions_t*, const posix_spawnattr_t*, char* const[], char* const[]) __attribute__((weak));
int posix_spawn_file_actions_init(posix_spawn_file_actions_t*) __attribute__((weak));
int posix_spawn_file_actions_destroy(posix_spawn_file_actions_t*) __attribute__((weak));
int posix_spawn_file_actions_adddup2(posix_spawn_file_actions_t*, int, int) __attribute__((weak));
int posix_spawn_file_actions_addclose(posix_spawn_file_actions_t*, int) __attribute__((weak));
int posix_spawn_file_actions_addopen(posix_spawn_file_actions_t*, int, const char*, int, mode_t) __attribute__((weak));
int posix_spawnattr_init(posix_spawnattr_t*) __attribute__((weak));
int posix_spawnattr_destroy(posix_spawnattr_t*) __attribute__((weak));
#ifdef __cplusplus
}
#endif
#endif
