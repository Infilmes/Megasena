import test from 'node:test';import assert from 'node:assert/strict';
import {classePedida, aparenciaDaClasse} from './classeSocial.ts';import {aplicarGlossario} from './traducaoPt.ts';import {montarPedido} from './zimagePipeline.ts';
test('sem dizer é classe média; pobre e rico só quando pedido, para qualquer origem', () => {
  for (const x of ['a Brazilian fisherman', 'an African woman', 'a German man', 'a Black Brazilian man']) { assert.equal(classePedida(x), null); assert.match(montarPedido(x, 'Realista'), /middle-class/); }
  for (const [pt, c] of [['mulher de classe alta', 'alta'], ['homem de classe média baixa', 'baixa'], ['homem pobre', 'pobre'], ['mulher rica', 'alta'], ['mulher de classe média', 'media']]) assert.equal(classePedida(aplicarGlossario(pt).texto), c, pt);
});
test('roupa descrita não muda; época não recebe moderno; paisagem não recebe classe', () => {
  assert.doesNotMatch(aparenciaDaClasse('a man wearing a red shirt', null), /clothes/); assert.doesNotMatch(aparenciaDaClasse('a man', '1820'), /modern|casual/);
  assert.doesNotMatch(montarPedido('a blue car', 'Realista'), /class/);
});
test('classe média vai junto da pessoa; rico parece mais novo', () => {
  assert.match(montarPedido('a 70-year-old fisherman by his boat', 'Realista'), /^a middle-class 54-year-old fisherman/); assert.match(montarPedido('an Afro-Brazilian woman', 'Realista', 3), /^a middle-class Afro-Brazilian \d\d-year-old woman/);
  assert.match(montarPedido('a wealthy 45-year-old woman', 'Realista'), /^a wealthy 45-year-old/); assert.match(montarPedido('a wealthy 52-year-old man', 'Realista'), /^a wealthy 41-year-old/);
  for (const x of ['a poor man', 'an 8-year-old girl', 'a man in 1820', 'a red car']) assert.doesNotMatch(montarPedido(x, 'Realista'), /^a middle-class/, x);
});
test('roupa varia quando ninguém a descreve; roupa pedida fica; a classe média não muda o lugar', () => {
  const r = (x: string) => new Set(Array.from({length: 30}, (_, i) => /wearing (an? [^,.]+)/.exec(montarPedido(x, 'Realista', i))?.[1]));
  assert.ok(r('a 40-year-old woman on a bench in a town square').size >= 6); assert.ok(r('a 40-year-old man').size >= 6);
  for (let i = 0; i < 15; i++) { assert.doesNotMatch(montarPedido('a woman on a bench in a town square', 'Realista', i), /surroundings/); const m = montarPedido('a man wearing a black suit', 'Realista', i); assert.equal(m.match(/wearing/g)?.length, 1, m); }
});
