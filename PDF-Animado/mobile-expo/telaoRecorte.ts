// "Criar meu Telão 3D": recorta o fundo da imagem de cada elemento (ilustração em fundo liso ou foto da galeria),
// usando a cor do fundo vinda das bordas e a profundidade neural (Depth Anything V2) juntas, e prepara o objeto
// para virar 3D: imagem recortada com transparência, grade de profundidade só do objeto e a cor média
// (usada nos fios, como o macarrão). Também junta todas as imagens numa folha única (atlas) para a cena
// viajar inteira dentro do PDF Animado. Lógica pura (testada no Node).
import type {Imagem} from './profundidadeImagem.ts';
import {redimensionarBicubico} from './profundidadeImagem.ts';
import {bytesParaBase64} from './relevo3D.ts';

export type MapaProfundidade = {width: number; height: number; normal: Uint8Array}; // 0 = longe, 255 = perto
export type Recorte = {imagem: Imagem; profundidade: {columns: number; rows: number; samples: string}; cor: string; cobertura: number;
  /** Onde o recorte fica na imagem original (pixels). */
  caixa?: {x: number; y: number; w: number; h: number}};
export const LADO_GRADE = 64, LADO_CELULA = 256;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Profundidade amostrada na posição do pixel da imagem (bilinear). */
function profundidadeNoPixel(m: MapaProfundidade, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = (x + .5) / w * m.width - .5, fy = (y + .5) / h * m.height - .5;
    const x0 = clamp(Math.floor(fx), 0, m.width - 1), y0 = clamp(Math.floor(fy), 0, m.height - 1), x1 = Math.min(m.width - 1, x0 + 1), y1 = Math.min(m.height - 1, y0 + 1);
    const ax = clamp(fx - x0, 0, 1), ay = clamp(fy - y0, 0, 1), d = m.normal;
    out[y * w + x] = (d[y0 * m.width + x0] * (1 - ax) + d[y0 * m.width + x1] * ax) * (1 - ay) + (d[y1 * m.width + x0] * (1 - ax) + d[y1 * m.width + x1] * ax) * ay;
  }
  return out;
}
/** Limiar de Otsu (0..255) de um histograma. */
export function otsu(v: ArrayLike<number>): number {
  const h = new Float64Array(256); for (let i = 0; i < v.length; i++) h[clamp(Math.round(v[i]), 0, 255)]++;
  let total = 0, soma = 0; for (let i = 0; i < 256; i++) { total += h[i]; soma += i * h[i]; }
  let sb = 0, wb = 0, melhor = 0, lim = 128;
  for (let t = 0; t < 256; t++) { wb += h[t]; if (!wb) continue; const wf = total - wb; if (!wf) break; sb += t * h[t]; const mb = sb / wb, mf = (soma - sb) / wf, e = wb * wf * (mb - mf) ** 2; if (e > melhor) { melhor = e; lim = t; } }
  return lim;
}

/**
 * Recorta o objeto. Fundo = região ligada à borda com cor parecida com a da borda (ilustração em fundo liso),
 * mais o que a profundidade diz que está longe (foto com fundo variado). Fica o maior pedaço e os pedaços
 * grandes perto dele; buracos internos são preenchidos. Borda suavizada em 1 px.
 */
