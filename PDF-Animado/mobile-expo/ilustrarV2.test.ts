// Testes do Ilustrar v2 (sem modelo): tela de 576 para o codificador, recorte do latente, ampliação em blocos,
// recorte na proporção, plural no dicionário e texto dos resultados.
import test from 'node:test';
import assert from 'node:assert/strict';
import {telaParaCodificar, recortarLatente, codificarImagem, PIXELS, LADO_ENC, BLOCOS_ENC, CANAIS_LATENTES, LADO, COMPLEMENTO_ESTILO, ESTILOS_EXTRAS, type Motor} from './zimagePipeline.ts';
import {ampliar, BLOCO, ESCALA} from './realce.ts';
import {recortarBytes, infoResultados, paraReferencia, FORCA} from './ilustrarReferencia.ts';
import {plurais, termosDoPedido} from './traducaoPt.ts';

test('tela de 576 com bordas espelhadas igual ao numpy.pad reflect, imagem no meio (deslocamento 128)', () => {
  const rgb = new Float32Array(PIXELS * PIXELS * 3);
  for (let i = 0; i < rgb.length; i++) rgb[i] = (i % 997) / 997;
  const t = telaParaCodificar(rgb);
  assert.equal(t.length, LADO_ENC * LADO_ENC * 3);
  const px = (a: Float32Array, lado: number, x: number, y: number, c: number) => a[(y * lado + x) * 3 + c];
  for (const [x, y] of [[0, 0], [319, 319], [100, 7]]) for (let c = 0; c < 3; c++) assert.equal(px(t, LADO_ENC, x + 128, y + 128, c), px(rgb, PIXELS, x, y, c));
  // reflect: posição -1 -> 1, -128 -> 128; 320 -> 318
  assert.equal(px(t, LADO_ENC, 127, 128, 0), px(rgb, PIXELS, 1, 0, 0));
  assert.equal(px(t, LADO_ENC, 0, 128, 0), px(rgb, PIXELS, 128, 0, 0));
  assert.equal(px(t, LADO_ENC, 128 + 320, 128, 0), px(rgb, PIXELS, 318, 0, 0));
});

test('recorte do latente: 20x20 blocos a partir do bloco (8,8) dos 36x36', () => {
  const lat = new Float32Array(BLOCOS_ENC * BLOCOS_ENC * CANAIS_LATENTES);
  for (let y = 0; y < BLOCOS_ENC; y++) for (let x = 0; x < BLOCOS_ENC; x++) lat[(y * BLOCOS_ENC + x) * CANAIS_LATENTES] = y * 1000 + x;
  const r = recortarLatente(lat);
  assert.equal(r.length, LADO * LADO * CANAIS_LATENTES);
  assert.equal(r[0], 8 * 1000 + 8);
  assert.equal(r[(19 * LADO + 19) * CANAIS_LATENTES], 27 * 1000 + 27);
});

test('codificarImagem chama a parte "enc" com [1,576,576,3] e devolve 400 x 64', async () => {
  const chamadas: string[] = [];
  const motor: Motor = {
    async carregar(nome) {
      chamadas.push(nome);
      return {entradas: [{nome: 'serving_default_args_0', forma: [1, 576, 576, 3]}], saidas: [{nome: 'out_0', forma: [1, 1296, 64]}],
        async rodar(v) { assert.equal(v[0].length, 576 * 576 * 3); return [new Float32Array(1296 * 64).fill(0.5)]; }, liberar() {}};
    },
    async lerPalavras() { throw Error('não usado'); },
  };
  const lat = await codificarImagem(motor, new Float32Array(PIXELS * PIXELS * 3));
  assert.deepEqual(chamadas, ['enc']);
  assert.equal(lat.length, 400 * 64);
});

test('ampliar em blocos: com um ampliador "vizinho mais próximo" o resultado é a imagem 4x sem emendas', async () => {
  const L = 150, A = 90, rgb = new Float32Array(L * A * 3);
  for (let i = 0; i < rgb.length; i++) rgb[i] = ((i * 37) % 255) / 255;
  let blocos = 0;
  const viz = {async rodar(b: Float32Array) {
    blocos++; assert.equal(b.length, BLOCO * BLOCO * 3); const S = BLOCO * ESCALA, o = new Float32Array(S * S * 3);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 3; c++) o[(y * S + x) * 3 + c] = b[((y >> 2) * BLOCO + (x >> 2)) * 3 + c];
    return o;
  }};
  const r = await ampliar(rgb, L, A, viz);
  assert.equal(r.largura, L * 4); assert.equal(r.altura, A * 4);
  assert.equal(blocos, Math.ceil(L / 96) * Math.ceil(A / 96));
  for (const [x, y] of [[0, 0], [599, 359], [383, 95], [384, 96], [123, 301]]) for (let c = 0; c < 3; c++)
    assert.equal(r.rgb[(y * r.largura + x) * 3 + c], Math.round(rgb[((y >> 2) * L + (x >> 2)) * 3 + c] * 255), 'ponto ' + x + ',' + y);
});

