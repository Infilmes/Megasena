// Duração e capa embutida de áudio e vídeo locais, lendo o próprio arquivo.
// Formatos: WAV PCM, MP3 (MPEG 1/2/2.5 camada I/II/III, CBR e VBR), AAC ADTS,
// MP4/M4A/M4V/MOV/3GP (ISO BMFF e QuickTime). Nada é inventado: formato não
// reconhecido ou arquivo danificado gera erro.

export type Leitor = {tamanho: number; ler: (pos: number, n: number) => Uint8Array};
export type Formato = 'wav' | 'mp3' | 'aac' | 'isobmff';
export type Capa = {mime: 'image/jpeg' | 'image/png'; bytes: Uint8Array};

export const MAX_DURACAO_MS = 24 * 3600 * 1000;
const MAX_CAPA = 8 * 1024 * 1024;
const MAX_MOOV = 32 * 1024 * 1024;

export function leitorDeBytes(b: Uint8Array): Leitor {
  return {tamanho: b.length, ler: (p, n) => b.subarray(Math.max(0, p), Math.min(b.length, p + n))};
}

/** Lê em blocos de 256 KB com cache (para percorrer quadros de MP3/AAC sem ler tudo). */
export function leitorEmBlocos(tamanho: number, lerBloco: (pos: number, n: number) => Uint8Array, bloco = 256 * 1024): Leitor {
  let inicio = -1, atual: Uint8Array = new Uint8Array(0);
  return {
    tamanho,
    ler(p, n) {
      if (p < 0 || n <= 0 || p >= tamanho) return new Uint8Array(0);
      n = Math.min(n, tamanho - p);
      if (inicio >= 0 && p >= inicio && p + n <= inicio + atual.length) return atual.subarray(p - inicio, p - inicio + n);
      if (n > bloco) return lerBloco(p, n);
      inicio = p;
      atual = lerBloco(p, Math.min(bloco, tamanho - p));
      return atual.subarray(0, Math.min(n, atual.length));
    },
  };
}

export function formatoPorNome(nome: string): Formato | null {
  const ext = (/\.([a-z0-9]+)$/i.exec(nome)?.[1] ?? '').toLowerCase();
  if (ext === 'wav') return 'wav';
  if (ext === 'mp3') return 'mp3';
  if (ext === 'aac') return 'aac';
  if (['mp4', 'm4a', 'm4v', 'mov', '3gp'].includes(ext)) return 'isobmff';
  return null;
}

const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const u32le = (b: Uint8Array, i: number) => b[i] + (b[i + 1] << 8) + (b[i + 2] << 16) + ((b[i + 3] << 24) >>> 0);
const u16le = (b: Uint8Array, i: number) => b[i] + (b[i + 1] << 8);
const txt = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
const sincSafe = (b: Uint8Array, i: number) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];

function confere(ms: number) {
  if (!Number.isFinite(ms)) throw Error('Duração inválida.');
  const v = Math.floor(ms);
  if (!Number.isSafeInteger(v) || v < 1 || v > MAX_DURACAO_MS) throw Error('Duração fora do limite.');
  return v;
}

function imagem(bytes: Uint8Array): Capa | null {
  if (bytes.length < 8 || bytes.length > MAX_CAPA) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return {mime: 'image/jpeg', bytes: bytes.slice()};
  if (bytes[0] === 0x89 && txt(bytes, 1, 3) === 'PNG') return {mime: 'image/png', bytes: bytes.slice()};
  return null;
}

// ---------- WAV ----------
function duracaoWav(r: Leitor) {
  const h = r.ler(0, 12);
  if (h.length < 12 || txt(h, 0, 4) !== 'RIFF' || txt(h, 8, 4) !== 'WAVE') throw Error('WAV inválido.');
  let pos = 12, taxa = 0, alinhamento = 0, dados = -1;
  for (let guarda = 0; pos + 8 <= r.tamanho && guarda < 10000; guarda++) {
    const c = r.ler(pos, 8), id = txt(c, 0, 4), n = u32le(c, 4);
    if (id === 'fmt ') {
      const f = r.ler(pos + 8, 16);
      if (f.length < 16) throw Error('WAV truncado.');
      const canais = u16le(f, 2), amostras = u32le(f, 4), bits = u16le(f, 14);
      alinhamento = u16le(f, 12);
      taxa = u32le(f, 8);
      if (canais < 1 || canais > 8 || amostras < 8000 || amostras > 384000 || !bits || alinhamento !== canais * bits / 8 || taxa !== amostras * alinhamento) throw Error('Metadados WAV inválidos.');
    } else if (id === 'data') {
      dados = Math.min(n, r.tamanho - pos - 8);
      break;
    }
    pos += 8 + n + (n % 2);
  }
  if (!taxa || dados <= 0) throw Error('WAV sem áudio.');
  return confere((dados - (dados % alinhamento)) * 1000 / taxa);
}

