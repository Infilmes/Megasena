import test from 'node:test';import assert from 'node:assert/strict';
import {anatomia, fasePedida, sexoPedido} from './corpoHumano.ts';import {montarPedido} from './zimagePipeline.ts';
const q = {maos: true, rosto: true};
test('cada idade cai na fase certa e tem mão própria', () => {
  assert.deepEqual([1, 5, 15, 25, 40, 50, 70].map(n => fasePedida(`a ${n}-year-old person`, n)), ['bebe', 'crianca', 'adolescente', 'jovem', 'adulto', 'meia', 'idoso']);
  assert.equal(new Set([1, 5, 15, 25, 40, 50, 70].map(n => anatomia('a person', n, q).join())).size, 7);
});
test('homem e mulher diferem só em adultos; menores nunca', () => {
  assert.notDeepEqual(anatomia('a man', 40, q), anatomia('a woman', 40, q));
  for (const n of [1, 5, 12, 16]) assert.deepEqual(anatomia('a boy', n, q), anatomia('a girl', n, q));
  assert.equal(sexoPedido('a man and a woman'), null);
});
test('grupo ou adulto com criança não recebe uma descrição só', () => { for (const x of ['a woman with her baby', 'a family on a beach', 'two men']) assert.deepEqual(anatomia(x, null, q), []); });
test('pés só quando aparecem; cabelo descrito não é trocado', () => {
  assert.doesNotMatch(anatomia('a man in a suit', 40, q).join(), /feet|toes/); assert.match(anatomia('a barefoot man', 40, q).join(), /five toes.*male feet/);
  assert.doesNotMatch(anatomia('a 70-year-old woman with red hair', 70, q).join(), /gray/);
  assert.match(montarPedido('a barefoot 70-year-old woman on a porch', 'Realista', 3), /older feet/);
});

test('"da cabeça aos pés" não descreve dedos do pé de quem está calçado', () => { assert.doesNotMatch(montarPedido('a 52-year-old man giving a talk, full body shot from head to toe', 'Realista', 3), /toes|male feet/); });
