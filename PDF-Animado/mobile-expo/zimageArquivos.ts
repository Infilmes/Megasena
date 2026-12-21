// PNG e SHA-256 em TypeScript puro, para o Ilustrar no aparelho (sem módulo nativo extra).
import {zlibSync, unzlibSync} from 'fflate';

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b: Uint8Array, c = 0xffffffff) { for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return c; }
const u32 = (v: number) => [v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255];

function pedaco(tipo: string, dados: Uint8Array) {
  const t = Uint8Array.from(tipo, c => c.charCodeAt(0)), out = new Uint8Array(12 + dados.length);
  out.set(u32(dados.length), 0); out.set(t, 4); out.set(dados, 8);
  const c = crc32(dados, crc32(t)) ^ 0xffffffff;
  out.set(u32(c >>> 0), 8 + dados.length);
  return out;
}

/** RGB 8 bits -> PNG (filtro 0 por linha, compressão zlib). */
export function codificarPng(largura: number, altura: number, rgb: Uint8Array) {
  if (!Number.isSafeInteger(largura) || !Number.isSafeInteger(altura) || largura < 1 || altura < 1 || rgb.length !== largura * altura * 3) throw Error('Imagem inválida.');
  const linhas = new Uint8Array((largura * 3 + 1) * altura);
  for (let y = 0; y < altura; y++) linhas.set(rgb.subarray(y * largura * 3, (y + 1) * largura * 3), y * (largura * 3 + 1) + 1);
  const ihdr = new Uint8Array(13); ihdr.set(u32(largura), 0); ihdr.set(u32(altura), 4); ihdr[8] = 8; ihdr[9] = 2;
  const partes = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), pedaco('IHDR', ihdr), pedaco('IDAT', zlibSync(linhas, {level: 9})), pedaco('IEND', new Uint8Array(0))];
  const out = new Uint8Array(partes.reduce((a, p) => a + p.length, 0));
  let o = 0; for (const p of partes) { out.set(p, o); o += p.length; }
  return out;
}

/** Lê PNG RGB/RGBA 8 bits sem entrelaçamento (todos os filtros), para Editar uma imagem já salva. */
export function lerPng(png: Uint8Array) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (png.length < 33 || sig.some((v, i) => png[i] !== v)) throw Error('Não é PNG.');
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let o = 8, w = 0, h = 0, tipo = 0; const idat: Uint8Array[] = [];
  while (o + 8 <= png.length) {
    const n = dv.getUint32(o), t = String.fromCharCode(...png.subarray(o + 4, o + 8)), d = png.subarray(o + 8, o + 8 + n);
    if (t === 'IHDR') { w = dv.getUint32(o + 8); h = dv.getUint32(o + 12); if (d[8] !== 8 || d[12] !== 0 || (d[9] !== 2 && d[9] !== 6)) throw Error('PNG não suportado (use RGB 8 bits).'); tipo = d[9]; }
    else if (t === 'IDAT') idat.push(d);
    else if (t === 'IEND') break;
    o += 12 + n;
  }
  const z = new Uint8Array(idat.reduce((a, p) => a + p.length, 0)); let k = 0; for (const p of idat) { z.set(p, k); k += p.length; }
  const bruto = unzlibSync(z), bpp = tipo === 6 ? 4 : 3, linha = w * bpp, px = new Uint8Array(linha * h), rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const f = bruto[y * (linha + 1)], src = bruto.subarray(y * (linha + 1) + 1, (y + 1) * (linha + 1));
    for (let x = 0; x < linha; x++) {
      const a = x >= bpp ? px[y * linha + x - bpp] : 0, b = y ? px[(y - 1) * linha + x] : 0, c = x >= bpp && y ? px[(y - 1) * linha + x - bpp] : 0;
      let pr = 0;
      if (f === 1) pr = a; else if (f === 2) pr = b; else if (f === 3) pr = (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[y * linha + x] = (src[x] + pr) & 255;
    }
  }
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = px[i * bpp + c];
  return {largura: w, altura: h, rgb};
}

/** Reduz/amplia para lado x lado por vizinho mais próximo com recorte central (para o codificador). */
export function quadrado(img: {largura: number; altura: number; rgb: Uint8Array}, lado: number) {
  const m = Math.min(img.largura, img.altura), x0 = (img.largura - m) / 2, y0 = (img.altura - m) / 2, out = new Uint8Array(lado * lado * 3);
  for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) {
    const sx = Math.min(img.largura - 1, Math.floor(x0 + (x + .5) * m / lado)), sy = Math.min(img.altura - 1, Math.floor(y0 + (y + .5) * m / lado));
    for (let c = 0; c < 3; c++) out[(y * lado + x) * 3 + c] = img.rgb[(sy * img.largura + sx) * 3 + c];
  }
  return out;
}

const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);

/** SHA-256 por partes: confere arquivos de centenas de MB sem tê-los inteiros na memória. */
export class Sha256 {
  private h = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  private w = new Uint32Array(64);
  private resto = new Uint8Array(64);
  private nResto = 0;
  private total = 0;
  private bloco(b: Uint8Array, o: number) {
    const w = this.w, h = this.h;
    for (let i = 0; i < 16; i++) w[i] = (b[o + i * 4] << 24 | b[o + i * 4 + 1] << 16 | b[o + i * 4 + 2] << 8 | b[o + i * 4 + 3]) >>> 0;
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15], y = w[i - 2];
      const s0 = (x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ (x >>> 3), s1 = (y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ (y >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h[0], b2 = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
    for (let i = 0; i < 64; i++) {
      const S1 = (e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7), ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = (a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10), maj = (a & b2) ^ (a & c) ^ (b2 & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b2; b2 = a; a = (t1 + t2) >>> 0;
    }
    h[0] = h[0] + a >>> 0; h[1] = h[1] + b2 >>> 0; h[2] = h[2] + c >>> 0; h[3] = h[3] + d >>> 0;
    h[4] = h[4] + e >>> 0; h[5] = h[5] + f >>> 0; h[6] = h[6] + g >>> 0; h[7] = h[7] + hh >>> 0;
  }
  atualizar(dados: Uint8Array) {
    let i = 0;
    this.total += dados.length;
    if (this.nResto) {
      while (i < dados.length && this.nResto < 64) this.resto[this.nResto++] = dados[i++];
      if (this.nResto < 64) return this;
      this.bloco(this.resto, 0); this.nResto = 0;
    }
    for (; i + 64 <= dados.length; i += 64) this.bloco(dados, i);
    while (i < dados.length) this.resto[this.nResto++] = dados[i++];
    return this;
  }
  hex() {
    const bits = this.total * 8, pad = new Uint8Array(((this.nResto < 56 ? 56 : 120) - this.nResto) + 8);
    pad[0] = 0x80;
    const alto = Math.floor(bits / 4294967296), baixo = bits >>> 0;
    pad.set(u32(alto), pad.length - 8); pad.set(u32(baixo), pad.length - 4);
    this.total -= pad.length; this.atualizar(pad);
    return Array.from(this.h, v => v.toString(16).padStart(8, '0')).join('');
  }
}
