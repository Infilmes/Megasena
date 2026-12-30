import test from 'node:test';
import assert from 'node:assert/strict';
import { VOZES_PMI, APROVADAS_NO_CELULAR, vozesDisponiveis, frasesParaFalar, motivoSemVoz, precisaEconomia } from './vozesPmiLogica.ts';
import { CODIGOS_VOZES } from './vozesPmiCodigos.ts';

test('cada voz tem código próprio no formato que o motor lê', () => {
  assert.equal(new Set(VOZES_PMI.map(v => v.id)).size, 11);
  assert.deepEqual(Object.keys(CODIGOS_VOZES).sort(), VOZES_PMI.map(v => v.id).sort());
  for (const b of Object.values(CODIGOS_VOZES)) assert.equal(Buffer.from(b, 'base64').subarray(1, 6).toString(), 'NUMPY');
  assert.equal(new Set(Object.values(CODIGOS_VOZES)).size, 11);
});
test('os 8 estilos pedidos têm voz', () => {
  assert.equal(new Set(VOZES_PMI.map(v => v.genero + v.estilo)).size, 8);
});
test('voz sem aprovação não aparece', () => {
  assert.equal(vozesDisponiveis().length, APROVADAS_NO_CELULAR.length);
  assert.deepEqual(vozesDisponiveis(['C', 'A']).map(v => v.id), ['A', 'C']);
});
test('texto vira frases por extenso, sem perder palavra', () => {
  assert.deepEqual(frasesParaFalar('Custa R$ 25,50 hoje mesmo, pode acreditar nisso. Compre!'), ['Custa vinte e cinco reais e cinquenta centavos hoje mesmo, pode acreditar nisso.', 'Compre!']);
  assert.deepEqual(frasesParaFalar('Oi! Tudo bem com você por aí?'), ['Oi! Tudo bem com você por aí?']);
  assert.deepEqual(frasesParaFalar(' ... \n --- '), []);
  const longo = Array.from({ length: 120 }, (_, i) => 'palavra' + 'abcdefghij'[i % 10]).join(' ');
  const p = frasesParaFalar(longo); assert.ok(p.every(x => x.length <= 220)); assert.equal(p.join(' '), longo);
});
test('aparelho sem memória ou espaço recebe explicação', () => {
  assert.match(motivoSemVoz(1 * 1024 ** 3, 9e9, 8.6e8)!, /memória/);
  assert.match(motivoSemVoz(6 * 1024 ** 3, 1e8, 8.6e8)!, /0,9 GB/);
  assert.equal(motivoSemVoz(6 * 1024 ** 3, 9e9, 8.6e8), null);
  assert.equal(motivoSemVoz(null, null, 8.6e8), null);
});
test('as 11 vozes aprovadas pela dona em 30/12 aparecem no app sem variável de teste', () => {
  assert.deepEqual([...APROVADAS_NO_CELULAR].sort().join(''), 'ACEFHIJKLMN');
});
test('celular de 2 GB (informa 1,8) tem as mesmas vozes no modo econômico; de 1 GB, não', () => {
  assert.equal(motivoSemVoz(1.8 * 1024 ** 3, 5e9, 1e9), null); assert.match(motivoSemVoz(0.9 * 1024 ** 3, 5e9, 1e9) ?? '', /2 GB/);
  assert.equal(precisaEconomia(1.8 * 1024 ** 3), true); assert.equal(precisaEconomia(2.8 * 1024 ** 3), true); assert.equal(precisaEconomia(3.6 * 1024 ** 3), false); assert.equal(precisaEconomia(null), false);
});
