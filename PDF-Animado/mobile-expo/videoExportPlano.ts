// Plano do vídeo MP4 (H.264 + AAC) feito no próprio aparelho.
// Esta parte é só lógica: o módulo nativo (modules/pdfanimado-video) recebe o trabalho pronto e validado.
import type {TimedAudio} from './timedAudio.ts';

export type TrechoAudio = {uri: string; inicioMs: number; deMs: number; ateMs: number; volume: number};
export type TrabalhoVideo = {quadros: string[]; fps: number; largura: number; altura: number; bitrate: number; audio: TrechoAudio[]; duracaoMs: number; saida: string};

/** Limite do vídeo exportado: 10 minutos. A mistura de áudio no Android usa arquivo mapeado, não a memória toda. */
export const VIDEO_MAX_MS = 10 * 60 * 1000;
export const VIDEO_FPS = [12, 24, 25, 30, 60] as const;
export const VIDEO_LADO_MAX = 1920;

const inteiro = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
const multiplo16 = (n: number) => Math.max(16, Math.round(n / 16) * 16);

/** Tamanho em pixels para a proporção (ex.: '9:16'), lado curto ≈ ladoCurto, sempre múltiplo de 16 (exigência de vários codificadores H.264). */
export function tamanhoSaida(proporcao: string, ladoCurto = 720) {
  const [a, b] = proporcao.split(':').map(Number);
  if (!(a > 0 && b > 0) || !(ladoCurto >= 144 && ladoCurto <= 1080)) throw Error('Proporção do vídeo inválida.');
  const r = a / b;
  let largura = r >= 1 ? ladoCurto * r : ladoCurto, altura = r >= 1 ? ladoCurto : ladoCurto / r;
  const maior = Math.max(largura, altura);
  if (maior > VIDEO_LADO_MAX) { largura = largura * VIDEO_LADO_MAX / maior; altura = altura * VIDEO_LADO_MAX / maior; }
  return {largura: multiplo16(largura), altura: multiplo16(altura)};
}

/** Tamanho do vídeo a partir de uma captura (ex.: PNG 1080×608 da cena 3D), mantendo a proporção. */
export function tamanhoDaCaptura(largura: number, altura: number) {
  if (!(largura > 0 && altura > 0)) throw Error('Captura sem tamanho.');
  const f = Math.min(1, VIDEO_LADO_MAX / Math.max(largura, altura));
  return {largura: multiplo16(largura * f), altura: multiplo16(altura * f)};
}

/** Instantes (ms) de cada quadro: o quadro i mostra a animação em i/fps segundos. */
export function temposDosQuadros(duracaoMs: number, fps: number) {
  if (!inteiro(duracaoMs) || duracaoMs < 1 || duracaoMs > VIDEO_MAX_MS) throw Error('O vídeo pode ter até 10 minutos.');
  if (!(VIDEO_FPS as readonly number[]).includes(fps)) throw Error('Quadros por segundo inválidos.');
  const total = Math.max(1, Math.ceil(duracaoMs * fps / 1000));
  return Array.from({length: total}, (_, i) => Math.min(duracaoMs, Math.round(i * 1000 / fps)));
}

/** Taxa de bits do H.264: cerca de 0,1 bit por pixel por quadro, entre 1 e 12 Mbit/s. */
export function bitratePara(largura: number, altura: number, fps: number) {
  return Math.round(Math.min(12_000_000, Math.max(1_000_000, largura * altura * fps * 0.1)));
}

/**
 * Faixas de áudio da linha do tempo do Animar que entram no MP4.
 * Mudas ou com volume zero ficam de fora; trechos além do fim do vídeo são cortados.
 * Vídeos importados (VIDEO) entram pelo som que tiverem; sem faixa de som, o nativo pula.
 */
export function trechosDeAudio(media: readonly TimedAudio[] | undefined, duracaoMs: number): TrechoAudio[] {
  const out: TrechoAudio[] = [];
  for (const c of media ?? []) {
    if (c.muted || !(c.volume > 0) || !c.localPath.startsWith('file:///')) continue;
    const inicio = c.startMs, cabe = Math.min(c.sourceOutMs - c.sourceInMs, duracaoMs - inicio);
    if (!(cabe > 0)) continue;
    out.push({uri: c.localPath, inicioMs: inicio, deMs: c.sourceInMs, ateMs: c.sourceInMs + cabe, volume: Math.min(1, c.volume)});
  }
  return out;
}

