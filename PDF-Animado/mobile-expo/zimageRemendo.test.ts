import test from 'node:test';
import assert from 'node:assert/strict';
import {REMENDO_ZIMAGE, cauda, prepararModo, modoAtual, escolherFichas, FICHAS_GRANDE, tamanhoRemendado} from './zimageRemendo.ts';
import {gradePara, detectarColunas, type ArquivosRope} from './zimageGrade.ts';
import {decodificarGrade, codificarImagem, CANAIS_LATENTES, type Motor} from './zimagePipeline.ts';

// Arquivo virtual: só os bytes tocados ficam guardados; o resto do "original" vem da tabela de remendo.
function arquivosVirtuais() {
  const escritos = new Map<string, Map<number, number>>();
  const original = (parte: string, p: number) => {
    const r = REMENDO_ZIMAGE[parte];
    for (let i = 0; i < r.edicoes.length; i += 2) { const d = p - r.edicoes[i]; if (d >= 0 && d < 4) return (r.edicoes[i + 1] >> (8 * d)) & 255; }
    for (const x of r.rope) for (const [campo, v] of [[x.campoOffset, x.offsetOriginal], [x.campoSize, x.sizeOriginal]] as const) { const d = p - campo; if (d >= 0 && d < 8) return Math.floor(v / 2 ** (8 * d)) & 255; }
    return 0;
  };
  const io: ArquivosRope = {
    async ler(parte, d, n) { const m = escritos.get(parte), out = new Uint8Array(n); for (let i = 0; i < n; i++) out[i] = m?.get(d + i) ?? original(parte, d + i); return out; },
    async gravar(parte, d, x) { if (!escritos.has(parte)) escritos.set(parte, new Map()); const m = escritos.get(parte)!; x.forEach((b, i) => m.set(d + i, b)); },
    async lerCopia() { return null; }, async gravarCopia() {},
  };
  const igualAoOriginal = (parte: string) => [...(escritos.get(parte) ?? new Map()).entries()].every(([p, b]) => p >= REMENDO_ZIMAGE[parte].tamanho || b === original(parte, p));
  return {io, igualAoOriginal};
}

test('remendo: 9 partes, valores 400/560 e tabelas no fim; ida ao nítido e volta deixam o começo igual ao baixado', async () => {
  assert.deepEqual(Object.keys(REMENDO_ZIMAGE), ['cond', 'x0', 's0', 's1', 's2', 's3', 's4', 's5', 'final']);
  for (const r of Object.values(REMENDO_ZIMAGE)) for (let i = 1; i < r.edicoes.length; i += 2) assert.ok(r.edicoes[i] === 400 || r.edicoes[i] === 560);
  const c = cauda('s0');
  assert.equal(c.lugares.sin.offset % 64, 0); assert.equal(c.lugares.sin.size, 2464 * 64 * 4); assert.ok(c.lugares.cos.offset >= c.lugares.sin.offset + c.lugares.sin.size);
  assert.equal(tamanhoRemendado('cond'), REMENDO_ZIMAGE.cond.tamanho);
  const {io, igualAoOriginal} = arquivosVirtuais();
  for (const p of Object.keys(REMENDO_ZIMAGE)) assert.equal(await modoAtual(io, p), 400);
  await prepararModo(io, FICHAS_GRANDE, 36);
  for (const p of Object.keys(REMENDO_ZIMAGE)) assert.equal(await modoAtual(io, p), FICHAS_GRANDE);
  const t = async (p: string) => { const cc = cauda(p); const a = await io.ler(p, cc.lugares.sin.offset, cc.lugares.sin.size), b = await io.ler(p, cc.lugares.cos.offset, cc.lugares.cos.size); const o = new Uint8Array(a.length * 2); o.set(a); o.set(b, a.length); return o; };
  assert.equal(detectarColunas(await t('s3'), 2464, [36, 64], FICHAS_GRANDE), 36);
  await prepararModo(io, FICHAS_GRANDE, 64);
  assert.equal(detectarColunas(await t('x0'), 2304, [36, 64], FICHAS_GRANDE), 64);
  await prepararModo(io, 400, 20);
  for (const p of Object.keys(REMENDO_ZIMAGE)) { assert.equal(await modoAtual(io, p), 400); assert.ok(igualAoOriginal(p), p); }
});

test('escolha do modo e grades de 2304 fichas', () => {
  assert.equal(escolherFichas(0, 6e9), FICHAS_GRANDE);
  assert.equal(escolherFichas(1, 6e9), 400);
  assert.equal(escolherFichas(0, 4e9), 400);
  assert.deepEqual([gradePara('9:16', 2304).final.largura, gradePara('9:16', 2304).final.altura], [576, 1024]);
  assert.deepEqual([gradePara('16:9', 2304).final.largura, gradePara('16:9', 2304).final.altura], [1024, 576]);
  assert.deepEqual([gradePara('1:1', 2304).largura], [768]);
});

function motorFalso(): Motor {
  return {
    async carregar(nome) {
      if (nome === 'dec') return {entradas: [{nome: 'a_0', forma: [1, 400, 64]}], saidas: [{nome: 'o_0', forma: [1, 320, 320, 3]}], liberar() {},
        async rodar([lat]) { const out = new Float32Array(320 * 320 * 3); for (let y = 0; y < 320; y++) for (let x = 0; x < 320; x++) { const t = (Math.floor(y / 16) * 20 + Math.floor(x / 16)) * 64; out.set(lat.subarray(t, t + 3), (y * 320 + x) * 3); } return [out]; }};
      return {entradas: [{nome: 'a_0', forma: [1, 576, 576, 3]}], saidas: [{nome: 'o_0', forma: [1, 1296, 64]}], liberar() {},
        async rodar([img]) { const out = new Float32Array(1296 * 64); for (let r = 0; r < 36; r++) for (let c = 0; c < 36; c++) { const i = ((r * 16 + 8) * 576 + c * 16 + 8) * 3; out.set([img[i], img[i + 1], img[i + 2]], (r * 36 + c) * 64); } return [out]; }};
    },
    async lerPalavras() { throw Error('não usado'); },
  };
}

test('modo nítido: decodificar 36x64 por janelas e codificar por janelas de 36x36 acertam cada ficha', async () => {
  for (const p of ['9:16', '16:9', '1:1']) {
    const g = gradePara(p, 2304), lat = new Float32Array(2304 * CANAIS_LATENTES);
    for (let i = 0; i < 2304; i++) { lat[i * 64] = (i % g.colunas) / 80; lat[i * 64 + 1] = Math.floor(i / g.colunas) / 80; }
    const rgb = await decodificarGrade(motorFalso(), lat, g);
    for (let y = 0; y < g.altura; y += 7) for (let x = 0; x < g.largura; x += 5) {
      const t = (Math.floor(y / 16) * g.colunas + Math.floor(x / 16)) * 64, o = (y * g.largura + x) * 3;
      assert.ok(Math.abs(rgb[o] - lat[t]) < 1e-5 && Math.abs(rgb[o + 1] - lat[t + 1]) < 1e-5, p);
    }
    const de = await codificarImagem(motorFalso(), rgb, g);
    for (let i = 0; i < g.colunas * g.linhas; i++) assert.ok(Math.abs(de[i * 64] - lat[i * 64]) < 1e-6 && Math.abs(de[i * 64 + 1] - lat[i * 64 + 1]) < 1e-6, p + ' ' + i);
  }
});
