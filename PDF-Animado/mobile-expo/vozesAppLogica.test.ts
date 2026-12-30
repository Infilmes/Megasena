import test from 'node:test';
import assert from 'node:assert/strict';
import { listaVozes, nomeVoz, falanteDaVoz, vozGuardada, numeroPmi, vozValida } from './vozesAppLogica.ts';

test('com voz aprovada, a lista troca inteira e as antigas somem', () => {
  assert.deepEqual(listaVozes(['A', 'F']), [numeroPmi('A'), numeroPmi('F')]);
  assert.equal(vozValida(1, ['A']), false);
  assert.equal(nomeVoz(numeroPmi('F')), 'Homem, rádio e anúncio');
});
test('sem voz aprovada, nada muda para a pessoa', () => {
  assert.equal(listaVozes([]).length, 42);
  assert.throws(() => falanteDaVoz(numeroPmi('A'), []), /lista/);
  assert.equal(falanteDaVoz(1, []), 0);
});
test('escolha guardada de voz retirada volta para uma que existe', () => {
  assert.equal(vozGuardada(JSON.stringify({ voz: numeroPmi('F') }), ['A', 'F']), numeroPmi('F'));
  assert.equal(vozGuardada(JSON.stringify({ voz: numeroPmi('F') }), ['A']), numeroPmi('A'));
  assert.equal(vozGuardada('lixo', ['A']), numeroPmi('A'));
  assert.equal(vozGuardada(null, []), 1);
});