export function recortarObjeto(img: Imagem, mapa: MapaProfundidade, opcoes: {tolerancia?: number} = {}): Recorte {
  const {width: w, height: h, data} = img;
  if (!(w >= 8 && h >= 8 && data.length === w * h * 4)) throw Error('Imagem do elemento inválida.');
  if (!(mapa.width >= 2 && mapa.height >= 2 && mapa.normal.length === mapa.width * mapa.height)) throw Error('Profundidade do elemento inválida.');
  const n = w * h, prof = profundidadeNoPixel(mapa, w, h);
  // cor do fundo: mediana dos pixels da borda (2 px)
  const borda: number[][] = [[], [], []];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) for (let c = 0; c < 3; c++) borda[c].push(data[(y * w + x) * 4 + c]);
  const fundo = borda.map(a => a.sort((p, q) => p - q)[a.length >> 1]);
  const variacao = borda.reduce((s, a) => s + (a[Math.floor(a.length * .9)] - a[Math.floor(a.length * .1)]), 0) / 3;
  const liso = variacao < 40; // fundo de estúdio (ilustração) ou foto com fundo variado
  const tol = opcoes.tolerancia ?? (liso ? 26 + variacao * .6 : 18);
  const dist = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = data[i * 4] - fundo[0], g = data[i * 4 + 1] - fundo[1], b = data[i * 4 + 2] - fundo[2]; dist[i] = Math.sqrt((r * r + g * g + b * b) / 3); }
  const limiteProf = otsu(prof);
  // sombra no fundo de estúdio: mais escura que o fundo, mas da mesma cor (só a luz muda; o objeto muda a cor)
  const sombra = (i: number) => {
    if (!liso) return false;
    const r = [0, 1, 2].map(c => data[i * 4 + c] / Math.max(8, fundo[c])), m = (r[0] + r[1] + r[2]) / 3;
    return m > .35 && m < 1.02 && Math.max(Math.abs(r[0] - m), Math.abs(r[1] - m), Math.abs(r[2] - m)) < .045 + (1 - m) * .05;
  };
  // profundidade do chão/fundo em cada linha (onde a cor é a do fundo): o que está acima dela é objeto,
  // mesmo branco num fundo claro (prato); sombra no chão fica na mesma profundidade do chão e sai
  const chao = new Float32Array(h).fill(-1);
  for (let y = 0; y < h; y++) { const v: number[] = []; for (let x = 0; x < w; x++) { const i = y * w + x; if (dist[i] < tol) v.push(prof[i]); } if (v.length >= 4) { v.sort((a, b) => a - b); chao[y] = v[Math.floor(v.length * .6)]; } }
  for (let y = 0, ult = -1; y < h; y++) { if (chao[y] >= 0) ult = chao[y]; else if (ult >= 0) chao[y] = ult; }
  for (let y = h - 1, ult = -1; y >= 0; y--) { if (chao[y] >= 0) ult = chao[y]; else chao[y] = ult >= 0 ? ult : limiteProf; }
  const elevado = (i: number) => liso && dist[i] > 8 && prof[i] > chao[(i / w) | 0] + 9;
  const ehFundo = (i: number) => (!elevado(i) && (dist[i] < tol || sombra(i))) || (!liso && prof[i] < limiteProf * .85) || (liso && prof[i] < limiteProf * .35 && dist[i] < tol * 2.2);
  // inundação a partir da borda
  const fora = new Uint8Array(n), fila = new Int32Array(n); let ini = 0, fim = 0;
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) { const i = y * w + x; if (!fora[i] && ehFundo(i)) { fora[i] = 1; fila[fim++] = i; } }
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) { const i = y * w + x; if (!fora[i] && ehFundo(i)) { fora[i] = 1; fila[fim++] = i; } }
  while (ini < fim) { const i = fila[ini++], x = i % w, y = (i - x) / w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && !fora[j] && ehFundo(j)) { fora[j] = 1; fila[fim++] = j; } }
  // pedaços do objeto
  const rot = new Int32Array(n).fill(-1), tam: number[] = [];
  for (let s = 0; s < n; s++) {
    if (fora[s] || rot[s] >= 0) continue;
    const k = tam.length; let c = 0; ini = fim = 0; fila[fim++] = s; rot[s] = k;
    while (ini < fim) { const i = fila[ini++], x = i % w, y = (i - x) / w; c++; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && !fora[j] && rot[j] < 0) { rot[j] = k; fila[fim++] = j; } }
    tam.push(c);
  }
  if (!tam.length) throw Error('Não achei o objeto na imagem (o fundo ocupou tudo). Tente outra imagem.');
  const maior = Math.max(...tam);
  const fica = tam.map(t => t >= Math.max(30, maior * .06));
  const mascara = new Float32Array(n);
  for (let i = 0; i < n; i++) mascara[i] = rot[i] >= 0 && fica[rot[i]] ? 1 : 0;
  let cobertura = 0; for (let i = 0; i < n; i++) cobertura += mascara[i];
  cobertura /= n;
  if (cobertura < .01) throw Error('O objeto ficou pequeno demais depois do recorte.');
  if (cobertura > .97) throw Error('Não consegui separar o objeto do fundo. Use uma imagem com fundo liso ou mais contraste.');
  // borda suave (média 3x3)
  const alfa = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) { s += mascara[Y * w + X]; c++; } } alfa[y * w + x] = mascara[y * w + x] ? s / c : s / c * .5; }
  // caixa do objeto
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mascara[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(w - 1, x1 + 2); y1 = Math.min(h - 1, y1 + 2);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, px = new Uint8Array(cw * ch * 4);
  let sr = 0, sg = 0, sbl = 0, sp = 0, lo = 255, hi = 0;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const i = (y + y0) * w + x + x0, o = (y * cw + x) * 4;
    px[o] = data[i * 4]; px[o + 1] = data[i * 4 + 1]; px[o + 2] = data[i * 4 + 2]; px[o + 3] = Math.round(alfa[i] * 255);
    if (mascara[i]) { sr += data[i * 4]; sg += data[i * 4 + 1]; sbl += data[i * 4 + 2]; sp++; if (prof[i] < lo) lo = prof[i]; if (prof[i] > hi) hi = prof[i]; }
  }
  // grade de profundidade do objeto: 0 fora; dentro, 40..255 (o objeto inteiro ganha volume, mesmo se o modelo o vê raso)
  const cols = cw >= ch ? LADO_GRADE : Math.max(2, Math.round(LADO_GRADE * cw / ch)), rows = cw >= ch ? Math.max(2, Math.round(LADO_GRADE * ch / cw)) : LADO_GRADE;
  const grade = new Uint8Array(cols * rows), faixa = Math.max(1, hi - lo);
  for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) {
    const x = x0 + Math.min(cw - 1, Math.floor((gx + .5) / cols * cw)), y = y0 + Math.min(ch - 1, Math.floor((gy + .5) / rows * ch)), i = y * w + x;
    grade[gy * cols + gx] = mascara[i] ? Math.round(40 + (prof[i] - lo) / faixa * 215) : 0;
  }
  const hex = (v: number) => Math.round(v / Math.max(1, sp)).toString(16).padStart(2, '0');
  return {imagem: {width: cw, height: ch, data: px}, profundidade: {columns: cols, rows, samples: bytesParaBase64(grade)}, cor: '#' + hex(sr) + hex(sg) + hex(sbl), cobertura, caixa: {x: x0, y: y0, w: cw, h: ch}};
}

