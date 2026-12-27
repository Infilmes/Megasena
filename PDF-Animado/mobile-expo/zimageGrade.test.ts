import test from 'node:test';
import assert from 'node:assert/strict';
import {gradePara, tabelas, bytesTabelas, detectarColunas, prepararGrade, ROPE_ZIMAGE, bytesTabela, posicoes, type ArquivosRope} from './zimageGrade.ts';
import {decodificarGrade, codificarImagem, ajustar, janelas, pesosEixo, deslocamentoEnc, CANAIS_LATENTES, type Motor} from './zimagePipeline.ts';
import {paraReferencia, recortarRegiao, rgbParaImagem} from './ilustrarReferencia.ts';

test('grade de cada proporção: no máximo 400 fichas e ajuste final exato', () => {
  const esperado: Record<string, [number, number, number, number]> = {'1:1': [20, 20, 320, 320], '9:16': [15, 26, 234, 416], '16:9': [26, 15, 416, 234], '4:5': [18, 22, 282, 352], '3:4': [17, 23, 272, 363]};
  for (const [p, [c, l, w, h]] of Object.entries(esperado)) {
    const g = gradePara(p);
    assert.deepEqual([g.colunas, g.linhas, g.final.largura, g.final.altura], [c, l, w, h], p);
    assert.ok(g.colunas * g.linhas <= 400);
    const [a, b] = p.split(':').map(Number);
    assert.ok(Math.abs(g.final.largura / g.final.altura - a / b) < 0.005, p);
    assert.ok(g.final.x + g.final.largura <= g.largura && g.final.y + g.final.altura <= g.altura);
  }
  assert.throws(() => gradePara('0:1'));
});

test('tabelas de posição seguem a fórmula do Z-Image (t=161 imagem, texto a partir de 1, eixos 32/48/48, theta 256)', () => {
  const {sen, cos} = tabelas(560, 20);
  assert.ok(Math.abs(sen[0] - Math.sin(161)) < 1e-6);              // eixo t, frequência 1
  assert.ok(Math.abs(cos[16] - 1) < 1e-7);                          // ficha 0: h = 0
  assert.ok(Math.abs(sen[21 * 64 + 16] - Math.sin(1)) < 1e-6);      // ficha 21: h = 1
  assert.ok(Math.abs(sen[21 * 64 + 40] - Math.sin(1)) < 1e-6);      // w = 1
  assert.ok(Math.abs(sen[401 * 64] - Math.sin(2)) < 1e-6);          // texto 2ª ficha: t = 2
  assert.ok(Math.abs(sen[401 * 64 + 16]) < 1e-7);                   // texto: h = w = 0
  const p = posicoes(400, 15);
  assert.deepEqual([...p.slice(399 * 3, 400 * 3)], [161, 26, 9]);   // última ficha na linha extra
});

test('prepararGrade troca as tabelas no lugar e volta ao original EXATO (mesmo SHA)', async () => {
  const arquivos = new Map<string, Uint8Array>(), copias = new Map<string, Uint8Array>();
  for (const [parte, r] of Object.entries(ROPE_ZIMAGE)) {
    const b = new Uint8Array(r.deslocamento + 2 * bytesTabela(r.n) + 8);
    const t = bytesTabelas(r.n, 20); t[7] ^= 1;                    // original difere em 1 bit (arredondamento do exportador)
    b.set(t, r.deslocamento); arquivos.set(parte, b);
  }
  const antes = new Map([...arquivos].map(([k, v]) => [k, v.slice()]));
  const io: ArquivosRope = {
    async ler(p, d, n) { return arquivos.get(p)!.slice(d, d + n); },
    async gravar(p, d, x) { arquivos.get(p)!.set(x, d); },
    async lerCopia(p) { return copias.get(p) ?? null; },
    async gravarCopia(p, x) { copias.set(p, x.slice()); },
  };
  assert.equal(await prepararGrade(io, 20), 0);
  assert.equal(await prepararGrade(io, 15), 7);
  const r = ROPE_ZIMAGE.s3, agora = arquivos.get('s3')!.slice(r.deslocamento, r.deslocamento + 2 * bytesTabela(r.n));
  assert.equal(detectarColunas(agora, r.n, [20, 15, 26]), 15);
  assert.equal(await prepararGrade(io, 15), 0);
  assert.equal(await prepararGrade(io, 26), 7);
  assert.equal(await prepararGrade(io, 20), 7);
  for (const [k, v] of arquivos) assert.deepEqual(v, antes.get(k), k);
  arquivos.get('x0')!.fill(0, ROPE_ZIMAGE.x0.deslocamento, ROPE_ZIMAGE.x0.deslocamento + 64);
  await assert.rejects(prepararGrade(io, 15), /x0\.tflite/);
});