// ---------- ID3 ----------
function fimDoId3(r: Leitor, pos = 0) {
  for (let i = 0; i < 4; i++) {
    const h = r.ler(pos, 10);
    if (h.length < 10 || txt(h, 0, 3) !== 'ID3') break;
    pos += 10 + sincSafe(h, 6) + (h[5] & 0x10 ? 10 : 0);
  }
  return pos;
}

function desfazUnsync(b: Uint8Array) {
  const out: number[] = [];
  for (let i = 0; i < b.length; i++) {
    out.push(b[i]);
    if (b[i] === 0xff && b[i + 1] === 0x00) i++;
  }
  return Uint8Array.from(out);
}

function capaId3(r: Leitor): Capa | null {
  const h = r.ler(0, 10);
  if (h.length < 10 || txt(h, 0, 3) !== 'ID3') return null;
  const versao = h[3], flags = h[5], tamanho = sincSafe(h, 6);
  if (versao < 2 || versao > 4 || tamanho > 16 * 1024 * 1024) return null;
  let tag = r.ler(10, tamanho);
  if (flags & 0x80 && versao < 4) tag = desfazUnsync(tag);
  let pos = 0;
  if (flags & 0x40 && versao >= 3) pos += versao === 4 ? sincSafe(tag, 0) : 4 + u32(tag, 0);
  const idLen = versao === 2 ? 3 : 4, cab = versao === 2 ? 6 : 10;
  while (pos + cab <= tag.length) {
    const id = txt(tag, pos, idLen);
    if (!/^[A-Z0-9]+$/.test(id)) break;
    const n = versao === 2 ? (tag[pos + 3] << 16) | (tag[pos + 4] << 8) | tag[pos + 5] : versao === 4 ? sincSafe(tag, pos + 4) : u32(tag, pos + 4);
    const fflags = versao === 2 ? 0 : tag[pos + 9];
    let corpo = tag.subarray(pos + cab, pos + cab + n);
    pos += cab + n;
    if (id !== 'APIC' && id !== 'PIC') continue;
    if (versao === 4) {
      if (fflags & 0x01) corpo = corpo.subarray(4);
      if (fflags & 0x02) corpo = desfazUnsync(corpo);
    }
    const enc = corpo[0];
    let i = 1;
    if (id === 'PIC') i = 4;
    else { while (i < corpo.length && corpo[i] !== 0) i++; i++; }
    i++; // tipo da imagem
    if (enc === 1 || enc === 2) { while (i + 1 < corpo.length && !(corpo[i] === 0 && corpo[i + 1] === 0)) i += 2; i += 2; }
    else { while (i < corpo.length && corpo[i] !== 0) i++; i++; }
    const c = imagem(corpo.subarray(i));
    if (c) return c;
  }
  return null;
}

