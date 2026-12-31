import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, randomBytes} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {Sha256, codificarPng, lerPng, quadrado} from './zimageArquivos.ts';
import {ordenarEntradas, ordenarSaidas, niveis, ruido, recortar, montarPedido, planoPedido, idadePedida, idadeAparente, comIdadeAparente, peleCastigada, fichas, gerar, TEXTO, type Motor, type Parte} from './zimagePipeline.ts';
import {TokenizadorQwen, dividir} from './zimageTokenizer.ts';
import {MANIFESTO_ZIMAGE, espacoNecessario, planoDeBaixa, estadoDeFalhas} from './zimageModelo.ts';

test('SHA-256 por partes igual ao do Node, em pedaços de qualquer tamanho', () => {
  for (const n of [0, 1, 55, 56, 63, 64, 65, 1000, 200003]) {
    const b = randomBytes(n), s = new Sha256();
    let o = 0; while (o < n) { const k = Math.min(n - o, 1 + (o % 97) * 37); s.atualizar(b.subarray(o, o + k)); o += k; }
    assert.equal(s.hex(), createHash('sha256').update(b).digest('hex'));
  }
});

test('PNG gerado abre de volta com os mesmos pontos e recorte respeita a proporção', () => {
  const rgb = new Float32Array(320 * 320 * 3).map((_, i) => (i % 251) / 250);
  for (const [p, w, h] of [['1:1', 320, 320], ['9:16', 180, 320], ['16:9', 320, 180], ['4:5', 256, 320], ['3:4', 240, 320]] as const) {
    const r = recortar(rgb, 320, p);
    assert.equal(r.largura, w); assert.equal(r.altura, h);
    const png = codificarPng(r.largura, r.altura, r.rgb), volta = lerPng(png);
    assert.deepEqual([volta.largura, volta.altura], [w, h]);
    assert.deepEqual(volta.rgb, r.rgb);
  }
  const q = quadrado({largura: 4, altura: 2, rgb: Uint8Array.from({length: 24}, (_, i) => i)}, 2);
  assert.equal(q.length, 12);
});

test('entradas ligadas pela forma, não pela ordem do arquivo; saídas pelo número do nome', () => {
  const ent = [{nome: 'serving_default_args_1:0', forma: [1, 20, 3840]}, {nome: 'serving_default_args_0:0', forma: [1, 560, 3840]}];
  const a = new Float32Array(560 * 3840), b = new Float32Array(20 * 3840);
  const out = ordenarEntradas(ent, [{forma: [1, 560, 3840], dados: a}, {forma: [1, 20, 3840], dados: b}]);
  assert.equal(out[0], b); assert.equal(out[1], a);
  const mesma = [{nome: 'x_1', forma: [1, 4]}, {nome: 'x_0', forma: [1, 4]}], p = new Float32Array(4), q = new Float32Array(4);
  const o2 = ordenarEntradas(mesma, [{forma: [1, 4], dados: p}, {forma: [1, 4], dados: q}]);
  assert.equal(o2[0], q); assert.equal(o2[1], p);
  assert.throws(() => ordenarEntradas(ent, [{forma: [1, 9], dados: new Float32Array(9)}, {forma: [1, 20, 3840], dados: b}]));
  const s = ordenarSaidas([{nome: 'StatefulPartitionedCall:2', forma: [1]}, {nome: 'StatefulPartitionedCall:0', forma: [2]}], [Float32Array.of(2), Float32Array.of(0)]);
  assert.equal(s[0].d[0], 0);
});

test('cronograma de ruído igual ao run.py e ruído repetível', () => {
  const l = niveis(4);
  const ref = [1, 0.75, 0.5, 0.25, 0].map(x => 3 * x / (1 + 2 * x));
  l.forEach((v, i) => assert.ok(Math.abs(v - ref[i]) < 1e-12));
  const r1 = ruido(7, 25600), r2 = ruido(7, 25600), r3 = ruido(8, 25600);
  assert.deepEqual(r1, r2); assert.notDeepEqual(r1, r3);
  const media = r1.reduce((a, b) => a + b, 0) / r1.length, dp = Math.sqrt(r1.reduce((a, b) => a + (b - media) ** 2, 0) / r1.length);
  assert.ok(Math.abs(media) < 0.03 && Math.abs(dp - 1) < 0.03);
  assert.match(montarPedido('  um farol  ', 'Aquarela'), /^um farol\. watercolor/);
  assert.throws(() => montarPedido('  ', 'Realista'));
});

