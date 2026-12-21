import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import test from 'node:test';
import { commitLibrary, emptyLibrary, loadLibrary, type LibraryStore } from './mediaLibrary.ts';
import { parseLocalSubtitles, subtitlesAt } from './mediaSubtitles.ts';

const id = 'efff589d-09c2-4b86-8fe8-39f8acdfe737';
const file = id + '-subtitle-57a1af83-b74f-43e8-bc62-c99b3629b3ff.txt';
const srt = '\ufeff1\r\n00:00:00,100 --> 00:00:01,250\r\n<i>Primeira fala.</i>\r\n\r\n2\r\n00:00:01,000 --> 00:00:03,000\r\nSegunda fala.';
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

test('SRT follows seeks and exact end boundaries, and VTT restores text without formatting tags', () => {
  const cues = parseLocalSubtitles(srt);
  assert.equal(subtitlesAt(cues, 0.099), '');
  assert.equal(subtitlesAt(cues, 0.1), 'Primeira fala.');
  assert.equal(subtitlesAt(cues, 1.1), 'Primeira fala.\nSegunda fala.');
  assert.equal(subtitlesAt(cues, 1.25), 'Segunda fala.');
  assert.equal(subtitlesAt(cues, 3), '');
  assert.equal(subtitlesAt(cues, 0.6), 'Primeira fala.');
  const vtt = 'WEBVTT - Documento local\n\nNOTE metadados\nTexto do comentário\n\nABERTURA\n00:00.500 --> 00:02.000 line:90%\n<v Frederico>Bem-vinda!</v>';
  assert.equal(subtitlesAt(parseLocalSubtitles(vtt), 1.5), 'Bem-vinda!');
  for (const invalid of ['WEBVTT', '1\n00:00:09,000 --> 00:00:02,000\nInvalida', '1\n00:00:02,000 --> 00:00:03,000\n\0']) {
    assert.throws(() => parseLocalSubtitles(invalid));
  }
});

test('local caption file remains bound to the same library video after reopening from disk', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pdfanimado-subtitles-'));
  try {
    const store: LibraryStore = {
      read: slot => { try { return readFileSync(join(dir, slot + '.json'), 'utf8'); } catch { return null; } },
      write: (slot, contents) => writeFileSync(join(dir, slot + '.json'), contents),
    };
    writeFileSync(join(dir, file), srt);
    const video = { id, kind: 'video' as const, name: 'Filme.mp4', file: id + '.mp4' };
    const shown = commitLibrary(store, emptyLibrary(), [video]);
    const subtitle = { file, name: 'fala.srt', sha256: sha256(srt) };
    const saved = commitLibrary(store, shown, [{ ...video, subtitle }]);
    assert.deepEqual(loadLibrary(store), saved);
    const ref = loadLibrary(store).items[0].subtitle!;
    const restored = readFileSync(join(dir, ref.file), 'utf8');
    assert.equal(sha256(restored), ref.sha256);
    assert.equal(subtitlesAt(parseLocalSubtitles(restored), 1.7), 'Segunda fala.');
    assert.throws(() => commitLibrary(store, saved, [{ ...video, subtitle: { ...subtitle, file: '../fala.txt' } }]));
    assert.throws(() => commitLibrary(store, saved, [{ ...video, kind: 'audio', subtitle }]));
    assert.deepEqual(loadLibrary(store), saved);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