// ---------- MP3 ----------
const BITRATES: Record<string, number[]> = {
  '1-1': [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
  '1-2': [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
  '1-3': [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  '2-1': [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
  '2-2': [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const TAXAS = {1: [44100, 48000, 32000], 2: [22050, 24000, 16000], 25: [11025, 12000, 8000]} as const;

type Quadro = {tamanho: number; amostras: number; taxa: number; mpeg1: boolean; mono: boolean};
function quadroMp3(b: Uint8Array): Quadro | null {
  if (b.length < 4 || b[0] !== 0xff || (b[1] & 0xe0) !== 0xe0) return null;
  const v = (b[1] >> 3) & 3, camada = (b[1] >> 1) & 3, bi = b[2] >> 4, ti = (b[2] >> 2) & 3, pad = (b[2] >> 1) & 1;
  if (v === 1 || camada === 0 || bi === 0 || bi === 15 || ti === 3) return null;
  const versao = v === 3 ? 1 : v === 2 ? 2 : 25, l = 4 - camada, mpeg1 = versao === 1;
  const kbps = BITRATES[mpeg1 ? '1-' + l : l === 1 ? '2-1' : '2-2'][bi], taxa = TAXAS[versao][ti];
  let tamanho: number, amostras: number;
  if (l === 1) { tamanho = (Math.floor(12000 * kbps / taxa) + pad) * 4; amostras = 384; }
  else if (l === 2) { tamanho = Math.floor(144000 * kbps / taxa) + pad; amostras = 1152; }
  else { tamanho = Math.floor((mpeg1 ? 144000 : 72000) * kbps / taxa) + pad; amostras = mpeg1 ? 1152 : 576; }
  return tamanho >= 4 ? {tamanho, amostras, taxa, mpeg1, mono: (b[3] >> 6) === 3} : null;
}

function primeiroQuadroMp3(r: Leitor, inicio: number) {
  const limite = Math.min(r.tamanho, inicio + 256 * 1024);
  for (let p = inicio; p + 4 <= limite; p++) {
    const q = quadroMp3(r.ler(p, 4));
    if (!q) continue;
    const prox = quadroMp3(r.ler(p + q.tamanho, 4));
    if (prox && prox.taxa === q.taxa) return {pos: p, q};
    if (p + q.tamanho === r.tamanho) return {pos: p, q};
  }
  return null;
}

function duracaoMp3(r: Leitor) {
  const achado = primeiroQuadroMp3(r, fimDoId3(r));
  if (!achado) throw Error('MP3 sem quadros de áudio.');
  const {pos, q} = achado;
  const lado = q.mpeg1 ? (q.mono ? 17 : 32) : (q.mono ? 9 : 17);
  const cab = r.ler(pos, Math.min(q.tamanho, 200));
  const xing = txt(cab, 4 + lado, 4);
  if ((xing === 'Xing' || xing === 'Info') && (cab[4 + lado + 7] & 1)) {
    const quadros = u32(cab, 4 + lado + 8);
    if (quadros > 0) return confere(quadros * q.amostras * 1000 / q.taxa);
  }
  if (txt(cab, 36, 4) === 'VBRI') {
    const quadros = u32(cab, 36 + 14);
    if (quadros > 0) return confere(quadros * q.amostras * 1000 / q.taxa);
  }
  let p = pos, amostras = 0, n = 0;
  while (p + 4 <= r.tamanho && n < 2_000_000) {
    const f = quadroMp3(r.ler(p, 4));
    if (!f || f.taxa !== q.taxa) break;
    amostras += f.amostras;
    p += f.tamanho;
    n++;
  }
  if (n < 1) throw Error('MP3 sem quadros de áudio.');
  return confere(amostras * 1000 / q.taxa);
}

// ---------- AAC ADTS ----------
const TAXAS_AAC = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
function quadroAdts(b: Uint8Array) {
  if (b.length < 7 || b[0] !== 0xff || (b[1] & 0xf6) !== 0xf0) return null;
  const ti = (b[2] >> 2) & 15, tamanho = ((b[3] & 3) << 11) | (b[4] << 3) | (b[5] >> 5), blocos = (b[6] & 3) + 1;
  if (ti >= TAXAS_AAC.length || tamanho < 7) return null;
  return {taxa: TAXAS_AAC[ti], tamanho, amostras: 1024 * blocos};
}
function duracaoAac(r: Leitor) {
  let p = fimDoId3(r), taxa = 0, amostras = 0, n = 0;
  while (p + 7 <= r.tamanho && n < 4_000_000) {
    const f = quadroAdts(r.ler(p, 7));
    if (!f || (taxa && f.taxa !== taxa)) break;
    taxa = f.taxa;
    amostras += f.amostras;
    p += f.tamanho;
    n++;
  }
  if (!n) throw Error('AAC sem quadros ADTS.');
  return confere(amostras * 1000 / taxa);
}

// ---------- ISO BMFF / QuickTime ----------
type Caixa = {tipo: string; inicio: number; fim: number};
function caixas(ler: (p: number, n: number) => Uint8Array, inicio: number, fim: number) {
  const out: Caixa[] = [];
  for (let p = inicio, guarda = 0; p + 8 <= fim && guarda < 100000; guarda++) {
    const h = ler(p, 16);
    let tamanho = u32(h, 0), cab = 8;
    const tipo = txt(h, 4, 4);
    if (tamanho === 1) {
      if (h.length < 16) throw Error('Caixa truncada.');
      tamanho = u32(h, 8) * 2 ** 32 + u32(h, 12);
      cab = 16;
    } else if (tamanho === 0) tamanho = fim - p;
    if (tamanho < cab || p + tamanho > fim) {
      if (tamanho >= cab && tipo === 'mdat') { out.push({tipo, inicio: p + cab, fim}); break; }
      throw Error('Caixa MP4 inválida: ' + tipo);
    }
    out.push({tipo, inicio: p + cab, fim: p + tamanho});
    p += tamanho;
  }
  return out;
}

function moovDe(r: Leitor) {
  const topo = caixas(r.ler, 0, r.tamanho);
  const moov = topo.find(c => c.tipo === 'moov');
  if (!moov) throw Error('Arquivo sem índice de mídia (moov).');
  if (moov.fim - moov.inicio > MAX_MOOV) throw Error('Índice de mídia grande demais.');
  const b = r.ler(moov.inicio, moov.fim - moov.inicio);
  return {b, filhos: caixas((p, n) => b.subarray(p, p + n), 0, b.length)};
}

function tempo(b: Uint8Array, c: Caixa, deslocV0: number) {
  const v = b[c.inicio];
  if (v === 1) return {escala: u32(b, c.inicio + 20), duracao: u32(b, c.inicio + 24) * 2 ** 32 + u32(b, c.inicio + 28)};
  return {escala: u32(b, c.inicio + deslocV0), duracao: u32(b, c.inicio + deslocV0 + 4)};
}

function duracaoIsobmff(r: Leitor) {
  const {b, filhos} = moovDe(r);
  const sub = (c: Caixa) => caixas((p, n) => b.subarray(p, p + n), c.inicio, c.fim);
  let temMidia = false, maior = 0;
  for (const trak of filhos.filter(c => c.tipo === 'trak')) {
    const mdia = sub(trak).find(c => c.tipo === 'mdia');
    if (!mdia) continue;
    const dentro = sub(mdia), hdlr = dentro.find(c => c.tipo === 'hdlr'), mdhd = dentro.find(c => c.tipo === 'mdhd');
    const tipo = hdlr ? txt(b, hdlr.inicio + 8, 4) : '';
    if (tipo !== 'vide' && tipo !== 'soun') continue;
    temMidia = true;
    if (mdhd) {
      const t = tempo(b, mdhd, 12);
      if (t.escala > 0 && t.duracao > 0 && t.duracao !== 0xffffffff) maior = Math.max(maior, t.duracao * 1000 / t.escala);
    }
  }
  if (!temMidia) throw Error('Arquivo sem faixa de áudio ou vídeo.');
  const mvhd = filhos.find(c => c.tipo === 'mvhd');
  if (mvhd) {
    const t = tempo(b, mvhd, 12);
    if (t.escala > 0 && t.duracao > 0 && t.duracao !== 0xffffffff) return confere(t.duracao * 1000 / t.escala);
    const mvex = filhos.find(c => c.tipo === 'mvex'), mehd = mvex && sub(mvex).find(c => c.tipo === 'mehd');
    if (mehd && t.escala > 0) {
      const d = b[mehd.inicio] === 1 ? u32(b, mehd.inicio + 4) * 2 ** 32 + u32(b, mehd.inicio + 8) : u32(b, mehd.inicio + 4);
      if (d > 0) return confere(d * 1000 / t.escala);
    }
  }
  if (maior > 0) return confere(maior);
  throw Error('Duração não registrada no arquivo.');
}

function capaIsobmff(r: Leitor): Capa | null {
  const {b, filhos} = moovDe(r);
  const sub = (c: Caixa, pular = 0) => caixas((p, n) => b.subarray(p, p + n), c.inicio + pular, c.fim);
  const udta = filhos.find(c => c.tipo === 'udta');
  if (!udta) return null;
  const meta = sub(udta).find(c => c.tipo === 'meta');
  if (!meta) return null;
  const cheia = txt(b, meta.inicio + 4, 4) === 'hdlr' ? 0 : 4; // ISO usa FullBox; QuickTime não
  const ilst = sub(meta, cheia).find(c => c.tipo === 'ilst');
  const covr = ilst && sub(ilst).find(c => c.tipo === 'covr');
  if (!covr) return null;
  for (const data of sub(covr).filter(c => c.tipo === 'data')) {
    const c = imagem(b.subarray(data.inicio + 8, data.fim));
    if (c) return c;
  }
  return null;
}

export function duracaoMs(r: Leitor, formato: Formato): number {
  if (formato === 'wav') return duracaoWav(r);
  if (formato === 'mp3') return duracaoMp3(r);
  if (formato === 'aac') return duracaoAac(r);
  return duracaoIsobmff(r);
}

/** Capa embutida (ID3 APIC em MP3/AAC, "covr" em M4A/MP4). Null quando não há. */
export function capaEmbutida(r: Leitor, formato: Formato): Capa | null {
  try {
    if (formato === 'mp3' || formato === 'aac') return capaId3(r);
    if (formato === 'isobmff') return capaIsobmff(r);
  } catch { /* arquivo sem capa legível continua tocando */ }
  return null;
}