test('pipeline chama as partes na ordem do run.py, uma de cada vez, e cancela', async () => {
  const D = 8, abertas = new Set<string>(), ordem: string[] = [];
  const formas: Record<string, {e: number[][]; s: number[][]}> = {
    te0: {e: [[1, TEXTO, 2560]], s: [[1, TEXTO, 2560]]}, te1: {e: [[1, TEXTO, 2560]], s: [[1, TEXTO, 2560]]}, te2: {e: [[1, TEXTO, 2560]], s: [[1, TEXTO, 2560]]}, te3: {e: [[1, TEXTO, 2560]], s: [[1, TEXTO, 2560]]},
    words: {e: [[1, TEXTO], [1, TEXTO, 2560]], s: [[1, TEXTO, 2560]]}, text2: {e: [[1, TEXTO, 2560]], s: [[1, TEXTO, D]]},
    cond: {e: [[1], [1, 400, 64]], s: [[1, 400, D], [1, 128, D], [1, D]]}, x0: {e: [[1, 400, D], [1, 8, D]], s: [[1, 400, D]]},
    final: {e: [[1, 560, D], [1, D]], s: [[1, 400, 64]]}, dec: {e: [[1, 400, 64]], s: [[1, 320, 320, 3]]},
  };
  for (let k = 0; k < 6; k++) formas['s' + k] = {e: [[1, 560, D], [1, 20, D]], s: [[1, 560, D]]};
  const motor: Motor = {
    async carregar(nome) {
      assert.equal(abertas.size, 0, 'só uma parte carregada por vez');
      abertas.add(nome); ordem.push(nome);
      const f = formas[nome];
      const parte: Parte = {
        entradas: f.e.map((forma, i) => ({nome: 'args_' + i, forma})),
        saidas: f.s.map((forma, i) => ({nome: 'out:' + i, forma})),
        async rodar(v) { v.forEach((x, i) => assert.equal(x.length, f.e[i].reduce((a, b) => a * b, 1))); return f.s.map(s => new Float32Array(s.reduce((a, b) => a * b, 1)).fill(0.5)); },
        liberar() { abertas.delete(nome); },
      };
      return parte;
    },
    async lerPalavras(ids) { return {linhas: new Int8Array(ids.length * 2560), escalas: new Float32Array(ids.length)}; },
  };
  const tok = {codificar: (t: string) => Array.from(t).map(c => c.charCodeAt(0))} as unknown as TokenizadorQwen;
  const r = await gerar(motor, tok, {texto: 'farol', passos: 2, semente: 1});
  assert.equal(r.rgb.length, 320 * 320 * 3);
  assert.deepEqual(ordem.slice(0, 6), ['te0', 'te1', 'te2', 'te3', 'words', 'text2']);
  assert.deepEqual(ordem.slice(6, 15), ['cond', 'x0', 's0', 's1', 's2', 's3', 's4', 's5', 'final']);
  assert.equal(ordem.at(-1), 'dec'); assert.equal(ordem.length, 6 + 2 * 9 + 1);
  let n = 0;
  await assert.rejects(gerar(motor, tok, {texto: 'farol', passos: 4}, () => { n++; }, () => n > 8), /cancelada/);
  assert.equal(abertas.size, 0, 'parte liberada mesmo ao cancelar');
  const f = fichas(tok, 'x'.repeat(500));
  assert.equal(f.ids.length, TEXTO); assert.ok(f.cortadas > 0);
});

test('manifesto do modelo: 24 arquivos com SHA-256, plano de baixa e memória de falhas', () => {
  assert.ok(MANIFESTO_ZIMAGE.arquivos.length >= 20);
  for (const a of MANIFESTO_ZIMAGE.arquivos) { assert.match(a.sha256, /^[0-9a-f]{64}$/); assert.ok(a.bytes > 0); }
  const total = MANIFESTO_ZIMAGE.arquivos.reduce((s, a) => s + a.bytes, 0);
  assert.ok(espacoNecessario(MANIFESTO_ZIMAGE, new Set()) > total);
  const tudo = new Set(MANIFESTO_ZIMAGE.arquivos.map(a => a.nome));
  assert.equal(planoDeBaixa(MANIFESTO_ZIMAGE, tudo).length, 0);
  assert.equal(planoDeBaixa(MANIFESTO_ZIMAGE, new Set()).length, MANIFESTO_ZIMAGE.arquivos.length);
  assert.equal(estadoDeFalhas(null).bloqueado, false);
  assert.equal(estadoDeFalhas({falhas: 2}).bloqueado, true);
});

