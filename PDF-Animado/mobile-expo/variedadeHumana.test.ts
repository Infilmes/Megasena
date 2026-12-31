import test from 'node:test';import assert from 'node:assert/strict';
import {cuidadoDaMao, tracosDaPessoa, epocaPedida} from './variedadeHumana.ts';import {montarPedido} from './zimagePipeline.ts';
const P = 'a 40-year-old woman in a market';
test('pessoas novas saem diferentes; a mesma semente repete a mesma pessoa', () => {
  const v = new Set(Array.from({length: 200}, (_, i) => montarPedido(P, 'Realista', i * 7919))); assert.ok(v.size > 180, '' + v.size);
  assert.equal(montarPedido(P, 'Realista', 5), montarPedido(P, 'Realista', 5));
  assert.equal(montarPedido(P, 'Realista'), montarPedido(P, 'Realista'));
});
test('o que a pessoa descreveu não é trocado', () => {
  for (let i = 0; i < 100; i++) assert.doesNotMatch(tracosDaPessoa('a man with a big nose, green eyes and long fingers', i).join(', '), /nose|eyes|fingers/);
});
test('criança, plano aberto, de costas e paisagem não recebem traços', () => {
  for (const x of ['a 5-year-old girl smiling', 'a boy playing', 'a woman on a beach, wide shot', 'a man, rear view, seen from behind', 'a lighthouse']) assert.equal(montarPedido(x, 'Realista', 3), montarPedido(x, 'Realista'), x);
});
test('época pedida: nada moderno; ano de objeto ou de hoje não conta', () => {
  assert.equal(epocaPedida('a Chinese village in 1820'), '1820'); assert.equal(epocaPedida('an 18th-century village'), '18th-century'); assert.equal(epocaPedida('a street in 2026'), null); assert.equal(epocaPedida('a 1970 car'), null);
  assert.match(montarPedido('a Chinese village in 1820', 'Realista'), /accurate to 1820, nothing modern/);
});

test('mãos: muitas combinações, cuidado conforme a vida descrita, unha descrita não é trocada', () => {
  const v = new Set(Array.from({length: 300}, (_, i) => tracosDaPessoa('a woman', i * 104729).slice(3, 6).join())); assert.ok(v.size > 80, '' + v.size);
  assert.match(cuidadoDaMao('a farmer'), /calluses/); assert.match(cuidadoDaMao('a wealthy woman'), /moisturized/); assert.match(cuidadoDaMao('a woman'), /bare nails/);
  assert.doesNotMatch(tracosDaPessoa('a woman with long red nails', 3).join(), /nails/);
});
