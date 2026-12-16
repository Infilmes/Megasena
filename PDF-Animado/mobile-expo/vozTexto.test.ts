import test from 'node:test'; import assert from 'node:assert/strict';
import { numeroPorExtenso, normalizar, simbolos, frases, paraIds, wav16 } from './vozTexto.ts';

test('números por extenso em pt-BR', () => {
  assert.equal(numeroPorExtenso(0), 'zero');
  assert.equal(numeroPorExtenso(21), 'vinte e um');
  assert.equal(numeroPorExtenso(100), 'cem');
  assert.equal(numeroPorExtenso(1998), 'mil novecentos e noventa e oito');
  assert.equal(numeroPorExtenso(2000), 'dois mil');
  assert.equal(numeroPorExtenso(1100), 'mil e cem');
  assert.equal(numeroPorExtenso(1_000_000), 'um milhão');
});

test('mesma regra de símbolos do treino', () => {
  assert.equal(simbolos('Você'), 'vocˈe'.normalize('NFD'));
  assert.equal(simbolos('é ó ô á'), 'ˈɛ ˈɔ ˈo ˈa');
  assert.equal(simbolos('ação'), 'ação'.normalize('NFD'));
  assert.equal(normalizar('Em 2024, 30% “sumiram” – fim…'), 'em dois mil e vinte e quatro, trinta por cento sumiram , fim.');
});

test('frases curtas e ids iguais ao Piper', () => {
  assert.deepEqual(frases('Olá. Tudo bem? Sim!'), ['olá.', 'tudo bem?', 'sim!']);
  assert.ok(frases('a, '.repeat(200)).every(f => f.length <= 220));
  const mapa = { '_': [0], '^': [1], '$': [2], ' ': [3], 'a': [14], 'ˈ': [120], 'ɛ': [61], '.': [10] };
  assert.deepEqual(paraIds('é a.', mapa), [1, 0, 120, 0, 61, 0, 3, 0, 14, 0, 10, 0, 2]);
});

test('wav válido', () => {
  const w = wav16(new Float32Array([0, 1, -1]), 22050);
  assert.equal(w.length, 50);
  assert.equal(String.fromCharCode(...w.slice(0, 4)), 'RIFF');
});
