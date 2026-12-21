import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {duracaoMs, capaEmbutida, leitorDeBytes, leitorEmBlocos, formatoPorNome} from './midiaFormatos.ts';
import {libraryItem} from './mediaLibrary.ts';
import {medirItem, suportaDuracao} from './mediaDuration.ts';

const aqui = dirname(fileURLToPath(import.meta.url));
const amostra = (n: string) => new Uint8Array(readFileSync(join(aqui, 'midiaAmostras', n)));
const antiga = (n: string) => new Uint8Array(readFileSync(join(aqui, '../app/src/test/resources/media', n)));
// Durações conferidas com ffprobe 6.1.1 nos mesmos arquivos (inclui o atraso do codificador).
const esperado: [string, number][] = [['cbr.mp3', 1567], ['vbr.mp3', 2064], ['capa.mp3', 1071], ['adts.aac', 1254], ['capa.m4a', 1300], ['clip.mov', 800], ['rapido.mp4', 600]];

test('duração real de MP3 (CBR e VBR), AAC, M4A, MOV e MP4', () => {
  for (const [nome, ms] of esperado) {
    const f = formatoPorNome(nome)!;
    const d = duracaoMs(leitorDeBytes(amostra(nome)), f);
    assert.ok(Math.abs(d - ms) <= 60, nome + ': ' + d + ' ms, esperado ' + ms);
  }
  assert.equal(duracaoMs(leitorDeBytes(antiga('tone.wav')), 'wav'), 100);
  assert.equal(duracaoMs(leitorDeBytes(antiga('clip.mp4')), 'isobmff'), 200);
});

test('leitura em blocos pequenos dá o mesmo resultado que o arquivo inteiro', () => {
  for (const [nome] of esperado) {
    const b = amostra(nome), f = formatoPorNome(nome)!;
    let leituras = 0;
    const r = leitorEmBlocos(b.length, (p, n) => { leituras++; return b.slice(p, p + n); }, 512);
    assert.equal(duracaoMs(r, f), duracaoMs(leitorDeBytes(b), f), nome);
    assert.ok(leituras > 0);
  }
});

test('capa embutida em MP3 (ID3 APIC) e M4A (covr) é a imagem original', () => {
  const jpg = amostra('capa.jpg');
  for (const nome of ['capa.mp3', 'capa.m4a']) {
    const c = capaEmbutida(leitorDeBytes(amostra(nome)), formatoPorNome(nome)!);
    assert.ok(c, nome);
    assert.equal(c!.mime, 'image/jpeg');
    assert.deepEqual(Buffer.from(c!.bytes), Buffer.from(jpg), nome);
  }
  assert.equal(capaEmbutida(leitorDeBytes(amostra('cbr.mp3')), 'mp3'), null);
  assert.equal(capaEmbutida(leitorDeBytes(amostra('rapido.mp4')), 'isobmff'), null);
});

test('arquivo trocado ou danificado nunca recebe duração inventada', () => {
  assert.throws(() => duracaoMs(leitorDeBytes(antiga('tone.wav')), 'mp3'));
  assert.throws(() => duracaoMs(leitorDeBytes(amostra('cbr.mp3')), 'isobmff'));
  assert.throws(() => duracaoMs(leitorDeBytes(new Uint8Array([1, 2, 3])), 'aac'));
  assert.throws(() => duracaoMs(leitorDeBytes(amostra('clip.mov').slice(0, 200)), 'isobmff'));
  assert.equal(formatoPorNome('x.webm'), null);
});

test('item da biblioteca recebe duração e capa, preservando identidade', () => {
  const id = '00000000-0000-4000-8000-0000000000a1';
  const mp3 = libraryItem(id, 'Música.mp3', 'audio/mpeg')!, mov = libraryItem('00000000-0000-4000-8000-0000000000a2', 'Filme.mov', 'video/quicktime')!;
  assert.ok(suportaDuracao(mp3) && suportaDuracao(mov));
  const m = medirItem(mp3, leitorDeBytes(amostra('capa.mp3')));
  assert.equal(m.item.id, id);
  assert.ok(m.item.durationMs! > 1000);
  assert.ok(m.capa);
  const v = medirItem(mov, leitorDeBytes(amostra('clip.mov')));
  assert.equal(v.item.durationMs, 800);
  assert.equal(v.capa, null);
  const ruim = medirItem(mp3, leitorDeBytes(new Uint8Array(10)));
  assert.equal(ruim.item.durationMs, undefined);
});
