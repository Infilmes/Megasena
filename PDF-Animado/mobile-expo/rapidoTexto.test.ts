import test from 'node:test'; import assert from 'node:assert/strict';
import { normalizar, codificar, layoutPalavras, layoutQuadros, frases, ruido, VOCAB } from './rapidoTexto.ts';

test('vocabulário igual ao do modelo', () => {
  assert.equal(VOCAB.length, 50); assert.equal(VOCAB[2], ' '); assert.equal(VOCAB[3], 'a');
});

test('texto falado em pt-BR', () => {
  assert.equal(normalizar('Você acha que controla a sua vida.'), 'você acha que controla a sua vida.');
  assert.equal(normalizar('Custa R$ 1.250,50, ou 30% a menos!'), 'custa mil duzentos e cinquenta reais e cinquenta centavos, ou trinta por cento a menos!');
  assert.equal(normalizar('“Olá”, disse o Sr. Silva.'), 'olá, disse o senhor silva.');
});

test('linha do tempo igual ao model.py', () => {
  const ids = codificar('ab cd');
  assert.deepEqual(layoutPalavras(ids), { cw: [0, 0, 0, 1, 1], ws: [0, 0, 0, 3, 3] });
  const { fw, fp } = layoutQuadros([0, 0, 0, 1, 1], [1, 1, 0.6, 1, 0.4]);
  assert.deepEqual(fw, [0, 0, 0, 1]); assert.deepEqual([...fp].map(x => +x.toFixed(3)), [0, 0.333, 0.667, 0]);
});

test('frases e ruído', () => {
  assert.deepEqual(frases('Um. Dois? Três!'), ['Um.', 'Dois?', 'Três!']);
  assert.ok(frases('palavra, '.repeat(40)).every(f => f.length <= 110));
  const r = ruido(10000, 1); const m = r.reduce((a, b) => a + b) / r.length; const v = r.reduce((a, b) => a + b * b, 0) / r.length;
  assert.ok(Math.abs(m) < 0.05 && Math.abs(v - 1) < 0.08);
});
