import test from 'node:test';
import assert from 'node:assert/strict';
import { baixarEmPedacos } from './baixarPedacos.ts';
const nada = { esperar: async () => {}, cancelado: () => false };
test('junta todos os pedaços na ordem, mesmo com quedas no caminho', async () => {
  const lidos: number[][] = []; let n = 0;
  await baixarEmPedacos(25, 0, { ...nada, baixar: async (a, b) => { if (++n % 2) throw Error('timeout'); lidos.push([a, b]); } }, 10);
  assert.deepEqual(lidos, [[0, 10], [10, 20], [20, 25]]);
});
test('continua de onde parou', async () => { const l: number[] = []; await baixarEmPedacos(25, 20, { ...nada, baixar: async a => { l.push(a); } }, 10); assert.deepEqual(l, [20]); });
test('sem internet desiste com aviso em português, sem insistir para sempre', async () => {
  let n = 0; await assert.rejects(baixarEmPedacos(25, 0, { ...nada, baixar: async () => { n++; throw Error('timed out'); } }, 10), /toque de novo para continuar/); assert.equal(n, 6);
});
test('cancelar para na hora', async () => { let c = false; await assert.rejects(baixarEmPedacos(25, 0, { ...nada, cancelado: () => c, baixar: async () => { c = true; } }, 10), /cancelado/); });
