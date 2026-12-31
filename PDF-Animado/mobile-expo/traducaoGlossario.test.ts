import test from 'node:test';
import assert from 'node:assert/strict';
import {aplicarGlossario, reforcar} from './traducaoPt.ts';

test('glossário entende grafias do dia a dia (escarpão, escarpim, scarpin, louro/loiro, microporos, dentes hollywoodianos, grande angular)', () => {
  const casos: [string, string][] = [
    ['escarpão', 'high-heel pumps'], ['escarpim', 'high-heel pumps'], ['scarpin', 'high-heel pumps'], ['Escarpins pretos', 'high-heel pumps'],
    ['microporos na pele', 'realistic skin texture with visible pores'], ['pele com poros', 'realistic skin texture with visible pores'],
    ['pele com microporos visíveis', 'realistic skin texture with visible pores'], ['dentes hollywoodianos', 'bright white Hollywood smile'],
    ['sorrindo com dentes brancos estilo Hollywood', 'bright white Hollywood smile'], ['cabelo louro', 'blonde hair'], ['cabelos loiros', 'blonde hair'],
    ['câmera grande angular', 'wide-angle lens'], ['grande-angular', 'wide-angle lens'], ['fotografia realista de fotógrafo profissional', 'realistic photograph taken by a professional photographer'],
    ['com as duas mãos apoiadas no sofá', 'both hands resting on the sofa'],
  ];
  for (const [pt, en] of casos) { const g = aplicarGlossario(pt); assert.ok(g.texto.includes(en), pt + ' -> ' + g.texto); }
  assert.equal(aplicarGlossario('câmera grande angular').inteiro, true);
  assert.equal(aplicarGlossario('sentada num sofá azul').inteiro, false);
  assert.match(aplicarGlossario('vestindo calça e escarpão').texto, /trousers e high-heel pumps/);
});

test('reforço não acrescenta "two" quando a tradução já diz "both"', () => {
  assert.equal(reforcar('com as duas mãos', 'with both hands').texto, 'with both hands');
});

test('termo do glossário que o tradutor perde volta no fim', async () => {
  const {traduzirComGlossario} = await import('./traducaoPt.ts');
  const tr = {ort: {Tensor: class {}}, codificador: {}, decodificador: {}, tok: {}} as any;
  // trecho inteiro do glossário não chama o tradutor
  assert.equal(await traduzirComGlossario(tr, 'câmera grande angular, cabelo loiro'), 'wide-angle lens, blonde hair');
});

test('glossário não inventa cor: só aparecem cores que estão no pedido', () => {
  const cores = /\b(white|black|blue|red|green|yellow|beige|brown|gray|grey|pink|navy)\b/gi;
  for (const t of ['vestindo camiseta branca e calça da Loro Piana e scarpin', 'sentada num sofá azul, escarpão, grande angular']) {
    const en = t.split(/\s*,\s*/).map(x => aplicarGlossario(x).texto).join(', ');
    const achadas = new Set((en.match(cores) ?? []).map(c => c.toLowerCase()));
    if (/branc/.test(t) === false) assert.ok(!achadas.has('white'), en);
    assert.ok(!achadas.has('beige') && !achadas.has('black'), en);
  }
});

test('glossário entende enquadramento em português', () => {
  for (const [pt, en] of [['plano aberto', 'wide shot'], ['em plano geral', 'wide shot'], ['plano fechado', 'close-up'], ['plano médio', 'medium shot from the waist up'], ['de corpo inteiro', 'full body shot from head to toe']]) assert.equal(aplicarGlossario(pt).texto, en);
});

test('glossário entende pele de sol e vida sofrida', () => {
  assert.match(aplicarGlossario('homem de 40 anos com pele castigada pelo sol').texto, /sun-weathered skin/); assert.match(aplicarGlossario('mulher de vida sofrida').texto, /marked by a hard life/);
});

test('"rico em detalhes" não vira pessoa rica', () => { assert.doesNotMatch(aplicarGlossario('um palácio rico em detalhes').texto, /wealthy/); assert.match(aplicarGlossario('uma mulher rica').texto, /wealthy woman/); });
