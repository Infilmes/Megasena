import { fichaPmi } from './vozesAppLogica.ts';
// Parte da tela Narrar que não depende do aparelho: escolha de páginas, limpeza do texto tirado do PDF,
// gravação do WAV em pedaços (cabeçalho + PCM 16 bits, sem guardar a narração inteira na memória),
// nome do arquivo, limites e a entrega da narração pronta para o Criar meu PDF Animado.
// Conferida por node --test (narrarLogica.test.ts).

export const MAX_TEXTO_NARRAR = 20000;
export const PAUSA_ENTRE_FRASES_MS = 220;
export const VELOCIDADES = [0.75, 0.9, 1, 1.15, 1.3] as const;
/** Limite de mídia por página aceito pelo Criar meu PDF Animado (nativePageMedia / AnimatedPDFStudio). */
export const LIMITE_MIDIA_PAGINA = 64 * 1024 * 1024;

/** "1-3, 5, 8-9" -> índices 0-based, sem repetição, na ordem; "todas"/vazio -> todas. */
export function intervaloPaginas(texto: string, total: number): number[] {
  if (!Number.isSafeInteger(total) || total < 1) throw Error('O PDF não tem páginas.');
  const t = texto.trim().toLowerCase();
  if (!t || t === 'todas' || t === 'tudo' || t === 'all') return Array.from({ length: total }, (_, i) => i);
  const saida: number[] = [], vistos = new Set<number>();
  for (const parte of t.split(/[,;]+/).map(p => p.trim()).filter(Boolean)) {
    const m = parte.match(/^(\d+)\s*(?:-|a|até|to)\s*(\d+)$/) ?? parte.match(/^(\d+)$/);
    if (!m) throw Error(`Não entendi "${parte}". Use, por exemplo: 1-3, 5`);
    const a = Number(m[1]), b = Number(m[2] ?? m[1]);
    if (a < 1 || b < 1 || a > total || b > total) throw Error(`Página fora do PDF (1 a ${total}).`);
    const [ini, fim] = a <= b ? [a, b] : [b, a];
    for (let p = ini; p <= fim; p++) if (!vistos.has(p - 1)) { vistos.add(p - 1); saida.push(p - 1); }
  }
  if (!saida.length) throw Error('Escolha ao menos uma página.');
  return saida;
}

/** Texto tirado do PDF: junta palavras quebradas por hífen no fim da linha, une linhas e tira espaços sobrando. */
export function limparTextoExtraido(bruto: string): string {
  return String(bruto ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00ad/g, '')
    .replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .split(/\n{2,}/).map(p => p.replace(/\n/g, ' ').trim()).filter(Boolean).join('\n\n')
    .trim();
}

/** Junta o texto das páginas escolhidas, na ordem, pulando páginas sem texto. */
export function textoDasPaginas(porPagina: ReadonlyMap<number, string> | Record<string, string>, indices: readonly number[]): { texto: string; vazias: number[] } {
  const ler = (i: number) => porPagina instanceof Map ? porPagina.get(i) : (porPagina as Record<string, string>)[String(i)];
  const partes: string[] = [], vazias: number[] = [];
  for (const i of indices) { const t = limparTextoExtraido(ler(i) ?? ''); if (t) partes.push(t); else vazias.push(i); }
  const texto = partes.join('\n\n');
  return { texto: texto.length > MAX_TEXTO_NARRAR ? texto.slice(0, MAX_TEXTO_NARRAR) : texto, vazias };
}