// Decodificador falso: cada ficha vira um quadrado 16x16 com a cor dos 3 primeiros canais (sem vizinhança).
function motorFalso(chamadas: string[]): Motor {
  return {
    async carregar(nome) {
      chamadas.push(nome);
      if (nome === 'dec') return {entradas: [{nome: 'a_0', forma: [1, 400, 64]}], saidas: [{nome: 'o_0', forma: [1, 320, 320, 3]}], liberar() {},
        async rodar([lat]) { const out = new Float32Array(320 * 320 * 3); for (let y = 0; y < 320; y++) for (let x = 0; x < 320; x++) { const t = (Math.floor(y / 16) * 20 + Math.floor(x / 16)) * 64; out.set(lat.subarray(t, t + 3), (y * 320 + x) * 3); } return [out]; }};
      return {entradas: [{nome: 'a_0', forma: [1, 576, 576, 3]}], saidas: [{nome: 'o_0', forma: [1, 1296, 64]}], liberar() {},
        async rodar([img]) { const out = new Float32Array(1296 * 64); for (let r = 0; r < 36; r++) for (let c = 0; c < 36; c++) { const i = ((r * 16 + 8) * 576 + c * 16 + 8) * 3; out.set([img[i], img[i + 1], img[i + 2]], (r * 36 + c) * 64); } return [out]; }};
    },
    async lerPalavras() { throw Error('não usado'); },
  };
}

test('decodificar a grade 9:16 e 16:9 por janelas de 20x20: igual a pintar cada ficha (pesos somam 1)', async () => {
  for (const p of ['9:16', '16:9', '1:1', '3:4']) {
    const g = gradePara(p), lat = new Float32Array(400 * CANAIS_LATENTES);
    for (let i = 0; i < 400; i++) { lat[i * 64] = (i % g.colunas) / 40; lat[i * 64 + 1] = Math.floor(i / g.colunas) / 40; lat[i * 64 + 2] = ((i * 7) % 13) / 13; }
    const chamadas: string[] = [], rgb = await decodificarGrade(motorFalso(chamadas), lat, g);
    assert.equal(rgb.length, g.largura * g.altura * 3);
    assert.equal(chamadas.length, janelas(g.linhas).length * janelas(g.colunas).length, p);
    for (let y = 0; y < g.altura; y += 5) for (let x = 0; x < g.largura; x += 3) {
      const t = (Math.floor(y / 16) * g.colunas + Math.floor(x / 16)) * 64, o = (y * g.largura + x) * 3;
      for (let c = 0; c < 3; c++) assert.ok(Math.abs(rgb[o + c] - lat[t + c]) < 1e-5, p + ' ' + x + ',' + y);
    }
    const a = ajustar(rgb, g);
    assert.deepEqual([a.largura, a.altura], [g.final.largura, g.final.altura]);
  }
  const w = pesosEixo(26, janelas(26));
  for (let i = 0; i < 26 * 16; i++) assert.ok(Math.abs(w[0][i] + w[1][i] - 1) < 1e-6);
});

test('codificar imagem da grade: fichas tiradas da tela de 576 no lugar certo, com a linha extra', async () => {
  for (const p of ['9:16', '16:9', '1:1']) {
    const g = gradePara(p), img = new Float32Array(g.largura * g.altura * 3);
    for (let y = 0; y < g.altura; y++) for (let x = 0; x < g.largura; x++) { const o = (y * g.largura + x) * 3; img[o] = Math.floor(x / 16) / 64; img[o + 1] = Math.floor(y / 16) / 64; }
    const lat = await codificarImagem(motorFalso([]), img, g);
    for (let i = 0; i < g.colunas * g.linhas; i++) {
      assert.ok(Math.abs(lat[i * 64] - (i % g.colunas) / 64) < 1e-7, p);
      assert.ok(Math.abs(lat[i * 64 + 1] - Math.floor(i / g.colunas) / 64) < 1e-7, p);
    }
    const d = deslocamentoEnc(g);
    assert.ok(d.y / 16 + Math.ceil(400 / g.colunas) <= 36 && d.x / 16 + g.colunas <= 36);
  }
  assert.equal(deslocamentoEnc(gradePara('1:1')).x, 128);
});

test('referência e imagem guardada viram o tamanho da grade; recorte da região do Aprimorar', () => {
  const foto = rgbParaImagem(new Uint8Array(100 * 60 * 3).fill(200), 100, 60);
  const r = paraReferencia(foto, 240, 416);
  assert.equal(r.length, 240 * 416 * 3);
  assert.ok(Math.abs(r[0] - 200 / 255) < 0.01);
  const g = gradePara('9:16'), big = new Uint8Array(g.largura * 4 * g.altura * 4 * 3);
  const c = recortarRegiao(big, g.largura * 4, {x: g.final.x * 4, y: g.final.y * 4, largura: g.final.largura * 4, altura: g.final.altura * 4});
  assert.deepEqual([c.largura, c.altura], [936, 1664]);
});
