import test from 'node:test';
import assert from 'node:assert/strict';
import {escolherNivel, tamanhoPara, etapasPara} from './motorImagemNiveis.ts';
test('a imagem final nunca sai pequena (384 px borrou dentes e olhos)', () => {
  for (const a of [{plataforma: 'ios', memoriaBytes: 6e9, gpu: 'metal'}, {plataforma: 'ios', memoriaBytes: 4e9, gpu: 'metal'}, {plataforma: 'android', memoriaBytes: 1.9e9, gpu: 'nenhuma'}, {plataforma: 'android', memoriaBytes: 8e9, gpu: 'nenhuma'}] as const) {
    const n = escolherNivel(a)!;
    for (const p of ['9:16', '3:4', '1:1', '4:3', '16:9']) { const {final: f} = etapasPara(n, p); assert.ok(f.largura * f.altura > 9e5, p + ' ' + f.largura + 'x' + f.altura); assert.ok(f.largura % 64 === 0 && f.altura % 64 === 0); }
  }
  assert.equal(escolherNivel({plataforma: 'android', memoriaBytes: 1e9, gpu: 'nenhuma'}), null);
});
test('com rascunho, a final é o dobro exato', () => {
  const n = escolherNivel({plataforma: 'android', memoriaBytes: 4e9, gpu: 'nenhuma'})!, e = etapasPara(n, '16:9');
  assert.deepEqual(e.final, {largura: e.rascunho!.largura * 2, altura: e.rascunho!.altura * 2}); assert.ok(e.final.largura > e.final.altura);
  const d = escolherNivel({plataforma: 'ios', memoriaBytes: 6e9, gpu: 'metal'})!; assert.equal(etapasPara(d, '9:16').rascunho, null); assert.equal(d.passos, 4); assert.ok(tamanhoPara(d, '9:16').largura >= 768);
});
