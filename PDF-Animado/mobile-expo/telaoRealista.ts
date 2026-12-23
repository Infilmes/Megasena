// Telão 3D REALISTA (padrão quando o motor do Ilustrar está instalado): a pessoa descreve qualquer coisa, o Ilustrar
// (Z-Image no aparelho) faz UMA foto realista com fundo de estúdio liso, a profundidade neural (Depth Anything V2)
// dá o volume, o sujeito é recortado e vira uma malha deslocada pela profundidade (não um cartão plano), animada
// por deformação guiada pela profundidade e saindo da moldura (tela de rede social genérica, celular ou telão).
// Lógica pura: sem React, sem three. A cena 3D fica em telaoRealistaCena.ts.
import {movimentoDaPalavra, semAcento} from './telaoInterpretar.ts';
import type {MapaProfundidade} from './telaoRecorte.ts';
import {bytesParaBase64, base64ParaBytes} from './relevo3D.ts';
import type {Imagem} from './profundidadeImagem.ts';

export const VERSAO_REALISTA = 1, DURACAO_REALISTA_MS = 8000, LADO_GRADE_REALISTA = 160;
export type FundoRealista = 'rede-social' | 'celular' | 'telao';
export type AnimacaoRealista = 'vivo' | 'pular' | 'escorrer' | 'voar';
export const FUNDOS: readonly FundoRealista[] = ['rede-social', 'celular', 'telao'];
export const ANIMACOES: readonly AnimacaoRealista[] = ['vivo', 'pular', 'escorrer', 'voar'];
export const NOME_FUNDO: Record<FundoRealista, string> = {'rede-social': 'Tela de rede social', celular: 'Celular', telao: 'Telão'};
export const NOME_ANIMACAO: Record<AnimacaoRealista, string> = {vivo: 'Vivo (respira e gesticula)', pular: 'Pula para fora', escorrer: 'Escorre para fora', voar: 'Voa para fora'};

export type CenaRealista = {
  versao: 1; descricao: string; fundo: FundoRealista; animacao: AnimacaoRealista; duracaoMs: number;
  /** Tamanho da foto recortada (RGBA com transparência fora do sujeito). */
  foto: {largura: number; altura: number};
  /** Profundidade do sujeito: 0 = fora; 1..255 = longe..perto (normalizada só dentro do sujeito). */
  profundidade: {columns: number; rows: number; samples: string};
  /** Cor do fundo de estúdio da foto (vira a parede dentro da moldura). */
  corFundo: string;
};