test('recorte em bytes na proporção (1280 quadrado -> 9:16 = 720 x 1280)', () => {
  const lado = 40, rgb = new Uint8Array(lado * lado * 3).map((_, i) => i % 251);
  const r = recortarBytes(rgb, lado, '9:16');
  assert.deepEqual([r.largura, r.altura], [23, 40]);
  assert.equal(r.rgb[0], rgb[(0 * lado + 8) * 3]);
  assert.deepEqual([recortarBytes(new Uint8Array(1280 * 1280 * 3), 1280, '9:16').largura], [720]);
  assert.throws(() => recortarBytes(rgb, lado, 'x'), /Proporção/);
});

test('referência: foto retangular vira 320x320 RGB 0..1 (recorte central) e transparência vira branco', () => {
  const w = 640, h = 400, data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { data[i * 4] = 255; data[i * 4 + 3] = 0; }
  const r = paraReferencia({width: w, height: h, data});
  assert.equal(r.length, PIXELS * PIXELS * 3);
  assert.ok(Math.abs(r[0] - 1) < 1e-6 && Math.abs(r[1] - 1) < 1e-6);
  assert.ok(FORCA.editar > 0 && FORCA.editar < 1 && FORCA.referencia > 0 && FORCA.referencia < 1);
});

test('dicionário reconhece plurais (cachorros, pães, animais, flores) sem confundir palavras parecidas', () => {
  assert.ok(plurais('cachorro').includes('cachorros'));
  assert.ok(plurais('pao').includes('paes'));
  assert.ok(plurais('flor').includes('flores'));
  assert.deepEqual(termosDoPedido('três cachorros pulando no quintal').map(t => t.en), ['three', 'dog', 'jumping', 'backyard']);
  assert.deepEqual(termosDoPedido('farol').map(t => t.en), ['lighthouse']);
  assert.deepEqual(termosDoPedido('pão de queijo numa cesta').map(t => t.en), ['Brazilian cheese bread balls', 'basket']);
});

test('estilos do Ver mais: todos com modificador em inglês', () => {
  assert.equal(ESTILOS_EXTRAS.length, 12);
  for (const e of ESTILOS_EXTRAS) assert.ok(COMPLEMENTO_ESTILO[e] && /^[ -~]+$/.test(COMPLEMENTO_ESTILO[e]), e);
});

test('texto dos resultados como na arte ("4 imagens • Hoje, 21:37")', () => {
  const agora = new Date(2026, 11, 22, 23, 0);
  const id = new Date(2026, 11, 22, 21, 37).toISOString().replace(/[:.]/g, '-') + '-abcd1234';
  assert.equal(infoResultados(4, id, agora), '4 imagens • Hoje, 21:37');
  assert.equal(infoResultados(1, null, agora), '1 imagem');
});

test('pedido curto todo coberto pelo dicionário usa o dicionário (o tradutor pequeno traduz "farol" como "headlamp")', async () => {
  const {cobertoPeloDicionario, prepararPedido} = await import('./traducaoPt.ts');
  assert.equal(cobertoPeloDicionario('farol'), true);
  assert.equal(cobertoPeloDicionario('prato de feijoada'), true);
  assert.equal(cobertoPeloDicionario('saudade'), false);
  assert.equal(cobertoPeloDicionario('um cavalo branco correndo na chuva'), false);
  const falso = {ort: {Tensor: class {}}, codificador: {inputNames: [], outputNames: [], run: async () => { throw Error('não devia traduzir'); }}, decodificador: {inputNames: [], outputNames: [], run: async () => ({})}, tok: {} as never};
  assert.equal((await prepararPedido('farol', falso as never)).pedidoIngles, 'lighthouse');
});

test('suavizarReferencia mantém cores médias e tira detalhe fino', async () => {
  const {suavizarReferencia} = await import('./ilustrarReferencia.ts');
  const w = 64, h = 48, img = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) { const v = (i % 2) ? 1 : 0; img[i * 3] = v; img[i * 3 + 1] = 0.5; img[i * 3 + 2] = 0.2; }
  const s = suavizarReferencia(img, w, h, 8);
  for (let i = 0; i < w * h; i++) { assert.ok(Math.abs(s[i * 3] - 0.5) < 0.05); assert.ok(Math.abs(s[i * 3 + 1] - 0.5) < 1e-6); }
});
