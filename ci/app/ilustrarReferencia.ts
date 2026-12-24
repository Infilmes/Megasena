// Imagem de referência, Editar e Aprimorar do Ilustrar: preparo das imagens (TypeScript puro, testável no computador).
import {redimensionarBicubico, type Imagem} from './profundidadeImagem.ts';
import {PIXELS} from './zimagePipeline.ts';

/** Foto qualquer (RGBA) -> largura x altura RGB 0..1 (padrão 320 x 320): recorte central na proporção e bicúbico
 *  (o que o codificador "enc" recebe para a grade da proporção escolhida). */
export function paraReferencia(img: Imagem, largura = PIXELS, altura = PIXELS): Float32Array {
  const alvo = largura / altura;
  const cw = img.width / img.height > alvo ? Math.max(1, Math.round(img.height * alvo)) : img.width;
  const ch = img.width / img.height > alvo ? img.height : Math.max(1, Math.round(img.width / alvo));
  const x0 = Math.floor((img.width - cw) / 2), y0 = Math.floor((img.height - ch) / 2), q = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < ch; y++) q.set(img.data.subarray(((y0 + y) * img.width + x0) * 4, ((y0 + y) * img.width + x0 + cw) * 4), y * cw * 4);
  const r = cw === largura && ch === altura ? {width: cw, height: ch, data: q} : redimensionarBicubico({width: cw, height: ch, data: q}, largura, altura);
  const out = new Float32Array(largura * altura * 3);
  for (let i = 0; i < largura * altura; i++) { const a = r.data[i * 4 + 3] / 255; for (let c = 0; c < 3; c++) out[i * 3 + c] = (r.data[i * 4 + c] / 255) * a + (1 - a); }
  return out;
}

/** Imagem RGB 8 bits já guardada -> RGBA (para passar por paraReferencia). */
export function rgbParaImagem(rgb: Uint8Array, largura: number, altura: number): Imagem {
  if (rgb.length !== largura * altura * 3) throw Error('Imagem com tamanho errado.');
  const data = new Uint8Array(largura * altura * 4);
  for (let i = 0; i < largura * altura; i++) { data[i * 4] = rgb[i * 3]; data[i * 4 + 1] = rgb[i * 3 + 1]; data[i * 4 + 2] = rgb[i * 3 + 2]; data[i * 4 + 3] = 255; }
  return {width: largura, height: altura, data};
}

/** Recorte (em bytes) de uma região de uma imagem largura x altura. */
export function recortarRegiao(rgb: Uint8Array, largura: number, r: {x: number; y: number; largura: number; altura: number}) {
  const out = new Uint8Array(r.largura * r.altura * 3);
  for (let y = 0; y < r.altura; y++) out.set(rgb.subarray(((r.y + y) * largura + r.x) * 3, ((r.y + y) * largura + r.x + r.largura) * 3), y * r.largura * 3);
  return {largura: r.largura, altura: r.altura, rgb: out};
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
/** Editar 0,9: a 0,6-0,8 a cor da xícara não mudava; a 0,9 mudou mantendo a cena (run 51665151180). */
export const FORCA = {referencia: 0.8, editar: 0.9, variar: 0.8};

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

/**
 * Referência de ESTILO: tira a textura fotográfica da referência (reduz para 1/fator e volta com interpolação
 * bilinear) e deixa só formas e cores. Com a textura, o img2img copiava a foto e o estilo pedido não aparecia
 * (força 0,8-0,9, runs 51597140460 e 51665151180); a 0,97 a referência era ignorada (run 51670755312).
 */
export function suavizarReferencia(rgb: Float32Array, largura: number, altura: number, fator = 8) {
  const w = Math.max(2, Math.round(largura / fator)), h = Math.max(2, Math.round(altura / fator)), p = new Float32Array(w * h * 3), out = new Float32Array(rgb.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const y0 = Math.floor(y * altura / h), y1 = Math.max(y0 + 1, Math.floor((y + 1) * altura / h)), x0 = Math.floor(x * largura / w), x1 = Math.max(x0 + 1, Math.floor((x + 1) * largura / w));
    for (let c = 0; c < 3; c++) { let soma = 0; for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) soma += rgb[(yy * largura + xx) * 3 + c]; p[(y * w + x) * 3 + c] = soma / ((y1 - y0) * (x1 - x0)); }
  }
  for (let y = 0; y < altura; y++) {
    const fy = Math.min(h - 1, Math.max(0, (y + 0.5) * h / altura - 0.5)), a = Math.floor(fy), b = Math.min(h - 1, a + 1), ty = fy - a;
    for (let x = 0; x < largura; x++) {
      const fx = Math.min(w - 1, Math.max(0, (x + 0.5) * w / largura - 0.5)), e = Math.floor(fx), d = Math.min(w - 1, e + 1), tx = fx - e;
      for (let c = 0; c < 3; c++) {
        const v = (1 - ty) * ((1 - tx) * p[(a * w + e) * 3 + c] + tx * p[(a * w + d) * 3 + c]) + ty * ((1 - tx) * p[(b * w + e) * 3 + c] + tx * p[(b * w + d) * 3 + c]);
        out[(y * largura + x) * 3 + c] = v;
      }
    }
  }
  return out;
}
