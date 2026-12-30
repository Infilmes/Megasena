import test from 'node:test';
import assert from 'node:assert/strict';
import {decidirGesto} from './gestoBarra.ts';
test('rolar a tela por cima da barrinha não muda o valor, mesmo se o dedo desviar depois', () => {
  let g = decidirGesto('espera', 1, 2); assert.equal(g, 'espera');
  g = decidirGesto(g, 2, 9); assert.equal(g, 'rola'); assert.equal(decidirGesto(g, 60, 12), 'rola');
});
test('arrastar para o lado muda, mesmo se o dedo descer depois; tremida pequena é toque', () => {
  assert.equal(decidirGesto(decidirGesto('espera', -8, 3), -10, 40), 'arrasta'); assert.equal(decidirGesto('espera', 3, -4), 'espera');
});
