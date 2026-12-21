// Motor Rápido (42 vozes pt-BR, Apache-2.0) rodando no aparelho com ONNX Runtime, sem internet.
// Mesmo cálculo de rapido/model.py: texto -> durações -> condição da voz -> 8 passos (ponto médio,
// guia 4) -> decodificador 48 kHz. A biblioteca ONNX é passada de fora: onnxruntime-react-native no
// celular, onnxruntime-node no teste de conferência.
import { normalizar, codificar, frases, layoutPalavras, layoutQuadros, ruido } from './rapidoTexto.ts';

type Tensor = { data: ArrayLike<number> | BigInt64Array; dims: readonly number[] };
type Sessao = { run(feeds: Record<string, unknown>): Promise<Record<string, Tensor>> };
export type Ort = { Tensor: new (tipo: string, dados: unknown, dims: number[]) => unknown };
export type Config = { falantes: string[]; taxa: number; lat_mean: number[]; lat_std: number[]; passos: number; guia: number };
export type Partes = { texto: Sessao; condicao: Sessao; velocidade: Sessao; decodificador: Sessao };

const i64 = (ort: Ort, v: number[], dims: number[]) => new ort.Tensor('int64', BigInt64Array.from(v.map(BigInt)), dims);
const f32 = (ort: Ort, v: Float32Array, dims: number[]) => new ort.Tensor('float32', v, dims);

export function criarMotor(ort: Ort, p: Partes, cfg: Config) {
  const D = 64;

  async function frase(texto: string, voz: number, opc: { velocidade?: number; semente?: number; ruido?: Float32Array } = {}): Promise<Float32Array> {
    const t = normalizar(texto); if (!t) return new Float32Array(0);
    const ids = codificar(t), L = ids.length;
    const { cw, ws } = layoutPalavras(ids);
    const r1 = await p.texto.run({ ids: i64(ort, ids, [1, L]) });
    const dur = r1.dur.data as Float32Array;
    const { fw, fp } = layoutQuadros(cw, dur, opc.velocidade ?? 1); const T = fw.length;
    const cond = (await p.condicao.run({ h: r1.h, dur: r1.dur, cw: i64(ort, cw, [1, L]), ws: i64(ort, ws, [1, L]),
      fw: i64(ort, fw, [1, T]), fp: f32(ort, fp, [1, T]), spk: i64(ort, [voz], [1]) })).cond.data as Float32Array;
    const n = T * D, c2 = new Float32Array(2 * cond.length); c2.set(cond);     // [com voz, sem voz] para a guia
    const g = cfg.guia;
    async function vel(x: Float32Array, tt: number): Promise<Float32Array> {
      const xx = new Float32Array(2 * n); xx.set(x); xx.set(x, n);
      const v = (await p.velocidade.run({ x: f32(ort, xx, [2, T, D]), cond: f32(ort, c2, [2, T, cond.length / T]), t: f32(ort, Float32Array.of(tt, tt), [2]) })).v.data as Float32Array;
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = v[n + i] + g * (v[i] - v[n + i]);
      return out;
    }
    let x = opc.ruido ? Float32Array.from(opc.ruido) : ruido(n, opc.semente ?? 0);
    const passos = cfg.passos;
    for (let k = 0; k < passos; k++) {
      const a = k / passos, b = (k + 1) / passos, h = b - a;
      const v1 = await vel(x, a); const meio = new Float32Array(n);
      for (let i = 0; i < n; i++) meio[i] = x[i] + (h / 2) * v1[i];
      const v2 = await vel(meio, (a + b) / 2);
      for (let i = 0; i < n; i++) x[i] = x[i] + h * v2[i];
    }
    // Decodifica em blocos de 32 quadros com 8 de sobra de cada lado: mesmo som (dif. ~1e-5) e
    // muito menos memória (o decodificador inteiro de uma vez passava de 1 GB, o iPhone fechava a página).
    const BLOCO = 32, SOBRA = 8; let porQuadro = 0; const pedacos: Float32Array[] = [];
    for (let a = 0; a < T; a += BLOCO) {
      const s = Math.max(0, a - SOBRA), e = Math.min(T, a + BLOCO + SOBRA), L = e - s;
      const z = new Float32Array(D * L);                                     // [1, 64, L]
      for (let tq = 0; tq < L; tq++) for (let d = 0; d < D; d++) z[d * L + tq] = x[(s + tq) * D + d] * cfg.lat_std[d] + cfg.lat_mean[d];
      const y = (await p.decodificador.run({ z: f32(ort, z, [1, D, L]) })).audio.data as Float32Array;
      porQuadro = y.length / L;
      pedacos.push(y.slice((a - s) * porQuadro, (a - s + Math.min(BLOCO, T - a)) * porQuadro));
    }
    const audio = new Float32Array(pedacos.reduce((t, q) => t + q.length, 0)); let o = 0;
    for (const q of pedacos) { audio.set(q, o); o += q.length; }
    return audio;
  }

  return {
    vozes: cfg.falantes.length, taxa: cfg.taxa, frase,
    /** Fala um texto longo frase a frase; entrega cada pedaço assim que fica pronto. */
    async falar(texto: string, voz: number, aoPedaco: (audio: Float32Array, i: number, total: number) => void | Promise<void>, opc?: { velocidade?: number }) {
      const lista = frases(texto);
      for (let i = 0; i < lista.length; i++) await aoPedaco(await frase(lista[i], voz, { ...opc, semente: i }), i, lista.length);
    },
  };
}
