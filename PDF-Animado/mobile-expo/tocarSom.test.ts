import test from 'node:test';
import assert from 'node:assert/strict';
import { vigiaDoFim } from './tocarSom.ts';
test('termina quando o som fica parado no fim sem aviso do sistema', () => {
  const v = vigiaDoFim(3);
  assert.equal(v(false, 4, 4), false); assert.equal(v(false, 4, 4), false); assert.equal(v(false, 4, 4), false); assert.equal(v(false, 4, 4), false); // sobra do som anterior
  assert.equal(v(true, 1, 4), false);
  assert.equal(v(false, 4, 4), false); assert.equal(v(false, 4, 4), false); assert.equal(v(false, 4, 4), true);
});
test('pausa no meio não conta como fim', () => { const v = vigiaDoFim(2); v(true, 1, 4); for (let i = 0; i < 9; i++) assert.equal(v(false, 1.2, 4), false); });
