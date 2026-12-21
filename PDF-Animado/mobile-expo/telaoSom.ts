// Som do Telão 3D, sintetizado no próprio app (nenhuma gravação de terceiros): miado por síntese
// aditiva com formantes que vão de "i" a "a" a "u", rugido grave com aspereza, batidas de asa e
// sopro de fogo com ruído filtrado. Tudo determinístico e sincronizado com eventosDeSom() do roteiro.
import {DURACAO_MS, eventosDeSom, type EventoSom, type Personagem} from './telaoCena.ts';

export const TAXA_SOM = 44100;

function aleatorio(semente: number) { let a = semente >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const lerp = (a: number, b: number, x: number) => a + (b - a) * x;
/** Curva por pontos [fração, valor]. */
function curva(x: number, k: [number, number][]) { if (x <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (x <= k[i][0]) { const [a, va] = k[i - 1], [b, vb] = k[i]; return lerp(va, vb, (x - a) / (b - a)); } return k[k.length - 1][1]; }

/** Filtro passa-faixa/passa-baixa (biquad RBJ) para o ruído. */
class Biquad {
  b0 = 0; b1 = 0; b2 = 0; a1 = 0; a2 = 0; x1 = 0; x2 = 0; y1 = 0; y2 = 0;
  ajustar(tipo: 'faixa' | 'baixa', f: number, q: number) {
    const w = 2 * Math.PI * Math.min(f, TAXA_SOM * 0.45) / TAXA_SOM, al = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + al;
    if (tipo === 'faixa') { this.b0 = al / a0; this.b1 = 0; this.b2 = -al / a0; } else { this.b0 = (1 - c) / 2 / a0; this.b1 = (1 - c) / a0; this.b2 = (1 - c) / 2 / a0; }
    this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
  }
  passo(x: number) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}

/** Voz por formantes: f0(x) e formantes [freq, largura, ganho](x), x de 0 a 1. */
function voz(saida: Float32Array, inicio: number, n: number, f0: (x: number) => number, formantes: (x: number) => [number, number, number][], env: (x: number) => number, aspereza: number, sorte: () => number, fMax = 5000) {
  const fases = new Float64Array(64); let jit = 0;
  for (let i = 0; i < n && inicio + i < saida.length; i++) {
    const x = i / n; jit += (sorte() - 0.5) * 0.08; jit *= 0.97;
    const f = f0(x) * (1 + jit * aspereza), fs = formantes(x), e = env(x); let s = 0;
    for (let k = 1; k < 64 && k * f < fMax; k++) {
      let a = 0.04 / k; for (const [fc, bw, gn] of fs) a += gn * Math.exp(-(((k * f - fc) / bw) ** 2));
      fases[k] += 2 * Math.PI * k * f / TAXA_SOM; s += a * Math.sin(fases[k]);
    }
    if (aspereza > 0) s = Math.tanh(s * (1 + aspereza * 2)) * 0.8;
    saida[inicio + i] += s * e;
  }
}

function ruido(saida: Float32Array, inicio: number, n: number, tipo: 'faixa' | 'baixa', freq: (x: number) => number, q: number, env: (x: number) => number, sorte: () => number) {
  const bq = new Biquad();
  for (let i = 0; i < n && inicio + i < saida.length; i++) { const x = i / n; if (i % 64 === 0) bq.ajustar(tipo, freq(x), q); saida[inicio + i] += bq.passo(sorte() * 2 - 1) * env(x); }
}

const ataque = (a: number, r: number) => (x: number) => Math.min(1, x / a, (1 - x) / r);

function tocar(saida: Float32Array, ev: EventoSom, sorte: () => number) {
  const ini = Math.round(ev.ms * TAXA_SOM / 1000), n = Math.round(ev.duracaoMs * TAXA_SOM / 1000);
  if (ev.tipo === 'miau') {
    voz(saida, ini, n, x => curva(x, [[0, 470], [0.35, 760], [0.75, 560], [1, 420]]) * (1 + 0.018 * Math.sin(x * 2 * Math.PI * 5.5)),
      x => [[curva(x, [[0, 320], [0.4, 900], [1, 380]]), 220, 1.0], [curva(x, [[0, 2300], [0.4, 1500], [1, 850]]), 320, 0.55], [3000, 500, 0.18]],
      ataque(0.06, 0.25), 0.05, sorte);
    ruido(saida, ini, Math.round(n * 0.3), 'faixa', () => 3500, 1.2, x => 0.05 * (1 - x), sorte);
  } else if (ev.tipo === 'mrr') {
    voz(saida, ini, n, x => curva(x, [[0, 380], [0.5, 520], [1, 460]]) * (1 + 0.06 * Math.sin(x * 2 * Math.PI * 22)),
      () => [[500, 200, 1], [1200, 300, 0.4]], ataque(0.1, 0.3), 0.1, sorte);
  } else if (ev.tipo === 'rugido') {
    voz(saida, ini, n, x => curva(x, [[0, 80], [0.2, 118], [0.6, 96], [1, 62]]), x => [[curva(x, [[0, 500], [0.3, 760], [1, 520]]), 260, 1.1], [1150, 380, 0.7], [2500, 600, 0.3]],
      x => ataque(0.08, 0.35)(x) * (0.8 + 0.2 * Math.sin(x * 2 * Math.PI * 30)), 0.9, sorte, 3500);
    ruido(saida, ini, n, 'faixa', x => curva(x, [[0, 600], [0.3, 900], [1, 500]]), 0.8, x => 0.55 * ataque(0.1, 0.4)(x), sorte);
  } else if (ev.tipo === 'asa') {
    ruido(saida, ini, n, 'baixa', x => lerp(900, 260, x), 0.9, x => 0.9 * Math.sin(Math.PI * Math.min(1, x * 1.3)) ** 2, sorte);
  } else {
    ruido(saida, ini, n, 'faixa', x => curva(x, [[0, 1200], [0.2, 2200], [1, 900]]), 0.6, x => 0.45 * ataque(0.12, 0.3)(x), sorte);
    ruido(saida, ini, n, 'baixa', () => 300, 0.7, x => 0.6 * ataque(0.08, 0.3)(x), sorte);
    for (let k = 0; k < 40; k++) { const p = ini + Math.floor(sorte() * n); for (let j = 0; j < 90 && p + j < saida.length; j++) saida[p + j] += (sorte() * 2 - 1) * 0.25 * (1 - j / 90); }
  }
}

/** Amostras PCM (−1..1) da faixa inteira do personagem (uma volta do laço). */
export function amostrasDoTelao(p: Personagem): Float32Array {
  const saida = new Float32Array(Math.round(DURACAO_MS[p] * TAXA_SOM / 1000)), sorte = aleatorio(p === 'gato' ? 7 : 11);
  for (const ev of eventosDeSom(p)) tocar(saida, ev, sorte);
  // ambiente bem baixo (o "zumbido" do telão), para não ficar mudo entre os sons
  const amb = new Biquad(); amb.ajustar('baixa', 180, 0.7);
  for (let i = 0; i < saida.length; i++) saida[i] += amb.passo(sorte() * 2 - 1) * 0.05;
  let pico = 0; for (const v of saida) pico = Math.max(pico, Math.abs(v));
  const g = pico > 0 ? 0.85 / pico : 1; for (let i = 0; i < saida.length; i++) saida[i] *= g;
  return saida;
}

/** WAV PCM 16 bits mono (formato que o Animar, o leitor do PDF e o vídeo MP4 já aceitam). */
export function wavPCM16(amostras: Float32Array, taxa = TAXA_SOM): Uint8Array {
  const dados = amostras.length * 2, b = new Uint8Array(44 + dados), v = new DataView(b.buffer), txt = (o: number, s: string) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  txt(0, 'RIFF'); v.setUint32(4, 36 + dados, true); txt(8, 'WAVE'); txt(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, taxa, true); v.setUint32(28, taxa * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); txt(36, 'data'); v.setUint32(40, dados, true);
  for (let i = 0; i < amostras.length; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, amostras[i])) * 32767), true);
  return b;
}

export function somDoTelao(p: Personagem): Uint8Array { return wavPCM16(amostrasDoTelao(p)); }