/** Folha única (atlas) com as imagens recortadas, cada uma numa célula de até 256 x 256 (proporção mantida). */
export function montarAtlas(imagens: Imagem[]): {atlas: Imagem; posicoes: {x: number; y: number; w: number; h: number}[]} {
  if (!imagens.length || imagens.length > 8) throw Error('Número de elementos inválido.');
  const colunas = Math.min(4, imagens.length), linhas = Math.ceil(imagens.length / colunas), L = LADO_CELULA;
  const W = colunas * L, H = linhas * L, data = new Uint8Array(W * H * 4), posicoes: {x: number; y: number; w: number; h: number}[] = [];
  imagens.forEach((im, k) => {
    const s = Math.min(1, (L - 4) / Math.max(im.width, im.height)), w = Math.max(1, Math.round(im.width * s)), h = Math.max(1, Math.round(im.height * s));
    const r = s < 1 ? redimensionarBicubico(im, w, h) : im;
    const cx = (k % colunas) * L + 2, cy = Math.floor(k / colunas) * L + 2;
    for (let y = 0; y < h; y++) data.set(r.data.subarray(y * w * 4, (y + 1) * w * 4), ((cy + y) * W + cx) * 4);
    posicoes.push({x: cx, y: cy, w, h});
  });
  return {atlas: {width: W, height: H, data}, posicoes};
}
