import test from 'node:test';
import assert from 'node:assert/strict';
import {escolherNivel, tamanhoPara} from './motorImagemNiveis.ts';
test('níveis pela memória e tamanhos por proporção', () => {
  assert.equal(escolherNivel({plataforma: 'ios', memoriaBytes: 6e9, gpu: 'metal'})!.passos, 4);
  assert.equal(escolherNivel({plataforma: 'android', memoriaBytes: 4e9, gpu: 'vulkan'})!.largura, 384);
  assert.equal(escolherNivel({plataforma: 'windows', memoriaBytes: 16e9, gpu: 'vulkan'})!.largura, 640);
  assert.equal(escolherNivel({plataforma: 'android', memoriaBytes: 1.9e9, gpu: 'nenhuma'})!.largura, 384);
  assert.equal(escolherNivel({plataforma: 'android', memoriaBytes: 8e9, gpu: 'nenhuma'})!.largura, 384);
  assert.equal(escolherNivel({plataforma: 'android', memoriaBytes: 1e9, gpu: 'nenhuma'}), null);
  const n = escolherNivel({plataforma: 'ios', memoriaBytes: 6e9, gpu: 'metal'})!;
  assert.deepEqual(tamanhoPara(n, '9:16'), {largura: 512, altura: 896});
  const t = tamanhoPara(n, '16:9'); assert.ok(t.largura > t.altura && t.largura % 64 === 0);
});
