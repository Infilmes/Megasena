// As 11 vozes criadas para a PMI (ZONOS3-Mini no aparelho): fichas, arquivos do motor e preparo do texto.
import { falado, frases } from './rapidoTexto.ts';
import type { GeneroVoz } from './vozesRapidoLogica.ts';

export type EstiloVoz = 'conversa' | 'historia' | 'radio' | 'madura';
export type LetraVoz = 'A' | 'C' | 'E' | 'F' | 'H' | 'I' | 'J' | 'K' | 'L' | 'M' | 'N';
export type FichaPmi = { id: LetraVoz; genero: GeneroVoz; estilo: EstiloVoz; nome: string };
const f = (id: LetraVoz, genero: GeneroVoz, estilo: EstiloVoz, nome: string): FichaPmi => ({ id, genero, estilo, nome });
export const VOZES_PMI: readonly FichaPmi[] = [
  f('A', 'feminina', 'conversa', 'Mulher, conversa'),
  f('L', 'masculina', 'conversa', 'Homem, conversa 1'), f('M', 'masculina', 'conversa', 'Homem, conversa 2'),
  f('E', 'feminina', 'historia', 'Mulher, história para dormir'), f('C', 'masculina', 'historia', 'Homem, história para dormir'),
  f('N', 'feminina', 'radio', 'Mulher, rádio e anúncio'), f('F', 'masculina', 'radio', 'Homem, rádio e anúncio'),
  f('H', 'feminina', 'madura', 'Mulher madura 1'), f('I', 'feminina', 'madura', 'Mulher madura 2'),
  f('J', 'masculina', 'madura', 'Homem maduro 1'), f('K', 'masculina', 'madura', 'Homem maduro 2'),
];

/** Só entram no app as que a dona aprovar NESTA versão leve (áudios "Leve"). Vazio = nada aparece para a pessoa. */
const APROVADAS: readonly LetraVoz[] = ['A', 'C', 'E', 'F', 'H', 'I', 'J', 'K', 'L', 'M', 'N'];
// Só a montagem de teste (emulador) define esta variável; o app da pessoa nunca a leva.
const EM_TESTE = (process.env.EXPO_PUBLIC_VOZES_PMI_TESTE ?? '').split('').filter((c: string): c is LetraVoz => VOZES_PMI.some(v => v.id === c));
export const APROVADAS_NO_CELULAR: readonly LetraVoz[] = APROVADAS.length ? APROVADAS : EM_TESTE;
/** Letras por segundo pedidas ao motor; na velocidade normal quem manda é a própria voz. */
export const ritmoDaVelocidade = (v: number | undefined) => !v || Math.abs(v - 1) < 0.02 ? 0 : Math.min(28, Math.max(8, 15.5 * v));
export const vozesDisponiveis = (aprovadas: readonly LetraVoz[] = APROVADAS_NO_CELULAR) => VOZES_PMI.filter(v => aprovadas.includes(v.id));

export type ArquivoMotor = { nome: string; url: string; bytes: number; sha256: string };
/** Versões fixas (o endereço leva o número da revisão); conferidos por SHA-256 depois de baixar. */
export const ARQUIVOS_MOTOR: readonly ArquivoMotor[] = [
  { nome: 'voz-motor.gguf', bytes: 663150624, sha256: '66fceb6d73a8c30bde80249e4112bb308380ab7f3384fa11c8e4048115e4ceec',
    url: 'https://huggingface.co/Zyphra/ZONOS3-Mini/resolve/8843977b1f3340c2bd8d7082692809ad5189e33c/gguf/backbone-ptq.gguf' },
  { nome: 'voz-som.gguf', bytes: 198286592, sha256: '26614ddc8809faa7a3c6fb06012e265b605549dc0f2e540552ad9053f20c09e6',
    url: 'https://huggingface.co/shefowl/ZONOS3-Mini-zac-q8-GGUF/resolve/07bfbd5351cff63b1f7afa9270a51b3a66141c8b/zac-keep2-q8.gguf' },
];
export const bytesDoMotor = (l: readonly ArquivoMotor[] = ARQUIVOS_MOTOR) => l.reduce((s, a) => s + a.bytes, 0);

const LIMITE = 220;
/** Frases já por extenso, na ordem. Curtas demais são juntadas à seguinte: sozinhas saem com entonação estranha. */
export function frasesParaFalar(texto: string): string[] {
  const out: string[] = [];
  for (const p of frases(texto, LIMITE)) {
    // Sem vírgula para quebrar, a frase pode passar do limite: corta entre palavras.
    let resto = p.trim();
    while (resto.length > LIMITE) { const c = resto.lastIndexOf(' ', LIMITE); const n = c > 40 ? c : LIMITE; out.push(resto.slice(0, n).trim()); resto = resto.slice(n).trim(); }
    if (resto) out.push(resto);
  }
  const juntas: string[] = [];
  for (const p of out) {
    const ant = juntas[juntas.length - 1];
    if (ant && ant.length < 25 && ant.length + p.length < LIMITE) juntas[juntas.length - 1] = `${ant} ${p}`; else juntas.push(p);
  }
  return juntas.map(p => falado(p).replace(/\s+/g, ' ').trim()).filter(p => /[\p{L}\p{N}]/u.test(p));
}

/**
 * Memória medida em servidor ARM (vozes-19, 30/12): 0,94 GB no modo normal; no modo econômico fala com teto de 0,4 GB,
 * com o mesmo som, lendo o modelo direto do armazenamento (3 a 13 s para 8 s de fala, conforme o processador).
 * Aparelho vendido com 2 GB informa cerca de 1,8; o de 4 GB, cerca de 3,6.
 */
export const MEMORIA_MINIMA = 1.6 * 1024 ** 3;
export const precisaEconomia = (memoriaTotal: number | null | undefined) => Boolean(memoriaTotal) && memoriaTotal! < 3.3 * 1024 ** 3;
export function motivoSemVoz(memoriaTotal: number | null | undefined, espacoLivre: number | null | undefined, bytes: number): string | null {
  if (memoriaTotal && memoriaTotal < MEMORIA_MINIMA) return 'Estas vozes precisam de um aparelho com 2 GB de memória ou mais.';
  if (espacoLivre !== null && espacoLivre !== undefined && espacoLivre < bytes * 1.1) return `Libere espaço no aparelho: as vozes ocupam ${(bytes / 1e9).toFixed(1).replace('.', ',')} GB.`;
  return null;
}
