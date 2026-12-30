import test from 'node:test';
import assert from 'node:assert/strict';
import { vigiaDoSom, type Ordem } from './tocarSom.ts';
/** Avança de 150 em 150 ms com o estado dado e devolve as ordens que não são espera. */
function correr(v: ReturnType<typeof vigiaDoSom>, r: { t: number }, ms: number, f: (t: number) => [boolean, number, number]): Ordem[] {
  const o: Ordem[] = [], ini = r.t; for (; r.t < ini + ms; r.t += 150) { const x = v(r.t, ...f((r.t - ini) / 1000)); if (x !== 'espera') { o.push(x); if (x === 'fim' || x === 'erro') break; } } return o;
}
test('som normal termina mesmo sem aviso do sistema, e não é cortado antes', () => {
  const v = vigiaDoSom(), r = { t: 0 };
  assert.deepEqual(correr(v, r, 3900, t => [true, t, 4]), []); assert.deepEqual(correr(v, r, 3000, () => [false, 4, 4]), ['fim']);
});
test('termina também se o sistema diz que ainda está tocando no fim', () => {
  const v = vigiaDoSom(), r = { t: 0 }; correr(v, r, 3900, t => [true, t, 4]); assert.deepEqual(correr(v, r, 4000, () => [true, 3.95, 4]), ['fim']);
});
test('segunda frase que não começa: tenta de novo e segue quando começar', () => {
  const v = vigiaDoSom(3.4), r = { t: 0 };
  assert.deepEqual(correr(v, r, 6000, () => [false, 3.4, 3.4]), ['tocar', 'trocar']);   // sobra da frase anterior não vale como fim
  assert.deepEqual(correr(v, r, 1900, t => [true, t, 2]), []); assert.deepEqual(correr(v, r, 3000, () => [false, 2, 2]), ['fim']);
});
test('parada no meio (ligação, alarme) continua de onde estava', () => {
  const v = vigiaDoSom(), r = { t: 0 }; correr(v, r, 1500, t => [true, t, 9]); assert.deepEqual(correr(v, r, 5500, () => [false, 1.4, 9]), ['tocar', 'tocar']);
});
test('nunca espera para sempre', () => {
  const v = vigiaDoSom(), r = { t: 0 }, o = correr(v, r, 60000, () => [true, 0, 0]); assert.equal(o.at(-1), 'erro'); assert.ok(r.t < 20000);
});
