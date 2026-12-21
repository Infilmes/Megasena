export const MAX_SUBTITLE_BYTES = 512 * 1024;
export type SubtitleCue = { startMs: number; endMs: number; text: string };
export type SubtitleReference = { file: string; name: string; sha256: string };

const timeCode = /^(?:(\d{1,3}):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/;
const timingLine = /^(\S+)\s+-->\s+(\S+)(?:[ \t].*)?$/;

function timeMs(value: string) {
  const parts = timeCode.exec(value);
  if (!parts) throw Error('Horário inválido no arquivo de legenda.');
  return ((Number(parts[1] ?? 0) * 60 + Number(parts[2])) * 60 + Number(parts[3])) * 1000 + Number(parts[4]);
}

export function parseLocalSubtitles(input: string): SubtitleCue[] {
  if (input.length > MAX_SUBTITLE_BYTES || input.includes('\0')) throw Error('Arquivo de legenda inválido ou acima do limite.');
  const body = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  const blocks = body.split(/\n[ \t]*\n+/);
  const webvtt = /^WEBVTT(?:[ \t].*|\n|$)/.test(blocks[0]);
  const cues: SubtitleCue[] = [];
  for (const block of webvtt ? blocks.slice(1) : blocks) {
    if (webvtt && /^(NOTE(?:\s|$)|STYLE(?:\s|$)|REGION(?:\s|$))/.test(block)) continue;
    const lines = block.split('\n');
    const timeIndex = lines[0].includes('-->') ? 0 : 1;
    const timing = timingLine.exec(lines[timeIndex]?.trim() ?? '');
    if (!timing || cues.length >= 10000) throw Error('Bloco inválido no arquivo de legenda.');
    const startMs = timeMs(timing[1]);
    const endMs = timeMs(timing[2]);
    const text = lines.slice(timeIndex + 1).join('\n')
      .replace(/<\/?(?:b|i|u|c|ruby|rt|v|lang)(?:[ .][^<>]*)?>/gi, '').trim();
    if (endMs <= startMs || !text || text.length > 2048) throw Error('Intervalo ou texto da legenda inválido.');
    cues.push({ startMs, endMs, text });
  }
  if (!cues.length) throw Error('O arquivo não contém legendas SRT ou WebVTT.');
  return cues.sort((a, b) => a.startMs - b.startMs);
}

export function subtitlesAt(cues: readonly SubtitleCue[], timeSeconds: number) {
  const now = Math.round(timeSeconds * 1000);
  return cues.filter(cue => cue.startMs <= now && now < cue.endMs).map(cue => cue.text).join('\n');
}

export function isSubtitleReference(value: unknown, itemId: string): value is SubtitleReference {
  if (!value || typeof value !== 'object') return false;
  const ref = value as SubtitleReference;
  return typeof ref.file === 'string' && ref.file.startsWith(itemId + '-subtitle-') &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.txt$/.test(ref.file.slice(itemId.length + 10)) &&
    typeof ref.name === 'string' && /\S/.test(ref.name) && ref.name.length <= 240 &&
    typeof ref.sha256 === 'string' && /^[a-f0-9]{64}$/.test(ref.sha256);
}
