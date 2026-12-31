import test from 'node:test';import assert from 'node:assert/strict';
import {COMANDOS_IMAGEM, COMANDOS_MOVIMENTO, semMovimento, movimentoDaCamada} from './comandosCamera.ts';
import {aplicarGlossario} from './traducaoPt.ts';
import {iaMotion} from './animarIAMotion.ts';
test('os 120 comandos estão lá, sem repetir número nem expressão', () => {
  assert.deepEqual([...COMANDOS_IMAGEM, ...COMANDOS_MOVIMENTO].map(x => x[0]), Array.from({length: 120}, (_, i) => i + 1));
  const v = [...COMANDOS_IMAGEM, ...COMANDOS_MOVIMENTO].flatMap(x => x[1].split('|')); assert.deepEqual(v.filter((x, i) => v.indexOf(x) !== i), []);
});
test('cada jeito de escrever dos comandos 1 a 100 chega certo ao motor', () => {
  for (const [n, pt, en] of COMANDOS_IMAGEM) for (const v of pt.split('|')) assert.equal(aplicarGlossario(v).texto, en, n + ' ' + v);
});
test('comandos combinam e "no primeiro plano" não vira close', () => {
  const t = aplicarGlossario('uma aldeia chinesa em vista aérea oblíqua com lente grande-angular e hora dourada').texto;
  assert.match(t, /oblique aerial view.*wide-angle lens.*golden hour light/);
  assert.match(aplicarGlossario('uma flor no primeiro plano').texto, /in the foreground/);
});
test('imagem parada ignora movimento de câmera', () => {
  assert.equal(semMovimento('uma praia, plano aberto, zoom de aproximação').texto, 'uma praia, plano aberto');
  assert.equal(semMovimento('um gato no sofá com câmera na mão').texto, 'um gato no sofá');
  assert.equal(semMovimento('um gato no sofá').texto, 'um gato no sofá');
});
import {blank, pose, type Timeline} from './timelineModel.ts';
const base = (): Timeline => ({...blank(), layers: [{id: 'a', name: 'Foto', text: 'Oi', visible: true, start: 0, end: 10000, tracks: {}}]});
test('Animar: a câmera vai para um lado e a imagem para o outro; órbita é recusada com clareza', () => {
  for (const [n, pt, camada] of COMANDOS_MOVIMENTO) { const v = pt.split('|')[0]; if (camada) { const r = iaMotion(base(), 'a', v, 0); assert.ok(r.fim > 0 && !r.naoEntendido.length, n + ' ' + v + ' ' + r.naoEntendido); } else assert.throws(() => iaMotion(base(), 'a', v, 0), /cena filmada/, n + ' ' + v); }
  const fim = (v: string) => { const r = iaMotion(base(), 'a', v, 0); return pose(r.timeline.layers[0], r.fim); }, ini = pose(base().layers[0], 0);
  assert.ok(fim('panorâmica à esquerda').x > ini.x); assert.ok(fim('panorâmica à direita').x < ini.x);
  assert.ok(fim('tilt up').y > ini.y); assert.ok(fim('inclinação para baixo').y < ini.y);
  assert.ok(fim('zoom de aproximação').scale > ini.scale); assert.ok(fim('zoom de afastamento').scale < ini.scale);
});
import {resolverContradicoes} from './comandosCamera.ts';
test('comandos que se contradizem: fica o primeiro; os que combinam passam intactos', () => {
  const r = resolverContradicoes('uma mulher na praia, plano aberto, close no rosto, luz suave');
  assert.equal(r.texto, 'uma mulher na praia, plano aberto, luz suave'); assert.deepEqual(r.pares, [{fica: 'plano aberto', sai: 'close no rosto'}]);
  for (const x of ['aldeia chinesa, vista aérea oblíqua, lente grande-angular, grande profundidade de campo, hora dourada, composição em camadas', 'mulher de costas, plano inteiro, luz lateral, lente de 35 mm', 'um gato no sofá']) assert.deepEqual(resolverContradicoes(x), {texto: x, pares: []});
  assert.equal(resolverContradicoes('retrato com luz dura e luz suave').pares.length, 1);
});
