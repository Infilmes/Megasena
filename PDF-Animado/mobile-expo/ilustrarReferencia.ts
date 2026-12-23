// Imagem de referência, Editar e Aprimorar do Ilustrar: preparo das imagens (TypeScript puro, testável no computador).
import {redimensionarBicubico, type Imagem} from './profundidadeImagem.ts';
import {PIXELS} from './zimagePipeline.ts';

/** Foto qualquer (RGBA) -> 320 x 320 RGB 0..1: recorte central quadrado e bicúbico (o que o codificador "enc" recebe). */
export function paraReferencia(img: Imagem): Float32Array {
  const m = Math.min(img.width, img.height), x0 = Math.floor((img.width - m) / 2), y0 = Math.floor((img.height - m) / 2);
  const q = new Uint8Array(m * m * 4);
  for (let y = 0; y < m; y++) q.set(img.data.subarray(((y0 + y) * img.width + x0) * 4, ((y0 + y) * img.width + x0 + m) * 4), y * m * 4);
  const r = m === PIXELS ? {width: m, height: m, data: q} : redimensionarBicubico({width: m, height: m, data: q}, PIXELS, PIXELS);
  const out = new Float32Array(PIXELS * PIXELS * 3);
  for (let i = 0; i < PIXELS * PIXELS; i++) { const a = r.data[i * 4 + 3] / 255; for (let c = 0; c < 3; c++) out[i * 3 + c] = (r.data[i * 4 + c] / 255) * a + (1 - a); }
  return out;
}

/** RGB 8 bits -> 0..1 */
export function rgbParaFloat(rgb: Uint8Array) { const f = new Float32Array(rgb.length); for (let i = 0; i < rgb.length; i++) f[i] = rgb[i] / 255; return f; }

/** Recorte central (em bytes) na proporção pedida, de uma imagem quadrada de qualquer lado. */
export function recortarBytes(rgb: Uint8Array, lado: number, proporcao: string) {
  const [a, b] = proporcao.split(':').map(Number);
  if (!(a > 0 && b > 0)) throw Error('Proporção inválida.');
  const w = a >= b ? lado : Math.round(lado * a / b), h = a >= b ? Math.round(lado * b / a) : lado;
  const x0 = Math.floor((lado - w) / 2), y0 = Math.floor((lado - h) / 2), out = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) out.set(rgb.subarray(((y0 + y) * lado + x0) * 3, ((y0 + y) * lado + x0 + w) * 3), y * w * 3);
  return {largura: w, altura: h, rgb: out};
}

/** Força do img2img: quanto da imagem de partida é refeito (0 = nada, 1 = do zero). Valores escolhidos no teste público. */
export const FORCA = {referencia: 0.8, editar: 0.6};

/** "4 imagens • Hoje, 21:37" a partir do id (data ISO com ':' e '.' trocados por '-'). */
export function infoResultados(n: number, idMaisNovo: string | null, agora = new Date()) {
  const base = n + ' ' + (n === 1 ? 'imagem' : 'imagens');
  const m = idMaisNovo && /^(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})/.exec(idMaisNovo);
  if (!m) return base;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
  const hh = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const mesmoDia = d.toDateString() === agora.toDateString();
  const ontem = new Date(agora); ontem.setDate(agora.getDate() - 1);
  const dia = mesmoDia ? 'Hoje' : d.toDateString() === ontem.toDateString() ? 'Ontem' : String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
  return base + ' • ' + dia + ', ' + hh;
}
