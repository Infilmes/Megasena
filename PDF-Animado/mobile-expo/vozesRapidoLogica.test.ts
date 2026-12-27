import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { SHA256SUMS, PARTES_DECODIFICADOR, lerSomas, planoInstalacao, urlArquivo, mesmaSoma, falanteDaVoz, rotuloVoz, nomeVoz, generoVoz, VOZES, listaVozes,
  vozGuardada, tocarEnquantoGera, fiosParaAparelho, TOTAL_VOZES } from './vozesRapidoLogica.ts';

const pasta = join(import.meta.dirname, '..', 'voice_runtime', 'motor-celular', 'rapido-onnx');

test('cópia embutida de SHA256SUMS é idêntica à do repositório', () => {
  assert.equal(SHA256SUMS, readFileSync(join(pasta, 'SHA256SUMS'), 'utf8'));
});

test('plano baixa exatamente os arquivos que existem na pasta do modelo e remonta o decodificador', () => {
  const plano = planoInstalacao(lerSomas(SHA256SUMS));
  const existentes = new Set(readdirSync(pasta));
  for (const nome of plano.baixar) assert.ok(existentes.has(nome), nome);
  assert.deepEqual(plano.baixar.slice(-2), PARTES_DECODIFICADOR);
  assert.deepEqual(plano.montar, [{ destino: 'decodificador.onnx', partes: PARTES_DECODIFICADOR }]);
  assert.equal(plano.conferir.length, 5);
  assert.deepEqual(PARTES_DECODIFICADOR, [...existentes].filter(n => n.startsWith('decodificador.onnx.parte-')).sort());
});

test('partes juntadas na ordem dão o SHA-256 do decodificador e os outros arquivos conferem', async () => {
  const somas = lerSomas(SHA256SUMS);
  const h = createHash('sha256');
  for (const p of PARTES_DECODIFICADOR) for await (const b of createReadStream(join(pasta, p))) h.update(b);
  assert.ok(mesmaSoma(h.digest('hex'), somas.get('decodificador.onnx')!));
  for (const nome of ['texto.onnx', 'condicao.onnx', 'velocidade.onnx', 'rapido.json']) {
    const hh = createHash('sha256'); for await (const b of createReadStream(join(pasta, nome))) hh.update(b);
    assert.ok(mesmaSoma(hh.digest('hex').toUpperCase(), somas.get(nome)!), nome);
  }
});

test('rapido.json tem as 42 vozes', () => {
  assert.equal(JSON.parse(readFileSync(join(pasta, 'rapido.json'), 'utf8')).falantes.length, TOTAL_VOZES);
});

test('SHA256SUMS incompleto é recusado', () => {
  assert.throws(() => planoInstalacao(lerSomas('a'.repeat(64) + '  texto.onnx\n')), /SHA256SUMS sem/);
});

test('endereços dos arquivos', () => {
  assert.equal(urlArquivo('https://ex.com/vozes/', 'texto.onnx'), 'https://ex.com/vozes/texto.onnx');
  assert.equal(urlArquivo('https://ex.com/v?token=1', 'rapido.json'), 'https://ex.com/v/rapido.json?token=1');
  assert.throws(() => urlArquivo('ftp://x', 'a'), /http/);
  assert.throws(() => urlArquivo('', 'a'), /http/);
});

test('Voz 1 = falante 0, Voz 42 = falante 41, fora disso é erro', () => {
  assert.equal(falanteDaVoz(1), 0); assert.equal(falanteDaVoz(42), 41);
  assert.throws(() => falanteDaVoz(0)); assert.throws(() => falanteDaVoz(43)); assert.throws(() => falanteDaVoz(1.5));
  assert.equal(listaVozes().length, 42); assert.equal(listaVozes()[0], 1);
});

