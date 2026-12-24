// Tradutor/intérprete PT->EN do Ilustrar com Qwen3 1.7B (Apache-2.0, Alibaba Cloud), conversão ONNX q4f16 da
// onnx-community (Transformers.js). Geração gulosa com cache de chaves/valores, em TypeScript puro: a sessão ONNX
// entra injetada (onnxruntime-react-native no celular; onnxruntime-node no teste do computador).
// O glossário de foto/moda (traducaoPt.ts) continua como reforço.
import {TokenizadorQwen} from './zimageTokenizer.ts';

export const IM_INICIO = 151644, IM_FIM = 151645, FIM_TEXTO = 151643, PENSAR = 151667, FIM_PENSAR = 151668;
export const INSTRUCAO = 'You translate Brazilian Portuguese descriptions of images into natural English for an image generator. ' +
  'Keep every detail: people, age, ethnicity, hair, eyes, skin, every piece of clothing and footwear with its color and brand, pose, hands, ' +
  'objects, colors, numbers, place, camera, lens, light and style. Understand slang, regional words and typos. ' +
  'Write one fluent English description, without explanations, notes or quotes.';

export type TensorQ = {data: unknown; dims: readonly number[]; type?: string};
export type SessaoQ = {inputNames: readonly string[]; outputNames: readonly string[]; run(feeds: Record<string, unknown>): Promise<Record<string, TensorQ>>; release?: () => Promise<void> | void};
export type OrtQ = {Tensor: new (tipo: string, dados: unknown, dims: number[]) => unknown};
export type ConfigQwen = {camadas: number; cabecasKV: number; dimCabeca: number; tipoCache: 'float16' | 'float32'};
export const CONFIG_QWEN3_17B: ConfigQwen = {camadas: 28, cabecasKV: 8, dimCabeca: 128, tipoCache: 'float16'};

/** float16 (bits) -> float32 */
export function f16paraF32(h: number) {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
  if (e === 0) return s * m * 2 ** -24;
  if (e === 31) return m ? NaN : s * Infinity;
  return s * (1 + m / 1024) * 2 ** (e - 15);
}

/** Fichas do pedido no formato de conversa do Qwen3, sem raciocínio ("<think></think>" vazio). */
export function fichasConversa(tok: TokenizadorQwen, texto: string, instrucao = INSTRUCAO) {
  const nl = tok.codificar('\n');
  return [IM_INICIO, ...tok.codificar('system\n' + instrucao), IM_FIM, ...nl,
    IM_INICIO, ...tok.codificar('user\n' + texto), IM_FIM, ...nl,
    IM_INICIO, ...tok.codificar('assistant\n'), PENSAR, ...tok.codificar('\n\n'), FIM_PENSAR, ...tok.codificar('\n\n')];
}

function maiorLogit(t: TensorQ, vocab: number) {
  const d = t.data as Float32Array | Uint16Array, n = t.dims[t.dims.length - 2], ini = (n - 1) * vocab, f16 = d instanceof Uint16Array;
  let melhor = 0, v = -Infinity;
  for (let i = 0; i < vocab; i++) { const x = f16 ? f16paraF32(d[ini + i]) : d[ini + i]; if (x > v) { v = x; melhor = i; } }
  return melhor;
}

export async function traduzirQwen(ort: OrtQ, s: SessaoQ, tok: TokenizadorQwen, texto: string, cfg: ConfigQwen = CONFIG_QWEN3_17B, maximo = 220, cancelado: () => boolean = () => false) {
  const ids = fichasConversa(tok, texto), gerados: number[] = [];
  const vazio = cfg.tipoCache === 'float16' ? new Uint16Array(0) : new Float32Array(0);
  let cache: Record<string, unknown> = {};
  for (let i = 0; i < cfg.camadas; i++) for (const k of ['key', 'value']) cache[`past_key_values.${i}.${k}`] = new ort.Tensor(cfg.tipoCache, vazio, [1, cfg.cabecasKV, 0, cfg.dimCabeca]);
  let entrada = ids, total = 0;
  for (let passo = 0; passo < maximo; passo++) {
    if (cancelado()) throw Error('Cancelado.');
    const n = entrada.length;
    const feeds: Record<string, unknown> = {...cache,
      input_ids: new ort.Tensor('int64', BigInt64Array.from(entrada.map(BigInt)), [1, n]),
      attention_mask: new ort.Tensor('int64', new BigInt64Array(total + n).fill(1n), [1, total + n])};
    if (s.inputNames.includes('position_ids')) feeds.position_ids = new ort.Tensor('int64', BigInt64Array.from(Array.from({length: n}, (_, i) => BigInt(total + i))), [1, n]);
    for (const k of Object.keys(feeds)) if (!s.inputNames.includes(k)) delete feeds[k];
    const out = await s.run(feeds);
    total += n;
    const logits = out.logits ?? out[s.outputNames[0]];
    const prox = maiorLogit(logits, logits.dims[logits.dims.length - 1]);
    cache = {};
    for (let i = 0; i < cfg.camadas; i++) for (const k of ['key', 'value']) cache[`past_key_values.${i}.${k}`] = out[`present.${i}.${k}`];
    if (prox === IM_FIM || prox === FIM_TEXTO) break;
    gerados.push(prox); entrada = [prox];
  }
  return tok.decodificar(gerados).replace(/<\/?think>/g, '').trim().replace(/^["“]|["”]$/g, '');
}
