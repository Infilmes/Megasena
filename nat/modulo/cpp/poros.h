// Textura de pele na ampliação do rascunho (384 -> 768). Sem isto o acabamento em um passo alisa a pele ("cara de Photoshop",
// reprovado pela proprietária em 31/12/2026). Manchinhas suaves do tamanho de poro, só na pele e fora dos lábios, dão ao motor de
// onde criar textura; prova: runs 53041175730 (grão simples vira trama de tecido) e 53046931703 (poro, aprovado para teste).
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>
namespace poros {
inline void borrar(std::vector<float>& v, int w, int h, float s) {
  int n = std::max(1, (int)std::ceil(s * 3)); std::vector<float> k(2 * n + 1), t(v.size()); float soma = 0;
  for (int i = -n; i <= n; i++) soma += k[i + n] = std::exp(-(float)(i * i) / (2 * s * s));
  for (float& x : k) x /= soma;
  for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { float a = 0; for (int i = -n; i <= n; i++) a += k[i + n] * v[(size_t)y * w + std::clamp(x + i, 0, w - 1)]; t[(size_t)y * w + x] = a; }
  for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { float a = 0; for (int i = -n; i <= n; i++) a += k[i + n] * t[(size_t)std::clamp(y + i, 0, h - 1) * w + x]; v[(size_t)y * w + x] = a; }
}
/** px: RGB de 8 bits, já no tamanho final. forca: 6 = a da prova. */
inline void aplicar(unsigned char* px, int w, int h, float forca, uint64_t semente) {
  if (!(forca > 0) || w < 16 || h < 16) return;
  const size_t n = (size_t)w * h; std::vector<float> m(n), g(n); std::vector<float> razao;
  auto pele = [&](size_t i) { float r = px[i * 3], G = px[i * 3 + 1], b = px[i * 3 + 2], y = .299f * r + .587f * G + .114f * b, cb = 128 + .564f * (b - y), cr = 128 + .713f * (r - y); return y > 30 && cr > 135 && cr < 190 && cb > 70 && cb < 128; };
  // Duas medidas que quase não mudam com a sombra: rosado (lábio tem mais azul que a pele) e claro sem cor (dente, olho).
  auto rosa = [&](size_t i) { return (px[i * 3 + 1] - (float)px[i * 3 + 2]) / std::max(1.f, (float)px[i * 3]); };
  auto palido = [&](size_t i) { return px[i * 3 + 1] / std::max(1.f, (float)px[i * 3]); };
  std::vector<float> palidos;
  for (size_t i = 0; i < n; i++) if (pele(i)) { m[i] = 1; if (i % 7 == 0) razao.push_back(rosa(i)), palidos.push_back(palido(i)); }
  if (razao.size() < 40) return;
  // Comparação com a pele da própria pessoa: vale para qualquer tom.
  auto meio = [](std::vector<float>& v) { std::nth_element(v.begin(), v.begin() + v.size() / 2, v.end()); return v[v.size() / 2]; };
  const float mr = meio(razao), mp = meio(palidos), corteDente = std::min(.9f, mp + .15f);
  for (size_t i = 0; i < n; i++) if (m[i] > 0 && (rosa(i) < .62f * mr || (rosa(i) < .8f * mr && palido(i) < mp - .07f) || palido(i) > corteDente)) m[i] = 0;
  borrar(m, w, h, 3); for (float& x : m) x = std::clamp((x - .5f) * 2.5f, 0.f, 1.f); borrar(m, w, h, 2);
  uint64_t s = semente * 0x9E3779B97F4A7C15ull + 1; auto u = [&] { s ^= s << 13; s ^= s >> 7; s ^= s << 17; return (float)((s >> 11) * (1.0 / 9007199254740992.0)); };
  for (float& x : g) x = u() + u() + u() + u() - 2;
  borrar(g, w, h, 1.2f); double q = 0; for (float x : g) q += (double)x * x; const float dp = (float)std::sqrt(q / n); if (!(dp > 0)) return;
  for (size_t i = 0; i < n; i++) if (m[i] > .01f) {
    float x = g[i] / dp; x = (x < 0 ? x * 1.3f : x * .7f) * forca * m[i]; // poro é mais escuro que a pele em volta
    for (int c = 0; c < 3; c++) px[i * 3 + c] = (unsigned char)std::clamp(px[i * 3 + c] + x, 0.f, 255.f);
  }
}
}