/** Complemento do pedido ao motor: foto realista, sujeito inteiro, fundo liso (para recortar). Igual ao da prova pública. */
export const COMPLEMENTO_REALISTA = 'photorealistic photograph, real photo, the whole subject visible and centered, plain light gray seamless studio background, soft natural light, sharp detail, no text, no logo';
/** Tira da descrição o que é a moldura (tela, celular, Instagram...), que o app desenha; o motor faz só o sujeito. */
export function sujeitoDaDescricao(descricao: string) {
  return String(descricao ?? '').replace(/\s+/g, ' ')
    .replace(/\b(saindo|pulando|escorrendo|voando|caindo|vindo)?\s*(para|pra)?\s*fora\s+d[aoe]s?\s+(tela|telinha|moldura)(\s+d[oa]s?\s+[\p{L}\d]+)?/giu, (m, v) => v ? v : '')
    .replace(/\b(d[aoe]s?|na|no|em)\s+(tela|telinha|moldura)(\s+d[oa]s?\s+[\p{L}\d]+)?/giu, '')
    .replace(/\s+([,.!?])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}
/** Pedido final ao Z-Image: o sujeito (já em inglês, pelo tradutor do Ilustrar) + o complemento realista. */
export function pedidoRealista(ingles: string) {
  const t = String(ingles ?? '').replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '');
  if (!t) throw Error('Descreva o que você quer ver saindo da tela.');
  return t.slice(0, 400) + '. ' + COMPLEMENTO_REALISTA;
}
/** Moldura pela descrição: Instagram/TikTok/rede social/post → tela de rede social genérica (sem marca); celular → celular. */
export function fundoDaDescricao(descricao: string): FundoRealista {
  const s = semAcento(String(descricao ?? ''));
  if (/\b(instagram|insta|tiktok|tik tok|facebook|rede social|redes sociais|feed|post|postagem|stories|reels|kwai|youtube)\b/.test(s)) return 'rede-social';
  if (/\b(celular|smartphone|telefone|iphone|android|telinha)\b/.test(s)) return 'celular';
  return 'telao';
}
/** Animação pela descrição; sem verbo de movimento, o sujeito fica "vivo" (respira, mexe cabeça e mão). */
export function animacaoDaDescricao(descricao: string): AnimacaoRealista {
  for (const w of String(descricao ?? '').split(/[^\p{L}]+/u)) {
    const m = movimentoDaPalavra(w);
    if (m === 'escorrer') return 'escorrer';
    if (m === 'pular' || m === 'quicar') return 'pular';
    if (m === 'voar' || m === 'nadar') return 'voar';
  }
  return 'vivo';
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Amostra bilinear do mapa (0..255) numa posição normalizada da imagem original. */
function amostra(m: MapaProfundidade, u: number, v: number) {
  const fx = clamp(u * m.width - .5, 0, m.width - 1), fy = clamp(v * m.height - .5, 0, m.height - 1);
  const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(m.width - 1, x0 + 1), y1 = Math.min(m.height - 1, y0 + 1), ax = fx - x0, ay = fy - y0, d = m.normal;
  return (d[y0 * m.width + x0] * (1 - ax) + d[y0 * m.width + x1] * ax) * (1 - ay) + (d[y1 * m.width + x0] * (1 - ax) + d[y1 * m.width + x1] * ax) * ay;
}

/**
 * Máscara do sujeito numa foto de estúdio: em cada linha, a profundidade de referência é a das bordas esquerda e direita
 * (fundo ou chão, que fica igual na linha toda); é sujeito o que está bem mais perto que ela ou tem cor bem diferente
 * do fundo. Assim roupa branca em fundo claro fica (está mais perto) e o chão iluminado sai (mesma profundidade da borda).
 * Fica o maior pedaço (e os grandes perto dele), buracos são preenchidos, borda suave.
 */
export function mascaraDoSujeito(img: Imagem, mapa: MapaProfundidade): {alfa: Uint8Array; caixa: {x: number; y: number; w: number; h: number}} {
  const {width: w, height: h, data} = img, n = w * h;
  if (!(w >= 8 && h >= 8 && data.length === n * 4)) throw Error('Imagem inválida.');
  const prof = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) prof[y * w + x] = amostra(mapa, (x + .5) / w, (y + .5) / h);
  const borda: number[][] = [[], [], []];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) for (let c = 0; c < 3; c++) borda[c].push(data[(y * w + x) * 4 + c]);
  const fundo = borda.map(a => a.sort((p, q) => p - q)[a.length >> 1]);
  const lado = Math.max(2, Math.round(w * .03)), ref = new Float32Array(h);
  for (let y = 0; y < h; y++) { const v: number[] = []; for (let x = 0; x < lado; x++) { v.push(prof[y * w + x], prof[y * w + w - 1 - x]); } v.sort((a, b) => a - b); ref[y] = v[Math.floor(v.length * .3)]; }
  const fg = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const y = (i / w) | 0, dr = data[i * 4] - fundo[0], dg = data[i * 4 + 1] - fundo[1], db = data[i * 4 + 2] - fundo[2], cor = Math.sqrt((dr * dr + dg * dg + db * db) / 3);
    fg[i] = (prof[i] > ref[y] + 22 && (cor > 12 || prof[i] > ref[y] + 70)) || (cor > 42 && prof[i] > ref[y] + 6) ? 1 : 0;
  }
  // pedaços ligados; fica o maior e os grandes
  const rot = new Int32Array(n).fill(-1), tam: number[] = [], fila = new Int32Array(n);
  for (let s0 = 0; s0 < n; s0++) {
    if (!fg[s0] || rot[s0] >= 0) continue;
    const k = tam.length; let ini = 0, fim = 0, c = 0; fila[fim++] = s0; rot[s0] = k;
    while (ini < fim) { const i = fila[ini++], x = i % w, y = (i - x) / w; c++; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && fg[j] && rot[j] < 0) { rot[j] = k; fila[fim++] = j; } }
    tam.push(c);
  }
  if (!tam.length) throw Error('Não achei o sujeito na foto. Tente descrever de outro jeito.');
  const maior = Math.max(...tam), m = new Uint8Array(n);
  for (let i = 0; i < n; i++) m[i] = rot[i] >= 0 && tam[rot[i]] >= maior * .08 ? 1 : 0;
  // buracos (fundo que não toca a borda) viram sujeito
  const fora = new Uint8Array(n); let ini = 0, fim = 0;
  for (let i = 0; i < n; i++) { const x = i % w, y = (i - x) / w; if ((x === 0 || y === 0 || x === w - 1 || y === h - 1) && !m[i]) { fora[i] = 1; fila[fim++] = i; } }
  while (ini < fim) { const i = fila[ini++], x = i % w, y = (i - x) / w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && !m[j] && !fora[j]) { fora[j] = 1; fila[fim++] = j; } }
  let cob = 0; for (let i = 0; i < n; i++) { if (!fora[i]) m[i] = 1; cob += m[i]; }
  if (cob < n * .01) throw Error('O sujeito ficou pequeno demais depois do recorte.');
  if (cob > n * .97) throw Error('Não consegui separar o sujeito do fundo.');
  const alfa = new Uint8Array(n);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) { s += m[Y * w + X]; c++; } }
    alfa[y * w + x] = Math.round(255 * (m[y * w + x] ? s / c : s / c * .5));
    if (m[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(w - 1, x1 + 2); y1 = Math.min(h - 1, y1 + 2);
  return {alfa, caixa: {x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1}};
}

/**
 * Monta a cena: recorta o sujeito (mascaraDoSujeito), faz a grade fina de profundidade (até 160 por lado, normalizada
 * entre os percentis 3 e 97 do sujeito, suavizada) e, se vier, usa a imagem ampliada (Aprimorar, mesmo enquadramento)
 * para a textura, com a máscara ampliada junto.
 */
export function montarCenaRealista(descricao: string, img: Imagem, mapa: MapaProfundidade, opcoes: {ampliada?: Imagem; fundo?: FundoRealista; animacao?: AnimacaoRealista} = {}): {cena: CenaRealista; foto: Imagem} {
  const mk = mascaraDoSujeito(img, mapa), cx = mk.caixa, rp = new Uint8Array(cx.w * cx.h * 4);
  for (let y = 0; y < cx.h; y++) for (let x = 0; x < cx.w; x++) { const i = (cx.y + y) * img.width + cx.x + x, o = (y * cx.w + x) * 4; rp.set(img.data.subarray(i * 4, i * 4 + 3), o); rp[o + 3] = mk.alfa[i]; }
  const r = {imagem: {width: cx.w, height: cx.h, data: rp}};
  // cor do fundo de estúdio: mediana da borda
  const borda: number[][] = [[], [], []];
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if (x < 2 || y < 2 || x >= img.width - 2 || y >= img.height - 2) for (let c = 0; c < 3; c++) borda[c].push(img.data[(y * img.width + x) * 4 + c]);
  const corFundo = '#' + borda.map(a => a.sort((p, q) => p - q)[a.length >> 1].toString(16).padStart(2, '0')).join('');
  // grade de profundidade dentro do sujeito
  const asp = cx.w / cx.h, cols = asp >= 1 ? LADO_GRADE_REALISTA : Math.max(8, Math.round(LADO_GRADE_REALISTA * asp)), rows = asp >= 1 ? Math.max(8, Math.round(LADO_GRADE_REALISTA / asp)) : LADO_GRADE_REALISTA;
  const alfa = (u: number, v: number) => { const im = r.imagem, x = clamp(Math.floor(u * im.width), 0, im.width - 1), y = clamp(Math.floor(v * im.height), 0, im.height - 1); return im.data[(y * im.width + x) * 4 + 3]; };
  const bruto = new Float32Array(cols * rows), dentro = new Uint8Array(cols * rows), vals: number[] = [];
  for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) {
    const u = (gx + .5) / cols, v = (gy + .5) / rows, i = gy * cols + gx;
    if (alfa(u, v) < 110) continue;
    dentro[i] = 1; bruto[i] = amostra(mapa, (cx.x + u * cx.w) / img.width, (cx.y + v * cx.h) / img.height); vals.push(bruto[i]);
  }
  if (vals.length < 16) throw Error('O sujeito ficou pequeno demais depois do recorte. Tente descrever de outro jeito.');
  vals.sort((a, b) => a - b);
  const lo = vals[Math.floor(vals.length * .03)], hi = Math.max(lo + 1, vals[Math.floor(vals.length * .97)]);
  const grade = new Uint8Array(cols * rows);
  for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) {
    const i = gy * cols + gx; if (!dentro[i]) continue;
    let s = 0, n = 0; // média 3x3 só com vizinhos de dentro (tira o ruído sem borrar a borda)
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = gx + dx, Y = gy + dy; if (X >= 0 && Y >= 0 && X < cols && Y < rows && dentro[Y * cols + X]) { s += bruto[Y * cols + X]; n++; } }
    grade[i] = Math.round(1 + 254 * clamp((s / n - lo) / (hi - lo), 0, 1));
  }
  // textura: recorte direto, ou o mesmo recorte na imagem ampliada com a máscara ampliada
  let foto = r.imagem;
  const A = opcoes.ampliada;
  if (A && Math.abs(A.width / A.height - img.width / img.height) < .01 && A.width > img.width) {
    const k = A.width / img.width, w = Math.round(cx.w * k), h = Math.round(cx.h * k), x0 = Math.round(cx.x * k), y0 = Math.round(cx.y * k), px = new Uint8Array(w * h * 4), im = r.imagem;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4, a = ((Math.min(A.height - 1, y0 + y)) * A.width + Math.min(A.width - 1, x0 + x)) * 4;
      px[o] = A.data[a]; px[o + 1] = A.data[a + 1]; px[o + 2] = A.data[a + 2];
      const fx = clamp((x + .5) / k - .5, 0, im.width - 1), fy = clamp((y + .5) / k - .5, 0, im.height - 1), X = Math.floor(fx), Y = Math.floor(fy), X1 = Math.min(im.width - 1, X + 1), Y1 = Math.min(im.height - 1, Y + 1), ax = fx - X, ay = fy - Y;
      const al = (xx: number, yy: number) => im.data[(yy * im.width + xx) * 4 + 3];
      px[o + 3] = Math.round((al(X, Y) * (1 - ax) + al(X1, Y) * ax) * (1 - ay) + (al(X, Y1) * (1 - ax) + al(X1, Y1) * ax) * ay);
    }
    foto = {width: w, height: h, data: px};
  }
  const cena: CenaRealista = {
    versao: VERSAO_REALISTA, descricao: String(descricao ?? '').slice(0, 600), fundo: opcoes.fundo ?? fundoDaDescricao(descricao), animacao: opcoes.animacao ?? animacaoDaDescricao(descricao),
    duracaoMs: DURACAO_REALISTA_MS, foto: {largura: foto.width, altura: foto.height}, profundidade: {columns: cols, rows, samples: bytesParaBase64(grade)}, corFundo,
  };
  return {cena: validarCenaRealista(cena), foto};
}

