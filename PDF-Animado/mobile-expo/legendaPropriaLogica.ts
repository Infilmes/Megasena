// Parte pura do reconhecedor de fala próprio: qual arquivo baixar e como ler as palavras com seus tempos.
import type { ArquivoMotor } from './vozesPmiLogica.ts';
import type { SpeechSegment } from './mediaSubtitleGen.ts';

export const ARQUIVO_FALA: ArquivoMotor = {
  nome: 'fala.bin', bytes: 355615679, sha256: '8c9040ced595471a2f2c7a1c7c97ef1b465b3dffee1f23f9f6bd3c260899702a',
  url: 'https://huggingface.co/JoaoZaokk/parakeet-tdt-0.6b-v3-ggml/resolve/e72a7969e26fcd715546696a4b029e380b233f9e/ggml-parakeet-tdt-0.6b-v3-q4_0.bin',
};
/** Medido: 0,57 GB em uso; pede 2 GB para sobrar para o resto do aparelho (1,7 porque o sistema informa um pouco menos). */
export const MEMORIA_LEGENDA = 1.7 * 1024 ** 3;

/** Uma palavra por linha: "início em ms, fim em ms, palavra", separados por tabulação. */
export function palavrasDaLegenda(bruto: string): { segments: SpeechSegment[]; text: string } {
  const segments: SpeechSegment[] = [];
  for (const l of bruto.split('\n')) {
    const [a, b, ...resto] = l.split('\t'), segment = resto.join(' ').trim(), ini = Number(a), fim = Number(b);
    if (!segment || !a || !Number.isFinite(ini) || !Number.isFinite(fim)) continue;
    const ant = segments[segments.length - 1];
    // Pontuação solta gruda na palavra anterior.
    if (ant && /^[\p{P}]+$/u.test(segment) && !/^[-–—"“(¿¡]+$/u.test(segment)) { ant.segment += segment; continue; }
    segments.push({ startTimeMillis: ini, endTimeMillis: Math.max(fim, ini + 1), segment });
  }
  return { segments, text: segments.map(s => s.segment).join(' ') };
}
