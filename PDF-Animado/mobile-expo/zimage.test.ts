import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, randomBytes} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {Sha256, codificarPng, lerPng, quadrado} from './zimageArquivos.ts';
import {ordenarEntradas, ordenarSaidas, niveis, ruido, recortar, montarPedido, fichas, gerar, TEXTO, type Motor, type Parte} from './zimagePipeline.ts';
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
  for (const x of ['two children playing', 'a grandmother cooking', 'a couple on the beach']) assert.match(montarPedido(x, 'Realista'), /hands.*face/);
});
