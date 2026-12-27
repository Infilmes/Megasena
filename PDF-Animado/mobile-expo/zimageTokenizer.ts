// Tokenizador BPE por bytes do Qwen (mesmo do texto do Z-Image Turbo), em TypeScript puro.
// Reproduz o tokenizador de referência do run.py (lightbyte/z-image-turbo-litert-int4, Apache-2.0):
// normalização NFC, divisão pelo padrão do Qwen2 e BPE por bytes com vocab.json + merges.txt.

const PADRAO = /'[sS]|'[tT]|'[rR][eE]|'[vV][eE]|'[mM]|'[lL][lL]|'[dD]|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+/gu;

/** Tabela bytes → caracteres visíveis (a mesma do GPT-2/Qwen). */
function tabelaBytes(): string[] {
  const bs: number[] = [];
  for (let i = 33; i <= 126; i++) bs.push(i);
  for (let i = 161; i <= 172; i++) bs.push(i);
  for (let i = 174; i <= 255; i++) bs.push(i);
  const cs = bs.slice();
  let n = 0;
  for (let b = 0; b < 256; b++) if (!bs.includes(b)) { bs.push(b); cs.push(256 + n); n++; }
  const t: string[] = new Array(256);
  bs.forEach((b, i) => { t[b] = String.fromCodePoint(cs[i]); });
  return t;
}

function utf8(texto: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(texto);
  const out: number[] = [];
  for (const ch of texto) {
    let c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}

/** Divide como o pré-tokenizador "isolated": os trechos casados e os intervalos entre eles. */
export function dividir(texto: string): string[] {
  const partes: string[] = [];
  let fim = 0;
  for (const m of texto.matchAll(PADRAO)) {
    if (m.index! > fim) partes.push(texto.slice(fim, m.index));
    if (m[0]) partes.push(m[0]);
    fim = m.index! + m[0].length;
  }
  if (fim < texto.length) partes.push(texto.slice(fim));
  return partes;
}

export class TokenizadorQwen {
  private vocab: Map<string, number>;
  private ranks = new Map<string, number>();
  private cache = new Map<string, number[]>();
  private bytes = tabelaBytes();

  constructor(vocabJson: string, merges: string) {
    const v = JSON.parse(vocabJson) as Record<string, number>;
    this.vocab = new Map(Object.entries(v));
    let r = 0;
    for (const linha of merges.split('\n')) {
      if (!linha || linha.startsWith('#version')) continue;
      const l = linha.replace(/\r$/, '');
      const i = l.indexOf(' ');
      if (i <= 0) continue;
      this.ranks.set(l, r++);
    }
    if (this.vocab.size < 1000 || this.ranks.size < 1000) throw Error('Vocabulário do tokenizador incompleto.');
  }

  private bpe(palavra: string): number[] {
    const salvo = this.cache.get(palavra);
    if (salvo) return salvo;
    let p = Array.from(palavra);
    while (p.length > 1) {
      let melhor = -1, rank = Infinity;
      for (let i = 0; i < p.length - 1; i++) {
        const k = this.ranks.get(p[i] + ' ' + p[i + 1]);
        if (k !== undefined && k < rank) { rank = k; melhor = i; }
      }
      if (melhor < 0) break;
      const a = p[melhor], b = p[melhor + 1], novo: string[] = [];
      for (let i = 0; i < p.length; i++) {
        if (i < p.length - 1 && p[i] === a && p[i + 1] === b) { novo.push(a + b); i++; }
        else novo.push(p[i]);
      }
      p = novo;
    }
    const ids = p.map(t => {
      const id = this.vocab.get(t);
      if (id === undefined) throw Error('Símbolo fora do vocabulário: ' + JSON.stringify(t));
      return id;
    });
    if (this.cache.size < 20000) this.cache.set(palavra, ids);
    return ids;
  }

  /** Fichas -> texto (ignora fichas especiais que não estão no vocab.json). */
  decodificar(ids: number[]): string {
    if (!this.inverso) { this.inverso = new Map([...this.vocab].map(([k, v]) => [v, k])); this.byteDe = new Map(this.bytes.map((c, b) => [c, b])); }
    const out: number[] = [];
    for (const id of ids) { const t = this.inverso.get(id); if (t) for (const c of t) { const b = this.byteDe!.get(c); if (b !== undefined) out.push(b); } }
    return new TextDecoder().decode(Uint8Array.from(out));
  }
  private inverso?: Map<number, string>;
  private byteDe?: Map<string, number>;

  codificar(texto: string): number[] {
    const ids: number[] = [];
    for (const parte of dividir(texto.normalize('NFC'))) {
      const b = utf8(parte);
      let s = '';
      for (let i = 0; i < b.length; i++) s += this.bytes[b[i]];
      ids.push(...this.bpe(s));
    }
    return ids;
  }
}
