// Texto -> números de entrada do motor de voz (Piper, modo letras), sem espeak (sem GPL).
// Mesma regra do treino: voz/treino/texto.py (minúsculas; acento agudo/circunflexo vira
// marca de tônica ˈ + vogal aberta/fechada; til e cedilha seguem como estão, decompostos).

export type MapaFonemas = Record<string, number[]>;

const TROCA: Record<string, string> = { 'á': 'ˈa', 'à': 'a', 'â': 'ˈɐ', 'é': 'ˈɛ', 'ê': 'ˈe', 'í': 'ˈi', 'ó': 'ˈɔ', 'ô': 'ˈo', 'ú': 'ˈu', 'ü': 'u' };

const UNID = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'catorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CEM = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

function ate999(n: number): string {
  if (n < 20) return UNID[n];
  if (n < 100) return DEZ[Math.floor(n / 10)] + (n % 10 ? ' e ' + UNID[n % 10] : '');
  if (n === 100) return 'cem';
  return CEM[Math.floor(n / 100)] + (n % 100 ? ' e ' + ate999(n % 100) : '');
}

/** Número inteiro por extenso em português do Brasil (até 999.999.999). */
export function numeroPorExtenso(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999_999) return String(n);
  if (n < 1000) return ate999(n);
  const milhoes = Math.floor(n / 1_000_000), milhares = Math.floor((n % 1_000_000) / 1000), resto = n % 1000;
  const partes: string[] = [];
  if (milhoes) partes.push(milhoes === 1 ? 'um milhão' : ate999(milhoes) + ' milhões');
  if (milhares) partes.push(milhares === 1 ? 'mil' : ate999(milhares) + ' mil');
  if (resto) partes.push(ate999(resto));
  if (partes.length > 1 && resto && (resto < 100 || resto % 100 === 0)) {
    const ult = partes.pop()!; return partes.join(' ') + ' e ' + ult;
  }
  return partes.join(' ');
}

/** Prepara o texto do jeito que a voz foi treinada (números por extenso, aspas fora, % falado). */
export function normalizar(t: string): string {
  return t
    .replace(/(\d+)\s*%/g, (_, d) => d + ' por cento')
    .replace(/\d+/g, d => numeroPorExtenso(Number(d)))
    .replace(/[“”«»"()\[\]]/g, '')
    .replace(/[–—]/g, ',')
    .replace(/…/g, '.')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function simbolos(t: string): string {
  let s = '';
  for (const c of t.toLowerCase()) s += TROCA[c] ?? c;
  return s.normalize('NFD');
}

/** Divide em frases curtas (o motor fala melhor e começa a tocar mais cedo). */
export function frases(texto: string, max = 220): string[] {
  const partes = normalizar(texto).split(/(?<=[.!?])\s+/).filter(Boolean);
  const out: string[] = [];
  for (const p of partes) {
    if (p.length <= max) { out.push(p); continue; }
    let atual = '';
    for (const pedaco of p.split(/(?<=[,;:])\s+/)) {
      if ((atual + ' ' + pedaco).trim().length > max && atual) { out.push(atual.trim()); atual = pedaco; }
      else atual = (atual + ' ' + pedaco).trim();
    }
    if (atual) out.push(atual);
  }
  return out;
}

/** Igual ao Piper: ^ _ (símbolo _)* $ — símbolos desconhecidos são pulados. */
export function paraIds(frase: string, mapa: MapaFonemas): number[] {
  const ids = [...mapa['^'], ...mapa['_']];
  for (const ch of simbolos(frase)) {
    const id = mapa[ch];
    if (id) ids.push(...id, ...mapa['_']);
  }
  ids.push(...mapa['$']);
  return ids;
}

/** Amostras float (-1..1) -> arquivo WAV 16 bits mono. */
export function wav16(amostras: Float32Array, taxa: number): Uint8Array {
  const n = amostras.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const txt = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  txt(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); txt(8, 'WAVE'); txt(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, taxa, true); v.setUint32(28, taxa * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  txt(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, amostras[i])) * 32767, true);
  return new Uint8Array(buf);
}