test('nomes das 42 vozes: "Nome (Natural)", Voz 1 = Mariana como no layout, nomes únicos', () => {
  assert.equal(rotuloVoz(1), 'Mariana (Natural)'); assert.equal(nomeVoz(1), 'Mariana');
  assert.equal(rotuloVoz(7), 'Miguel (Natural)'); assert.equal(rotuloVoz(43), 'Voz 43');
  assert.equal(VOZES.length, 42);
  VOZES.forEach((v, i) => { assert.equal(v.voz, i + 1); assert.match(rotuloVoz(v.voz), /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]+ \(Natural\)$/); });
  assert.equal(new Set(VOZES.map(v => v.nome)).size, 42, 'nomes repetidos');
  for (const proibido of ['Antônio', 'João', 'Josefi', 'Stella', 'Lis', 'Frederico', 'Leonardo']) assert.ok(!VOZES.some(v => v.nome === proibido), proibido);
  for (const pedido of ['Tiago', 'Lorenzo', 'Marcelo', 'Daniel', 'Débora', 'Raquel', 'Marisa', 'Luana', 'Gisele']) assert.ok(VOZES.some(v => v.nome === pedido), pedido);
});

test('cada nome segue o gênero do leitor real (falantes do rapido.json, na mesma ordem)', () => {
  const falantes: string[] = JSON.parse(readFileSync(join(pasta, 'rapido.json'), 'utf8')).falantes;
  assert.deepEqual(VOZES.map(v => v.leitorMLS), falantes, 'a ordem dos leitores precisa ser a do modelo');
  // Gênero declarado no metainfo.txt do Multilingual LibriSpeech português (coluna GENDER).
  const femininas = new Set(['2961','12249','5888','10250','10199','9958','8680','5103','3718','13196','533','4000','4778','6187','3814','5025']);
  for (const v of VOZES) assert.equal(v.genero, femininas.has(v.leitorMLS) ? 'feminina' : 'masculina', v.nome);
  assert.equal(VOZES.filter(v => v.genero === 'feminina').length, 16);
  const fem = new Set(['Mariana','Débora','Raquel','Marisa','Luana','Gisele','Alice','Helena','Laura','Valentina','Manuela','Júlia','Isabela','Beatriz','Camila','Larissa']);
  for (const v of VOZES) assert.equal(fem.has(v.nome), v.genero === 'feminina', 'nome de ' + v.genero + ': ' + v.nome);
  assert.equal(generoVoz(1), 'feminina'); assert.equal(generoVoz(3), 'masculina'); assert.equal(generoVoz(0), null);
});

test('escolha guardada inválida volta para a Voz 1', () => {
  assert.equal(vozGuardada('{"voz":12}'), 12);
  for (const x of [null, '', 'lixo', '{"voz":0}', '{"voz":99}', '{"voz":"3"}']) assert.equal(vozGuardada(x), 1);
});

test('fios conforme núcleos', () => {
  assert.equal(fiosParaAparelho(undefined), 2); assert.equal(fiosParaAparelho(4), 2); assert.equal(fiosParaAparelho(8), 4);
});

const espera = (ms: number) => new Promise(r => setTimeout(r, ms));

test('gera a próxima frase enquanto a atual toca, na ordem, pulando pedaços vazios', async () => {
  const eventos: string[] = [];
  const n = await tocarEnquantoGera(3,
    async i => { eventos.push('gera-ini ' + i); await espera(5); eventos.push('gera-fim ' + i); return i === 1 ? null : i; },
    async (p) => { eventos.push('toca-ini ' + p); await espera(20); eventos.push('toca-fim ' + p); });
  assert.equal(n, 2);
  // a frase 1 começa a ser gerada antes de a frase 0 terminar de tocar
  assert.ok(eventos.indexOf('gera-ini 1') < eventos.indexOf('toca-fim 0'));
  assert.ok(eventos.indexOf('gera-ini 2') < eventos.indexOf('toca-ini 2'));
  assert.deepEqual(eventos.filter(e => e.startsWith('toca-ini')), ['toca-ini 0', 'toca-ini 2']);
});

test('parar interrompe a fila', async () => {
  let ativo = true; const tocadas: number[] = [];
  const n = await tocarEnquantoGera(5, async i => i, async p => { tocadas.push(p); if (p === 1) ativo = false; }, () => ativo);
  assert.equal(n, 2); assert.deepEqual(tocadas, [0, 1]);
  assert.equal(await tocarEnquantoGera(0, async i => i, async () => {}), 0);
});

test('erro na geração chega a quem chamou', async () => {
  await assert.rejects(tocarEnquantoGera(2, async i => { if (i === 1) throw Error('falhou'); return i; }, async () => {}), /falhou/);
});
