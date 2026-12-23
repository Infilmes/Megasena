import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {TokenizadorMarian, lerSpm, traduzirFrase, traduzir, frases, termosDoPedido, reforcar, pareceIngles, prepararPedido, FIM, VAZIA, DESCONHECIDA, type Tradutor, type SessaoOrt, type Ort} from './traducaoPt.ts';
import {MANIFESTO_TRADUTOR, CAMINHO_TRADUTOR, enderecosTradutor} from './traducaoModelo.ts';

// source.spm e vocab.json de brinquedo (mesmo formato dos arquivos reais)
const PECAS: [string, number][] = [['▁um', -2], ['▁homem', -3], ['▁ho', -6], ['mem', -6], ['▁no', -2], ['▁palco', -4], ['▁pal', -7], ['co', -5], ['▁a', -2], ['▁man', -3], ['▁on', -2], ['▁stage', -4], ['▁the', -1], ['.', -2], ['▁', -3], ['s', -4], ['h', -9], ['o', -9], ['m', -9], ['e', -9]];
function spmBrinquedo() {
  const bytes: number[] = [], vi = (n: number) => { while (n > 127) { bytes.push((n & 127) | 128); n = Math.floor(n / 128); } bytes.push(n); };
  const peca = (p: string, nota: number, tipo: number) => {
    const t = new TextEncoder().encode(p), f = new Uint8Array(new Float32Array([nota]).buffer), corpo: number[] = [];
    const v2 = (n: number) => { while (n > 127) { corpo.push((n & 127) | 128); n = Math.floor(n / 128); } corpo.push(n); };
    corpo.push(10); v2(t.length); corpo.push(...t); corpo.push(21, ...f); corpo.push(24); v2(tipo);
    bytes.push(10); vi(corpo.length); bytes.push(...corpo);
  };
  peca('<unk>', 0, 2); peca('<s>', 0, 3); peca('</s>', 0, 3);
  for (const [p, n] of PECAS) peca(p, n, 1);
  bytes.push(18, 5, 8, 1, 16, 10, 10); // outro campo (trainer_spec) que deve ser pulado inteiro (o 10 no fim pareceria uma peça)
  return new Uint8Array(bytes);
}
function vocabBrinquedo() {
  const v: Record<string, number> = {'</s>': 0, '<unk>': 1};
  PECAS.filter(([p]) => p !== 'o').forEach(([p], i) => { v[p] = i + 2; }); // 'o' fica fora do vocab.json -> <unk>
  v['<pad>'] = VAZIA;
  return JSON.stringify(v);
}
const novoTok = () => new TokenizadorMarian(spmBrinquedo(), vocabBrinquedo());
const idDe = (p: string) => (JSON.parse(vocabBrinquedo()) as Record<string, number>)[p];

test('tokenizador Unigram: escolhe a divisão de maior nota, marca início de palavra e termina com </s>', () => {
  const tok = novoTok(), id = idDe;
  assert.equal(lerSpm(spmBrinquedo()).length, PECAS.length + 3);
  const ids = tok.codificar(' um homem  no\tpalco ');
  assert.deepEqual(ids, [id('▁um'), id('▁homem'), id('▁no'), id('▁palco'), FIM]);
  assert.equal(tok.decodificar(ids), 'um homem no palco');
  assert.deepEqual(tok.codificar('palcos'), [id('▁palco'), id('s'), FIM]);
  // caractere sem peça vira <unk> (uma vez só por sequência)
  const u = tok.codificar('homem ☃☃');
  assert.ok(u.includes(DESCONHECIDA));
  assert.equal(u.filter(i => i === DESCONHECIDA).length, 1);
  // peça que existe no source.spm mas não no vocab.json vira <unk>, como no MarianTokenizer
  assert.deepEqual(tok.codificar('o'), [idDe('▁'), DESCONHECIDA, FIM]);
  assert.throws(() => new TokenizadorMarian(new Uint8Array([18, 0]), vocabBrinquedo()));
  assert.throws(() => new TokenizadorMarian(spmBrinquedo(), '{"a": 0}'));
});

test('busca em feixe com sessões falsas: segue o caminho mais provável e para no </s>', async () => {
  const tok = novoTok(), id = idDe;
  const alvo = [id('▁a'), id('▁man'), id('▁on'), id('▁stage'), FIM];
  const V = VAZIA + 1;
  class T { tipo: string; data: any; dims: number[]; constructor(tipo: string, data: any, dims: number[]) { this.tipo = tipo; this.data = data; this.dims = dims; } }
  const ort: Ort = {Tensor: T as any};
  const codificador: SessaoOrt = {inputNames: ['input_ids', 'attention_mask'], outputNames: ['last_hidden_state'], async run(f) { const s = (f.input_ids as any).dims[1]; return {last_hidden_state: {data: new Float32Array(s * 4), dims: [1, s, 4]}}; }};
  const decodificador: SessaoOrt = {inputNames: ['encoder_attention_mask', 'input_ids', 'encoder_hidden_states'], outputNames: ['logits'], async run(f) {
    const ids = f.input_ids as any, [B, Tn] = ids.dims, out = new Float32Array(B * Tn * V);
    for (let b = 0; b < B; b++) { const o = (b * Tn + Tn - 1) * V; out[o + VAZIA] = 99; out[o + (alvo[Tn - 1] ?? FIM)] = 5; out[o + id('▁the')] = 3; }
    return {logits: {data: out, dims: [B, Tn, V]}};
  }};
  const t: Tradutor = {ort, codificador, decodificador, tok};
  assert.equal(await traduzirFrase(t, 'um homem no palco'), 'a man on stage');
  assert.equal(await traduzir(t, 'um homem no palco. um homem no palco'), 'a man on stage. a man on stage');
});