// Equivalência do tokenizador com o "tokenizers" do run.py (roda onde os arquivos do modelo existem).
const pasta = process.env.ZIMAGE_PASTA;
test('tokenizador igual ao de referência (precisa de ZIMAGE_PASTA)', {skip: !pasta || !existsSync(join(pasta ?? '', 'vocab.json'))}, () => {
  const tok = new TokenizadorQwen(readFileSync(join(pasta!, 'vocab.json'), 'utf8'), readFileSync(join(pasta!, 'merges.txt'), 'utf8'));
  const ref = JSON.parse(readFileSync(join(pasta!, 'tokens-referencia.json'), 'utf8')) as {texto: string; ids: number[]}[];
  for (const r of ref) assert.deepEqual(tok.codificar(r.texto), r.ids, r.texto);
  assert.ok(dividir('Olá,  mundo!\n\nÉ 2026.').join('') === 'Olá,  mundo!\n\nÉ 2026.');
});

test('imagem do Ilustrar vira linha do tempo válida para o PDF Animado e é entregue ao Animar uma vez', async () => {
  const {validate} = await import('./timelineModel.ts');
  const {linhaDoTempoComImagem, entregarImagem, retirarImagem} = await import('./ilustrarEntrega.ts');
  const t = validate(linhaDoTempoComImagem('file:///doc/ilustrar-resultados/a.png', 'Ilustração', '3:4'));
  assert.equal(t.layers[0].image, 'file:///doc/ilustrar-resultados/a.png'); assert.equal(t.settings?.aspect, '9:16');
  assert.throws(() => linhaDoTempoComImagem('https://x/a.png'));
  entregarImagem('file:///a.png', 'a.png', 1000);
  assert.equal(retirarImagem(2000)?.uri, 'file:///a.png'); assert.equal(retirarImagem(2000), null);
  entregarImagem('file:///a.png', 'a.png', 0); assert.equal(retirarImagem(11 * 60 * 1000), null);
});

test('enquadramento: rosto inteiro para pessoas e corpo inteiro quando há calçado', () => {
  const a = montarPedido('a woman sitting on a sofa wearing high-heel pumps', 'Realista');
  assert.match(a, /face fully inside the frame/); assert.match(a, /feet and the shoes/);
  // Farol saiu com mãos gigantes (run 52954915307): sem gente no pedido, nada de pele, mãos ou tecido.
  for (const x of ['a lighthouse at dusk', 'a blue lighthouse on the coast at dusk', 'a mango tree in the backyard', 'a red car on the road']) assert.doesNotMatch(montarPedido(x, 'Realista'), /face|shoes|hand|skin|anatomy|fabric/);
  for (const x of ['two children playing', 'a grandmother cooking', 'a couple on the beach']) assert.match(montarPedido(x, 'Realista'), /natural fabric.*face/);
});

test('plano aberto é obedecido: nada de poro, rosto ou lente de retrato', () => {
  const a = montarPedido('wide shot of a woman walking on the beach', 'Realista');
  assert.match(a, /whole scene/); assert.match(a, /head to toe/); assert.doesNotMatch(a, /pores|face|50 mm|blur/);
  assert.equal(planoPedido('close-up of an old man'), 'fechado'); assert.equal(planoPedido('a woman on a sofa'), null);
  assert.doesNotMatch(montarPedido('close-up of a woman in high-heel pumps', 'Realista'), /full body|fingers/);
});
test('a pele acompanha a idade pedida', () => {
  assert.equal(idadePedida('a 40-year-old woman'), 40); assert.equal(idadePedida('a man in his sixties'), 65); assert.equal(idadePedida('a 1970 car'), null);
  assert.match(montarPedido('a 40-year-old man', 'Realista'), /32-year-old man.*visible pores/); assert.match(montarPedido('a 40-year-old woman', 'Realista'), /40-year-old woman.*adult woman/);
  assert.match(montarPedido('a 70 years old man', 'Realista'), /natural wrinkles/);
  // Do bebê ao idoso, todos têm poros (ela, 31/12/2026).
  for (const x of ['a 1-year-old boy', 'an 8-year-old boy', 'a 15-year-old boy', 'a 22-year-old man', 'a woman', 'a 47-year-old woman', 'a 70-year-old man', 'a 70-year-old fisherman', 'a 40-year-old farmer man']) { const m = montarPedido(x, 'Realista'); assert.match(m, /pores/, x); if (/ (1|8|15)-/.test(x)) assert.doesNotMatch(m, /wrinkles|fine lines|oily/, x); }
});

