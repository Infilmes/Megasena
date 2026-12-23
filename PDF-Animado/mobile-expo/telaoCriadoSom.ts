// Som opcional do "Criar meu Telão 3D", sintetizado no app (nenhuma gravação de terceiros): sopro (whoosh)
// quando algo passa voando ou sai da tela, borbulhar/escorrer grave para fios e líquidos, batidas para
// quicar/pular/cair, tilintar para chuva de objetos pequenos, estouro para explosão. Um laço da cena,
// determinístico (mesma cena = mesmo som), no mesmo tempo dos movimentos de telaoCriadoCena.ts.
import {wavPCM16, TAXA_SOM} from './telaoSom.ts';
import type {CenaCriada} from './telaoCriado.ts';

function aleatorio(semente: number) { let a = semente >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Ruído filtrado (passa-faixa de 2ª ordem) com frequência e envelope variando no tempo. */
function sopro(s: Float32Array, ms: number, durMs: number, f0: number, f1: number, q: number, ganho: number, sorte: () => number) {
  const i0 = Math.round(ms * TAXA_SOM / 1000), n = Math.round(durMs * TAXA_SOM / 1000);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n && i0 + i < s.length; i++) {
    if (i0 + i < 0) continue;
    const x = i / n, f = f0 + (f1 - f0) * x, w = 2 * Math.PI * f / TAXA_SOM, al = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + al;
    const e = Math.sin(Math.PI * Math.min(1, x * 1.6)) ** 2 * (1 - x * .3), r = sorte() * 2 - 1;
    const y = (al / a0) * r - (al / a0) * x2 - (-2 * c / a0) * y1 - ((1 - al) / a0) * y2;
    x2 = x1; x1 = r; y2 = y1; y1 = y; s[i0 + i] += y * e * ganho;
  }
}
/** Batida grave curta (seno que desce) com um pouco de ruído. */
function batida(s: Float32Array, ms: number, f: number, ganho: number, sorte: () => number, durMs = 140) {
  const i0 = Math.round(ms * TAXA_SOM / 1000), n = Math.round(durMs * TAXA_SOM / 1000); let fase = 0;
  for (let i = 0; i < n && i0 + i < s.length; i++) { const x = i / n; fase += 2 * Math.PI * f * (1 - .5 * x) / TAXA_SOM; s[i0 + i] += (Math.sin(fase) * .9 + (sorte() - .5) * .25) * Math.exp(-x * 6) * ganho; }
}
/** Tilintar (moeda, confete): dois parciais agudos que somem rápido. */
function tilim(s: Float32Array, ms: number, f: number, ganho: number) {
  const i0 = Math.round(ms * TAXA_SOM / 1000), n = Math.round(.25 * TAXA_SOM);
  for (let i = 0; i < n && i0 + i < s.length; i++) { const t = i / TAXA_SOM; s[i0 + i] += (Math.sin(2 * Math.PI * f * t) + .5 * Math.sin(2 * Math.PI * f * 2.76 * t)) * Math.exp(-t * 18) * ganho; }
}

export function amostrasDaCenaCriada(c: CenaCriada): Float32Array {
  const s = new Float32Array(Math.round(c.duracaoMs * TAXA_SOM / 1000)), D = c.duracaoMs;
  c.elementos.forEach((e, k) => {
    const sorte = aleatorio(1000 + k * 77 + e.nome.length);
    switch (e.movimento) {
      case 'voar': for (let ms = 400 + k * 300; ms < D - 600; ms += 1500 + sorte() * 900) sopro(s, ms, 650, 500, 1800, 1.3, .55, sorte); break;
      case 'nadar': for (let ms = 300; ms < D - 400; ms += 700 + sorte() * 500) batida(s, ms, 220 + sorte() * 160, .12, sorte, 60); sopro(s, 800, 3200, 250, 900, 1.6, .35, sorte); break;
      case 'aproximar': sopro(s, 1000, 2600, 300, 1400, 1.1, .6, sorte); sopro(s, 6400, 2500, 1200, 300, 1.1, .45, sorte); break;
      case 'escorrer': for (let ms = 600; ms < 8200; ms += 220 + sorte() * 300) batida(s, ms, 140 + sorte() * 90, .16, sorte, 90); sopro(s, 500, 7600, 180, 260, 2.5, .25, sorte); break;
      case 'quicar': case 'pular': for (let ms = 300 + k * 200; ms < D - 200; ms += e.movimento === 'quicar' ? 1000 : 1500) batida(s, ms, 110, .5, sorte); break;
      case 'cair': for (let ms = 1800; ms < D; ms += 2600) batida(s, ms, 80, .55, sorte, 200); break;
      case 'chover': for (let i = 0; i < 26; i++) tilim(s, sorte() * (D - 300), 1800 + sorte() * 2600, .12); break;
      case 'girar': sopro(s, 0, D, 700, 700, 6, .12, sorte); break;
      case 'explodir': batida(s, 2500, 55, 1, sorte, 600); sopro(s, 2480, 1400, 3000, 200, .7, .9, sorte); sopro(s, 7500, 2000, 200, 1500, 1, .35, sorte); break;
      case 'parado': break;
    }
  });
  let m = 0; for (const v of s) m = Math.max(m, Math.abs(v));
  if (m > .85) for (let i = 0; i < s.length; i++) s[i] *= .85 / m;
  return s;
}
export function somDaCenaCriada(c: CenaCriada): Uint8Array { return wavPCM16(amostrasDaCenaCriada(c)); }