const inteiro = (v: unknown, a: number, b: number) => Number.isSafeInteger(v) && (v as number) >= a && (v as number) <= b;
/** Confere tudo que vem de fora (arquivo salvo). */
export function validarCenaRealista(c: unknown): CenaRealista {
  const x = c as CenaRealista;
  if (!x || typeof x !== 'object' || x.versao !== VERSAO_REALISTA || typeof x.descricao !== 'string' || x.descricao.length > 600) throw Error('Cena realista inválida.');
  if (!FUNDOS.includes(x.fundo) || !ANIMACOES.includes(x.animacao) || !inteiro(x.duracaoMs, 2000, 60000) || !/^#[0-9a-f]{6}$/i.test(x.corFundo)) throw Error('Cena realista inválida.');
  if (!x.foto || !inteiro(x.foto.largura, 1, 4096) || !inteiro(x.foto.altura, 1, 4096)) throw Error('Foto da cena realista inválida.');
  const p = x.profundidade;
  if (!p || !inteiro(p.columns, 2, 256) || !inteiro(p.rows, 2, 256) || typeof p.samples !== 'string') throw Error('Profundidade da cena realista inválida.');
  if (base64ParaBytes(p.samples).length !== p.columns * p.rows) throw Error('Profundidade da cena realista incompleta.');
  return x;
}

// ---------- moldura (no plano da tela, z = 0): x em [-aspecto, aspecto], y em [-1, 1] ----------
export type Retangulo = {x0: number; y0: number; x1: number; y1: number};
export type Moldura = {peca: Retangulo; raio: number; buraco: Retangulo; raioBuraco: number};
export function molduraDe(fundo: FundoRealista, aspecto: number): Moldura {
  const L = Math.min(.53, aspecto * .94);
  if (fundo === 'rede-social') return {peca: {x0: -L, y0: -.8, x1: L, y1: .84}, raio: .035, buraco: {x0: -L, y0: -.4, x1: L, y1: .64}, raioBuraco: 0};
  if (fundo === 'celular') return {peca: {x0: -L, y0: -.92, x1: L, y1: .92}, raio: .1, buraco: {x0: -L + .035, y0: -.86, x1: L - .035, y1: .86}, raioBuraco: .075};
  return {peca: {x0: -L, y0: -.7, x1: L, y1: .7}, raio: .02, buraco: {x0: -L + .028, y0: -.672, x1: L - .028, y1: .672}, raioBuraco: .008};
}
/** Distância com sinal de um ponto a um retângulo de cantos redondos (negativa dentro). */
function dRet(x: number, y: number, r: Retangulo, raio: number) {
  const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, hx = (r.x1 - r.x0) / 2 - raio, hy = (r.y1 - r.y0) / 2 - raio;
  const qx = Math.abs(x - cx) - hx, qy = Math.abs(y - cy) - hy;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - raio;
}
/**
 * Textura do plano da tela (RGBA, de cima para baixo): fundo escuro, a peça (cartão de rede social GENÉRICO, sem
 * logo nem marca; ou celular; ou telão) e o buraco transparente por onde se vê dentro da cena.
 */
export function texturaDaMoldura(fundo: FundoRealista, aspecto: number, altura = 1280): Imagem {
  const H = altura, W = Math.round(H * aspecto), px = new Uint8Array(W * H * 4), m = molduraDe(fundo, aspecto), u = 2 / H;
  const pinta = (o: number, c: number[], a: number) => { for (let k = 0; k < 3; k++) px[o + k] = Math.round(px[o + k] * (1 - a) + c[k] * a); };
  const cobre = (d: number) => clamp(.5 - d / u, 0, 1);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + .5) / W * 2 * aspecto - aspecto, y = 1 - (j + .5) / H * 2, o = (j * W + i) * 4;
    // fundo: escuro com luz suave no centro
    const g = 1 - Math.min(1, Math.hypot(x / aspecto, y * .9)) * .7;
    px[o] = 6 + 18 * g; px[o + 1] = 9 + 22 * g; px[o + 2] = 14 + 30 * g; px[o + 3] = 255;
    const dp = dRet(x, y, m.peca, m.raio);
    pinta(o, [0, 0, 0], .55 * clamp(1 - Math.max(0, dp) / .05, 0, 1) * (dp > 0 ? 1 : 0)); // sombra da peça
    const cp = cobre(dp);
    if (cp > 0) {
      if (fundo === 'rede-social') {
        pinta(o, [250, 250, 250], cp);
        const tinta = [38, 38, 38], cinza = [214, 214, 214], P = m.peca;
        // cabeçalho: avatar (anel verde-água), nome e "..."
        const ax = P.x0 + .09, ay = (m.buraco.y1 + P.y1) / 2, ra = .055, da = Math.hypot(x - ax, y - ay);
        if (da < ra) pinta(o, da > ra - .012 ? [0, 150, 150] : [200, 212, 220], cp * cobre(da - ra));
        pinta(o, tinta, cp * cobre(dRet(x, y, {x0: ax + .08, y0: ay - .012, x1: ax + .33, y1: ay + .016}, .014)));
        pinta(o, cinza, cp * cobre(dRet(x, y, {x0: ax + .08, y0: ay - .045, x1: ax + .22, y1: ay - .025}, .01)));
        for (const k of [0, 1, 2]) pinta(o, tinta, cp * cobre(Math.hypot(x - (P.x1 - .12 + k * .03), y - ay) - .009));
        // barra de ícones genéricos: coração, balão, avião de papel e marcador
        const iy = m.buraco.y0 - .075, s = .034;
        const hx = (x - (P.x0 + .07)) / s, hy = (y - iy) / s + .25, cor = hx * hx + hy * hy - 1;
        if (cor * cor * cor - hx * hx * hy * hy * hy <= 0) pinta(o, [232, 54, 74], cp);
        const db = Math.hypot(x - (P.x0 + .18), y - iy); pinta(o, tinta, cp * cobre(Math.abs(db - s * .82) - .006));
        const vx = x - (P.x0 + .29), vy = y - iy; if (vy < s * .7 && vy > -s * .7 + Math.abs(vx) * 0 && Math.abs(vx) < (s * .7 - vy) * .8 && vx > -s * .7) pinta(o, tinta, cp * (Math.abs(vy - s * .7) < .012 || Math.abs(Math.abs(vx) - (s * .7 - vy) * .8) < .012 ? 1 : 0));
        const bx = x - (P.x1 - .08), by = y - iy; if (Math.abs(bx) < s * .55 && Math.abs(by) < s * .8 && !(by < -s * .3 && Math.abs(bx) < (by + s * .8) * .9)) pinta(o, tinta, cp);
        // curtidas e legenda (barras cinza, sem texto)
        pinta(o, tinta, cp * cobre(dRet(x, y, {x0: P.x0 + .04, y0: iy - .095, x1: P.x0 + .3, y1: iy - .068}, .012)));
        pinta(o, cinza, cp * cobre(dRet(x, y, {x0: P.x0 + .04, y0: iy - .16, x1: P.x1 - .12, y1: iy - .135}, .012)));
        pinta(o, cinza, cp * cobre(dRet(x, y, {x0: P.x0 + .04, y0: iy - .205, x1: P.x1 - .35, y1: iy - .18}, .012)));
      } else if (fundo === 'celular') {
        const brilho = .5 + .5 * clamp((x - m.peca.x0) / (m.peca.x1 - m.peca.x0), 0, 1);
        pinta(o, [18 + 20 * brilho, 20 + 20 * brilho, 24 + 22 * brilho], cp);
        pinta(o, [70, 74, 82], cp * cobre(Math.abs(dp + .006) - .003)); // aro metálico
      } else {
        pinta(o, [205, 232, 240], cp); pinta(o, [255, 255, 255], cp * cobre(Math.abs(dp + .004) - .002));
      }
    }
    // buraco: transparente (deixa ver dentro); câmera do celular por cima
    const db = dRet(x, y, m.buraco, m.raioBuraco);
    if (db < u) px[o + 3] = Math.round(255 * (1 - cobre(db)));
    if (fundo === 'celular') { const dn = dRet(x, y, {x0: -.09, y0: m.buraco.y1 - .055, x1: .09, y1: m.buraco.y1 - .015}, .02); if (dn < 0) { px[o] = px[o + 1] = px[o + 2] = 8; px[o + 3] = 255; } }
  }
  return {width: W, height: H, data: px};
}

/** Onde o sujeito fica e quanto relevo ganha, por animação (unidades do mundo; o buraco é a janela). */
export function colocacao(cena: Pick<CenaRealista, 'animacao' | 'foto'>, m: Moldura) {
  const b = m.buraco, bw = b.x1 - b.x0, bh = b.y1 - b.y0, a = cena.foto.largura / cena.foto.altura;
  let h = cena.animacao === 'vivo' ? bh * 1.1 : cena.animacao === 'escorrer' ? bh * .42 : bh * .78;
  const maxW = bw * (cena.animacao === 'escorrer' ? 1.08 : cena.animacao === 'vivo' ? 1 : 1.2);
  if (h * a > maxW) h = maxW / a;
  const w = h * a;
  const base = cena.animacao === 'vivo' ? b.y0 - .1 : cena.animacao === 'escorrer' ? b.y0 + bh * .2 : b.y0 + .04;
  const relevo = {vivo: .55, pular: .42, escorrer: .34, voar: .42}[cena.animacao];
  return {w, h, x0: -w / 2, y0: base, relevo};
}