/** Cabeçalho WAV PCM 16 bits mono para `amostras` amostras. */
export function cabecalhoWav(amostras: number, taxa: number): Uint8Array {
  if (!Number.isSafeInteger(amostras) || amostras < 0 || !Number.isSafeInteger(taxa) || taxa <= 0) throw Error('WAV inválido.');
  const b = new ArrayBuffer(44), v = new DataView(b), dados = amostras * 2;
  const txt = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  txt(0, 'RIFF'); v.setUint32(4, 36 + dados, true); txt(8, 'WAVE'); txt(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, taxa, true); v.setUint32(28, taxa * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  txt(36, 'data'); v.setUint32(40, dados, true);
  return new Uint8Array(b);
}

/** Amostras float (-1..1) -> PCM 16 bits little-endian (mesmo arredondamento de vozTexto.wav16). */
export function pcm16(amostras: Float32Array): Uint8Array {
  const b = new ArrayBuffer(amostras.length * 2), v = new DataView(b);
  for (let i = 0; i < amostras.length; i++) v.setInt16(i * 2, Math.max(-1, Math.min(1, amostras[i])) * 32767, true);
  return new Uint8Array(b);
}

export const silencio = (ms: number, taxa: number) => new Float32Array(Math.round(ms * taxa / 1000));

/**
 * Grava a narração em pedaços: `escrever(bytes, posicao)` grava no arquivo. Começa com um cabeçalho
 * provisório, acrescenta cada frase (com pausa entre elas) e no fim reescreve o cabeçalho com o tamanho real.
 */
export function gravadorWav(taxa: number, escrever: (bytes: Uint8Array, posicao: number) => Promise<void>, pausaMs = PAUSA_ENTRE_FRASES_MS) {
  let amostras = 0, posicao = 44, comecou = false, fechado = false;
  const pausa = silencio(pausaMs, taxa);
  return {
    async acrescentar(frase: Float32Array) {
      if (fechado) throw Error('Gravação já terminada.');
      if (!comecou) { await escrever(cabecalhoWav(0, taxa), 0); comecou = true; }
      else if (pausa.length) { const p = pcm16(pausa); await escrever(p, posicao); posicao += p.length; amostras += pausa.length; }
      const b = pcm16(frase); await escrever(b, posicao); posicao += b.length; amostras += frase.length;
    },
    async terminar() {
      if (!comecou) await escrever(cabecalhoWav(0, taxa), 0);
      await escrever(cabecalhoWav(amostras, taxa), 0); fechado = true;
      return { amostras, bytes: 44 + amostras * 2, duracaoMs: Math.round(amostras * 1000 / taxa) };
    },
    get amostras() { return amostras; },
  };
}

/** "Narração · Voz 4 · 16-12-2026 10h30.wav" -> nome de arquivo sem caracteres problemáticos. */
export function nomeNarracao(voz: number, agora: Date, titulo = ''): string {
  const d = (n: number) => String(n).padStart(2, '0');
  const base = (titulo.trim() ? titulo.trim().slice(0, 40) + ' - ' : '') + `Narracao Voz ${fichaPmi(voz)?.nome ?? voz} ${agora.getFullYear()}-${d(agora.getMonth() + 1)}-${d(agora.getDate())} ${d(agora.getHours())}h${d(agora.getMinutes())}`;
  return base.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ._-]+/g, '').replace(/\s+/g, ' ').trim() + '.wav';
}

export function duracaoTexto(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export const cabeNaPagina = (bytes: number) => Number.isSafeInteger(bytes) && bytes > 44 && bytes <= LIMITE_MIDIA_PAGINA;

// Entrega da narração pronta para o Criar meu PDF Animado (mesmo padrão de studioHandoff: retira uma vez, vale 30 min).
export type NarracaoPronta = { uri: string; nome: string; voz: number; bytes: number; duracaoMs: number; pagina: number | null };
let pendente: { n: NarracaoPronta; em: number } | null = null;
const VALIDADE_MS = 30 * 60 * 1000;
export function entregarNarracao(n: NarracaoPronta, agora = Date.now()) {
  if (!n.uri || !cabeNaPagina(n.bytes)) throw Error(n.bytes > LIMITE_MIDIA_PAGINA ? 'Narração longa demais para uma página (máximo 64 MB, cerca de 11 minutos). Narre menos páginas de cada vez.' : 'Narração vazia.');
  pendente = { n: { ...n }, em: agora };
}
export function verNarracao(agora = Date.now()): NarracaoPronta | null { return pendente && agora - pendente.em <= VALIDADE_MS ? pendente.n : null; }
export function retirarNarracao(agora = Date.now()): NarracaoPronta | null { const n = verNarracao(agora); pendente = null; return n; }