/**
 * Índices de quadros de uma volta 360° repetida até durar pelo menos `minMs` (a órbita
 * de 24 ou 36 quadros vira um vídeo de alguns segundos que gira de forma contínua).
 */
export function repetirVolta(quadros: number, fps: number, minMs = 6000) {
  if (!inteiro(quadros) || quadros < 2 || quadros > 360) throw Error('Quantidade de quadros inválida.');
  const voltas = Math.max(1, Math.ceil(minMs * fps / 1000 / quadros));
  return Array.from({length: quadros * voltas}, (_, i) => i % quadros);
}

export function validarTrabalho(t: TrabalhoVideo): TrabalhoVideo {
  if (!t || !Array.isArray(t.quadros) || t.quadros.length < 1) throw Error('Nenhum quadro para o vídeo.');
  if (!(VIDEO_FPS as readonly number[]).includes(t.fps)) throw Error('Quadros por segundo inválidos.');
  if (!inteiro(t.largura) || !inteiro(t.altura) || t.largura % 16 || t.altura % 16 || t.largura < 16 || t.altura < 16 || Math.max(t.largura, t.altura) > VIDEO_LADO_MAX) throw Error('Tamanho do vídeo inválido.');
  if (!inteiro(t.duracaoMs) || t.duracaoMs < 1 || t.duracaoMs > VIDEO_MAX_MS) throw Error('O vídeo pode ter até 10 minutos.');
  if (t.quadros.length > Math.ceil(t.duracaoMs * t.fps / 1000) + 1) throw Error('Quadros demais para a duração.');
  if (t.quadros.some(q => typeof q !== 'string' || !q.startsWith('file:///'))) throw Error('Quadro fora do aparelho.');
  if (!inteiro(t.bitrate) || t.bitrate < 100_000 || t.bitrate > 20_000_000) throw Error('Taxa de bits inválida.');
  if (typeof t.saida !== 'string' || !t.saida.startsWith('file:///') || !/\.mp4$/i.test(t.saida)) throw Error('Destino do vídeo inválido.');
  if (!Array.isArray(t.audio) || t.audio.length > 12) throw Error('Faixas de áudio demais.');
  for (const a of t.audio) {
    if (!a || !a.uri.startsWith('file:///') || !inteiro(a.inicioMs) || !inteiro(a.deMs) || !inteiro(a.ateMs) || a.inicioMs < 0 || a.deMs < 0 || a.ateMs <= a.deMs || a.inicioMs + a.ateMs - a.deMs > t.duracaoMs || !(a.volume > 0 && a.volume <= 1)) throw Error('Faixa de áudio inválida.');
  }
  return t;
}

/** Monta o trabalho a partir dos quadros já capturados. */
export function trabalhoVideo(o: {quadros: string[]; fps: number; largura: number; altura: number; duracaoMs: number; saida: string; media?: readonly TimedAudio[]}): TrabalhoVideo {
  return validarTrabalho({quadros: o.quadros, fps: o.fps, largura: o.largura, altura: o.altura, bitrate: bitratePara(o.largura, o.altura, o.fps), audio: trechosDeAudio(o.media, o.duracaoMs), duracaoMs: o.duracaoMs, saida: o.saida});
}

export function nomeDoVideo(prefixo: string, agora = new Date()) {
  const base = prefixo.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 40) || 'video';
  return base + '-' + agora.toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.mp4';
}

/** Texto de progresso em português simples. */
export function textoProgresso(etapa: 'quadros' | 'video' | 'audio', feito: number, total: number) {
  const pct = total > 0 ? Math.min(100, Math.round(feito * 100 / total)) : 0;
  if (etapa === 'quadros') return 'Preparando quadro ' + Math.min(feito, total) + ' de ' + total + ' (' + pct + '%)';
  if (etapa === 'video') return 'Montando o vídeo: ' + pct + '%';
  return 'Juntando o som: ' + pct + '%';
}
