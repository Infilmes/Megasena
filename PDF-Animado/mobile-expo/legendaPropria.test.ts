import test from 'node:test';
import assert from 'node:assert/strict';
import { ARQUIVO_FALA, palavrasDaLegenda } from './legendaPropriaLogica.ts';
import { segmentsToCues } from './mediaSubtitleGen.ts';
test('palavras com tempo viram legenda', () => {
  const r = palavrasDaLegenda('160\t400\tOlá\n400\t480\t,\n480\t900\tmundo.\n\nlixo\n3000\t3400\tTchau\n');
  assert.equal(r.text, 'Olá, mundo. Tchau');
  const c = segmentsToCues(r.segments);
  assert.deepEqual(c.map(x => x.text), ['Olá, mundo.', 'Tchau']); assert.equal(c[0].startMs, 160); assert.equal(c[1].startMs, 3000);
});
test('sem fala não inventa palavras', () => assert.deepEqual(palavrasDaLegenda(''), { segments: [], text: '' }));
test('arquivo do reconhecedor em versão fixa', () => { assert.match(ARQUIVO_FALA.sha256, /^[0-9a-f]{64}$/); assert.match(ARQUIVO_FALA.url, /\/resolve\/[0-9a-f]{40}\//); });
