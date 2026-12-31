import test from 'node:test';import assert from 'node:assert/strict';
import {TIPOS_DE_MAO, TIPOS_DE_UNHA, ORIGENS} from './tiposDeMaoERosto.ts';import {aplicarGlossario} from './traducaoPt.ts';import {montarPedido, forcaDosPoros} from './zimagePipeline.ts';import {classePedida} from './classeSocial.ts';import {grisalho} from './variedadeHumana.ts';
test('as 40 mãos e unhas e as 24 origens estão lá, sem repetir', () => {
  assert.deepEqual([...TIPOS_DE_MAO, ...TIPOS_DE_UNHA].map(x => x[0]).sort((a, b) => a - b), Array.from({length: 40}, (_, i) => i + 1));
  assert.deepEqual(ORIGENS.map(x => x[0]), Array.from({length: 24}, (_, i) => i + 9));
  const v = [...TIPOS_DE_MAO, ...TIPOS_DE_UNHA, ...ORIGENS].flatMap(x => x[1].split('|')); assert.deepEqual(v.filter((x, i) => v.indexOf(x) !== i), []);
});
test('cada nome em português chega certo ao motor', () => { for (const [n, pt, en] of [...TIPOS_DE_MAO, ...TIPOS_DE_UNHA, ...ORIGENS]) for (const v of pt.split('|')) assert.equal(aplicarGlossario(v).texto, en, n + ' ' + v); });
test('sem descrever a mão, só formatos comuns; origem nunca é inventada', () => {
  for (let i = 0; i < 80; i++) { const m = montarPedido('a woman holding a cup', 'Realista', i); assert.doesNotMatch(m, /knotty|translucent|spoon-shaped|stiletto|coffin|bony|calloused/); for (const [, , en] of ORIGENS) assert.ok(!m.includes(en), en); }
});
test('unha, dedo e mão saem como a pessoa disse, e nada do app contradiz', () => {
  for (const [pt, en] of [['mão com os dedos e as unhas quadradas', 'square fingers and square nails'], ['unhas curtas', 'short nails'], ['unhas curtas e quadradas', 'short square nails'], ['dedos grossos', 'thick fingers'], ['mãos ásperas', 'rough hands'], ['mãos delicadas', 'small delicate hands with thin fingers'], ['unhas compridas', 'long nails'], ['unhas ovais', 'oval nails'], ['mãos grandes', 'large hands']]) {
    assert.ok(aplicarGlossario(pt).texto.includes(en), pt + ' => ' + aplicarGlossario(pt).texto);
    const m = montarPedido('a woman showing her hands, ' + en, 'Realista', 5); assert.ok(m.includes(en)); assert.match(m, /exactly as described/); assert.doesNotMatch(m, /ordinary hands|bare nails|narrower female|five straight|adult hands/, pt);
  }
});
test('rico, pobre e classe média saem como a pessoa disse', () => {
  for (const [pt, c] of [['pessoa com aparência de rica', 'alta'], ['homem milionário', 'alta'], ['mulher milionária', 'alta'], ['bilionário', 'alta'], ['pessoa pobre', 'pobre'], ['pessoa com aparência de pobre', 'pobre'], ['homem com aparência humilde', 'baixa'], ['pessoa de classe média', 'media'], ['uma mulher bonita, magra, de classe social baixa', 'baixa'], ['homem de classe social alta', 'alta']]) assert.equal(classePedida(aplicarGlossario(pt).texto), c, pt);
});
test('o app não desmente o pedido: mão descrita e careca', () => {
  for (let i = 0; i < 30; i++) {
    const m = montarPedido('a 60-year-old woman holding a cup, knotty hands with marked finger joints', 'Realista', i);
    assert.match(m, /knotty hands/); assert.match(m, /five fingers each/); assert.doesNotMatch(m, /ordinary hands|straight five|straight well-formed|narrower female|older hands|five straight/);
    const c = montarPedido('a bald 45-year-old man in a park', 'Realista', i); assert.doesNotMatch(c.replace(/^[^.]*\./, ''), /\bhair\b/); assert.match(c, /well-fitting casual clothes/);
  }
});
test('cabelo branco varia de pessoa para pessoa e não aparece em quem descreveu o cabelo', () => {
  const v = (n: number) => new Set(Array.from({length: 60}, (_, i) => grisalho(n, i))); assert.deepEqual([...v(12)], ['']); assert.deepEqual([...v(39)], ['']); const p = (n: number) => [...new Set(Array.from({length: 60}, (_, i) => grisalho(n, i, true)))].sort(); assert.deepEqual(p(34), ['']); assert.deepEqual(p(36), ['', 'a few discreet gray strands in the hair']); assert.equal(v(47).size, 4); assert.ok(v(47).has('')); assert.equal(v(70).size, 5); assert.ok(v(70).has('hair still in its full original color'));
  for (let i = 0; i < 20; i++) assert.doesNotMatch(montarPedido('a 47-year-old woman with black hair', 'Realista', i), /gray|white hair|salt-and-pepper/);
});
test('cabelo e pele em português: sem fio branco, alguns fios, rosto acabado', () => {
  const m = aplicarGlossario('homem pobre de 88 anos, rosto bem acabado, cabelo preto, sem um fio de cabelo branco').texto;
  assert.match(m, /weathered face/); assert.match(m, /black hair/); assert.match(m, /full original color/); assert.doesNotMatch(m, /white|gray/);
  for (let i = 0; i < 20; i++) assert.doesNotMatch(montarPedido('a poor 88-year-old farmer man, weathered face with deep lines, black hair, with hair still in its full original color', 'Realista', i), /gray|white hair|salt-and-pepper|middle-class/);
  assert.match(aplicarGlossario('mulher com alguns fios de cabelo branco').texto, /few gray strands/);
});
test('maquiagem cobre os poros; sem maquiagem ou só com batom eles aparecem', () => {
  assert.match(montarPedido('a woman ' + aplicarGlossario('maquiada').texto, 'Realista', 2), /pores softened by the makeup/);
  for (const x of ['a woman, ' + aplicarGlossario('sem maquiagem').texto, 'a woman with red lipstick', 'a woman']) assert.match(montarPedido(x, 'Realista', 2), /clearly visible pores/, x);
});
test('adulto sem idade recebe idade de adulto; quem disse a idade ou "jovem" fica como disse', () => {
  for (let i = 0; i < 30; i++) { const n = +(/(\d\d)-year-old woman/.exec(montarPedido('a beautiful slim low-income woman', 'Realista', i)) ?? [])[1]; assert.ok(n >= 27 && n <= 45, '' + n); }
  assert.doesNotMatch(montarPedido('a young woman', 'Realista', 3), /\d\d-year-old/); assert.match(montarPedido('a 22-year-old woman', 'Realista', 3), /22-year-old/);
  assert.match(montarPedido('a low-income woman', 'Realista', 3), /working-class home.*candid unretouched/);
});
test('textura de poros: em toda pessoa de perto, mais fina na criança, nunca em paisagem, corpo inteiro ou maquiagem', () => {
  const f = (x: string) => forcaDosPoros(montarPedido(x, 'Realista', 3));
  for (const x of ['a 40-year-old woman', 'a 70-year-old fisherman', 'a 15-year-old boy']) assert.equal(f(x), 6, x);
  assert.equal(f('an 8-year-old girl'), 2.5); for (const x of ['a lighthouse on the coast', 'a woman wearing makeup', 'full body shot of a man from head to toe']) assert.equal(f(x), 0, x);
});