test('frases curtas, termos do dicionário (o mais longo vence) e reforço do que faltou', () => {
  assert.deepEqual(frases('Um farol.  Ondas; luz\nnoite'), ['Um farol.', 'Ondas;', 'luz', 'noite']);
  const t = termosDoPedido('Uma raposa-vermelha sentada na neve na beira de uma floresta de pinheiros, luz suave da manhã');
  const en = t.map(x => x.en);
  assert.ok(en.includes('red fox') && en.includes('snow') && en.includes('pine forest'));
  assert.ok(!en.includes('fox') && !en.includes('forest'), 'termo curto dentro do longo não conta de novo');
  assert.deepEqual(termosDoPedido('Uma mão gigante segura os fios da marionete').map(x => x.en).sort(), ['giant hand', 'puppet', 'strings']);
  assert.equal(termosDoPedido('marionetes no mar').map(x => x.en).join(), 'puppet,sea', 'não confunde mar com marionete (e reconhece o plural marionetes)');
  const r = reforcar('Uma raposa-vermelha na neve', 'A gray fox in the snow');
  assert.deepEqual(r.faltando, ['red fox']);
  assert.equal(r.texto, 'A gray fox in the snow. red fox');
  assert.deepEqual(reforcar('Um farol num penhasco', 'A lighthouse on a cliff').faltando, []);
  assert.deepEqual(reforcar('Livros flutuando', 'Books floating in the air').faltando, []);
});

test('reconhece pedido já em inglês e não traduz; sem tradutor usa o dicionário', async () => {
  assert.equal(pareceIngles('A man standing on a theater stage like a puppet'), true);
  assert.equal(pareceIngles('Um homem em pé num palco de teatro, como uma marionete'), false);
  assert.equal(pareceIngles('Ação no palco'), false);
  const en = await prepararPedido('A lighthouse on a cliff at sunset', null);
  assert.equal(en.metodo, 'ingles'); assert.equal(en.pedidoIngles, 'A lighthouse on a cliff at sunset');
  const d = await prepararPedido('Um farol num penhasco ao pôr do sol', null);
  assert.equal(d.metodo, 'dicionario'); assert.match(d.pedidoIngles, /^lighthouse, cliff, sunset\. Um farol/);
  await assert.rejects(prepararPedido('   ', null));
});

test('manifesto do tradutor: 4 arquivos com SHA-256, revisão fixa, endereços com o caminho do repositório', () => {
  assert.equal(MANIFESTO_TRADUTOR.arquivos.length, 4);
  for (const a of MANIFESTO_TRADUTOR.arquivos) { assert.match(a.sha256, /^[0-9a-f]{64}$/); assert.ok(a.bytes > 5e5); assert.ok(CAMINHO_TRADUTOR[a.nome]); }
  assert.match(MANIFESTO_TRADUTOR.revisao, /^[0-9a-f]{40}$/);
  assert.deepEqual(enderecosTradutor('encoder_model_quantized.onnx')[0], 'https://huggingface.co/EuMauricio80/pdfanimado-opus-mt-romance-en-onnx/resolve/' + MANIFESTO_TRADUTOR.revisao + '/onnx/encoder_model_quantized.onnx');
  assert.throws(() => enderecosTradutor('outro.onnx'));
});

// Com o modelo real (no GitHub Actions: TRADUTOR_PASTA aponta para os arquivos baixados e conferidos).
const pasta = process.env.TRADUTOR_PASTA;
test('modelo real: fichas iguais ao MarianTokenizer de referência e tradução dos pedidos de teste', {skip: !pasta || !existsSync(join(pasta ?? '', 'source.spm'))}, async () => {
  const tok = new TokenizadorMarian(new Uint8Array(readFileSync(join(pasta!, 'source.spm'))), readFileSync(join(pasta!, 'vocab.json'), 'utf8'));
  const ref = join(pasta!, 'fichas-referencia.json');
  const diferentes: string[] = [];
  if (existsSync(ref)) for (const r of JSON.parse(readFileSync(ref, 'utf8')) as {texto: string; ids: number[]}[]) {
    const nosso = tok.codificar(r.texto);
    if (JSON.stringify(nosso) !== JSON.stringify(r.ids)) diferentes.push(r.texto + '\n  nosso: ' + nosso.join(' ') + '\n  ref:   ' + r.ids.join(' '));
  }
  if (diferentes.length) console.log('FICHAS DIFERENTES\n' + diferentes.join('\n'));
  const ort = await import('onnxruntime-node' as string);
  const abrir = (n: string) => ort.InferenceSession.create(join(pasta!, n));
  const t: Tradutor = {ort, codificador: await abrir('encoder_model_quantized.onnx'), decodificador: await abrir('decoder_model_quantized.onnx'), tok};
  const casos: [string, RegExp][] = [
    ['Um farol num penhasco ao pôr do sol, com ondas batendo nas pedras', /lighthouse/i],
    ['Uma raposa-vermelha sentada na neve na beira de uma floresta de pinheiros', /red fox(?![\s\S]*beret)/i],
    ['Uma cidade futurista à noite, com luzes de neon refletidas na rua molhada', /neon/i],
    ['Um homem em pé num palco de teatro, como uma marionete', /puppet|marionette/i],
  ];
  for (const [pt, re] of casos) { const en = await traduzir(t, pt); console.log(pt, '=>', en); assert.match(en, re); }
  assert.deepEqual(diferentes, [], 'fichas iguais ao MarianTokenizer');
});
