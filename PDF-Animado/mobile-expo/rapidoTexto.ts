// Parte do motor Rápido que não depende do aparelho: texto -> letras do modelo e linha do tempo.
// Porta de rapido/frontend.py e rapido/model.py (Apache-2.0, edwixx/rapido-tts), conferida por teste.
import { numeroPorExtenso } from './vozTexto.ts';

export const LETRAS = 'abcdefghijklmnopqrstuvwxyzáàâãçéêíóôõúü';
export const PONTUACAO = ".,?!;:-'";
export const VOCAB = ['<pad>', '<unk>', ' ', ...LETRAS, ...PONTUACAO];
const STOI = new Map(VOCAB.map((c, i) => [c, i]));

const TIPOGRAFIA: Record<string, string> = { '’': "'", '‘': "'", '´': "'", '`': "'", '“': '"', '”': '"', '„': '"', '«': '"', '»': '"', '–': '-', '—': '-', '−': '-', '…': '...', ' ': ' ' };
const ABREV: Record<string, string> = { 'sr.': 'senhor', 'sra.': 'senhora', 'srta.': 'senhorita', 'dr.': 'doutor', 'dra.': 'doutora', 'prof.': 'professor', 'profa.': 'professora', 'av.': 'avenida', 'etc.': 'etcétera', 'ex.': 'exemplo', 'obs.': 'observação', 'pág.': 'página', 'nº': 'número', 'n.º': 'número', 'vs.': 'versus', 'aprox.': 'aproximadamente' };

function numeroTexto(s: string): string {
  const limpo = s.replace(/\.(?=\d{3}\b)/g, '');
  if (limpo.includes(',')) { const [a, b] = limpo.split(','); return numeroPorExtenso(Number(a)) + ' vírgula ' + b.split('').map(d => numeroPorExtenso(Number(d))).join(' '); }
  return numeroPorExtenso(Number(limpo));
}

/** Forma falada em português do Brasil (números, %, R$, abreviações). */
export function falado(texto: string): string {
  let t = ' ' + [...texto].map(c => TIPOGRAFIA[c] ?? c).join('') + ' ';
  t = t.replace(/R\$\s*(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)/g, (_, v) => {
    const [r, c] = v.replace(/\./g, '').split(','); const reais = Number(r), cent = c ? Number(c.padEnd(2, '0').slice(0, 2)) : 0;
    return ` ${numeroPorExtenso(reais)} ${reais === 1 ? 'real' : 'reais'}${cent ? ` e ${numeroPorExtenso(cent)} centavos` : ''} `;
  });
  t = t.replace(/(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)\s*%/g, (_, v) => ` ${numeroTexto(v)} por cento `);
  t = t.replace(/\b(\d{1,2})(?::|h)(\d{2})\b/g, (_, h, m) => ` ${numeroPorExtenso(+h)} horas e ${numeroPorExtenso(+m)} minutos `);
  t = t.replace(new RegExp('(?<![\\wÀ-ú.])(' + Object.keys(ABREV).sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?=\\s)', 'gi'), m => ABREV[m.toLowerCase()]);
  t = t.replace(/\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/g, v => numeroTexto(v));
  return t.replace(/&/g, ' e ').replace(/@/g, ' arroba ').replace(/\+/g, ' mais ').replace(/=/g, ' igual a ');
}

/** Igual a frontend.alphabet: só letras do modelo, pontuação colada à palavra. */
export function alfabeto(texto: string): string {
  let out = '';
  for (const ch of texto.toLowerCase().normalize('NFC')) {
    if (LETRAS.includes(ch) || PONTUACAO.includes(ch) || ch === ' ') out += ch;
    else if ('"()[]{}'.includes(ch)) out += ' ';
    else { const base = ch.normalize('NFKD').replace(/\p{M}/gu, ''); out += base && [...base].every(c => LETRAS.includes(c)) ? base : ' '; }
  }
  let t = out.replace(/\s+/g, ' ').replace(/\s+([.,?!;:])/g, '$1').replace(/([.,?!;:])\1+/g, '$1').replace(/\.\./g, '.');
  return t.replace(/^[ \-']+|[ \-']+$/g, '');
}

export const normalizar = (t: string) => alfabeto(falado(t));
export const codificar = (t: string) => [...t].map(c => STOI.get(c) ?? 1);

/** Frases de até 220 letras (como o engine.py). */
export function frases(texto: string, max = 110): string[] {
  // Pedaços curtos: a primeira fala sai mais rápido e o aparelho usa menos memória.
  const out: string[] = [];
  for (const sent of texto.trim().split(/(?<=[.!?…])\s+/).filter(Boolean)) {
    if (sent.length <= max) { out.push(sent); continue; }
    let cur = '';
    for (const p of sent.split(/(?<=[,;:])\s+/)) {
      if (cur && cur.length + p.length + 1 > max) { out.push(cur); cur = p; } else cur = `${cur} ${p}`.trim();
    }
    if (cur) out.push(cur);
  }
  return out;
}

/** Cada letra -> índice da palavra e início da palavra (a palavra fica com o espaço seguinte). */
export function layoutPalavras(ids: number[]): { cw: number[]; ws: number[] } {
  const esp = STOI.get(' ')!; const inicios: number[] = [];
  ids.forEach((id, i) => { if (id !== esp && (i === 0 || ids[i - 1] === esp)) inicios.push(i); });
  if (!inicios.length) inicios.push(0);
  const lim = [0, ...inicios.slice(1), ids.length]; const cw: number[] = [], ws: number[] = [];
  for (let w = 0; w < lim.length - 1; w++) for (let i = lim[w]; i < lim[w + 1]; i++) { cw.push(w); ws.push(lim[w]); }
  return { cw, ws };
}

/** Durações por letra -> quadros por palavra -> cada quadro: palavra e posição dentro dela. */
export function layoutQuadros(cw: number[], dur: Float32Array | number[], velocidade = 1): { fw: number[]; fp: Float32Array } {
  const nPal = Math.max(...cw) + 1, soma = new Float64Array(nPal);
  cw.forEach((w, i) => { soma[w] += dur[i] / velocidade; });
  const cont = Array.from(soma, s => Math.min(250, Math.max(1, Math.round(s))));
  const fw: number[] = []; const fpArr: number[] = [];
  cont.forEach((n, w) => { for (let k = 0; k < n; k++) { fw.push(w); fpArr.push(k / n); } });
  return { fw, fp: Float32Array.from(fpArr) };
}

/** Ruído normal com semente (o mesmo texto sai igual toda vez). */
export function ruido(n: number, semente = 0): Float32Array {
  let s = (semente ^ 0x9e3779b9) >>> 0; const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 2) { const u = Math.max(r(), 1e-12), v = r(), m = Math.sqrt(-2 * Math.log(u)); out[i] = m * Math.cos(2 * Math.PI * v); if (i + 1 < n) out[i + 1] = m * Math.sin(2 * Math.PI * v); }
  return out;
}