test('lente, foco e luz pedidos mandam no estilo; de costas não se pede rosto', () => {
  assert.doesNotMatch(montarPedido('a woman, shallow depth of field, golden hour light', 'Realista'), /everything in focus|natural daylight/);
  assert.doesNotMatch(montarPedido('a man, rear view, seen from behind', 'Realista'), /face fully|expression/);
  assert.doesNotMatch(montarPedido('extreme close-up of a woman eyes', 'Realista'), /whole head|fingers/);
  assert.equal(planoPedido('medium close-up from the chest up'), 'medio');
});

test('cabelo escuro ou roupa clara não mudam a luz da cena', () => {
  for (const x of ['a dark-haired woman', 'a man in a light blue shirt']) assert.match(montarPedido(x, 'Realista'), /natural daylight/);
});

test('dentro de casa ou à noite a luz é a do lugar, não a do dia', () => {
  for (const x of ['a man in a bar at night', 'a woman in a living room']) { const m = montarPedido(x, 'Realista'); assert.match(m, /available light/); assert.doesNotMatch(m, /natural daylight/); }
  assert.match(montarPedido('a woman on a beach', 'Realista'), /natural daylight/); assert.doesNotMatch(montarPedido('a woman in a kitchen, window light', 'Realista'), /available light/);
});

test('idade: adulto aparenta menos; criança, jovem e idoso ficam como pedidos', () => {
  assert.deepEqual([5, 18, 25, 30, 38, 40, 49, 59, 70].map(n => idadeAparente(n)), [5, 18, 25, 29, 31, 32, 39, 46, 54]); assert.deepEqual([25, 30, 40, 50, 72].map(n => idadeAparente(n, 'mulher')), [25, 30, 40, 46, 66]);
  for (let n = 30; n < 90; n++) assert.ok(idadeAparente(n) >= idadeAparente(n - 1) || n === 30, '' + n);
  assert.equal(comIdadeAparente('a man in his forties'), 'a man in his mid thirties'); assert.equal(comIdadeAparente('a 40 year old man selling 40 cars'), 'a 32 year old man selling 40 cars'); assert.equal(comIdadeAparente('a woman in her thirties'), 'a woman in her early thirties'); assert.doesNotMatch(montarPedido('an 8-year-old girl with her mother', 'Realista'), /adult woman|mature woman/);
});

test('sol e vida dura: aparenta mais idade, só quando o pedido diz; praia ou origem não contam', () => {
  for (const x of ['a 40-year-old farmer man', 'a 35-year-old woman marked by a hard life']) { const m = montarPedido(x, 'Realista'); assert.match(m, /looks a little older.*sun-marked/); assert.match(m, /^a (middle-class )?(40|35)-year-old/); assert.doesNotMatch(m, /healthy unretouched/); }
  for (const x of ['a 40-year-old man on a beach', 'a Brazilian woman from the Northeast', 'an African man']) assert.equal(peleCastigada(x), false);
  assert.doesNotMatch(montarPedido('a farmer with his 8-year-old son', 'Realista'), /looks older/);
});

test('idoso não vira mendigo nem ganha mão deformada; roupa descrita manda', () => {
  const m = montarPedido('a 70-year-old Brazilian fisherman smiling, standing by his boat', 'Realista', 4);
  assert.match(m, /^a middle-class 54-year-old/); assert.match(m, /middle-class.*well-fitting/); assert.doesNotMatch(m, /looks (a little )?older|prominent|deep (expression|wrinkles)|age spots|joints/);
  assert.doesNotMatch(montarPedido('a poor man in torn clothes', 'Realista'), /middle-class/); assert.doesNotMatch(montarPedido('a lighthouse', 'Realista'), /clothes/);
});

test('mãos só são descritas quando fazem parte da cena', () => {
  for (const x of ['a 38-year-old man taking a selfie on a balcony at night', 'a 40-year-old woman smiling on a sofa']) assert.doesNotMatch(montarPedido(x, 'Realista', 7), /hand|finger|nail/);
  for (const x of ['a man waving on a street', 'a woman holding a cup']) assert.match(montarPedido(x, 'Realista', 7), /five straight fingers/);
});

test('profissão sozinha já é gente; coisa não é', () => { for (const x of ['a fisherman', 'an old baker', 'a lawyer in an office', 'a policewoman']) assert.match(montarPedido(x, 'Realista'), /face fully/, x); for (const x of ['a snowman in a garden', 'a cookie on a plate', 'a hand-painted vase', 'an engine']) assert.doesNotMatch(montarPedido(x, 'Realista'), /face fully/, x); });
