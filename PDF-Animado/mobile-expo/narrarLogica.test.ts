import test from 'node:test';
import assert from 'node:assert/strict';
import { intervaloPaginas, limparTextoExtraido, textoDasPaginas, cabecalhoWav, gravadorWav, nomeNarracao, duracaoTexto,
  entregarNarracao, verNarracao, retirarNarracao, cabeNaPagina, LIMITE_MIDIA_PAGINA, MAX_TEXTO_NARRAR, silencio } from './narrarLogica.ts';
import { wav16 } from './vozTexto.ts';
import { parseWav16 } from './pdfAnimadoNarration.ts';
import { ORIGEM_PADRAO_VOZES, origemDasVozes, urlArquivo } from './vozesRapidoLogica.ts';

test('páginas: intervalos, ordem, repetição, "todas" e erros claros', () => {
  assert.deepEqual(intervaloPaginas('', 3), [0, 1, 2]);
  assert.deepEqual(intervaloPaginas('todas', 2), [0, 1]);
  assert.deepEqual(intervaloPaginas('3, 1-2, 2', 5), [2, 0, 1]);
  assert.deepEqual(intervaloPaginas('4-2', 5), [1, 2, 3]);
  assert.deepEqual(intervaloPaginas('2 a 3', 5), [1, 2]);
  assert.throws(() => intervaloPaginas('9', 5), /fora do PDF/);
  assert.throws(() => intervaloPaginas('x', 5), /Não entendi/);
  assert.throws(() => intervaloPaginas('1', 0), /não tem páginas/);
});

test('texto do PDF: hífen de quebra, linhas e parágrafos; páginas vazias puladas; limite de tamanho', () => {
  assert.equal(limparTextoExtraido('Era uma ma-\nnhã  fria\ncom   vento.\n\nOutro parágrafo.'), 'Era uma manhã fria com vento.\n\nOutro parágrafo.');
  assert.equal(limparTextoExtraido('guarda-\nChuva'), 'guarda- Chuva');
  const r = textoDasPaginas(new Map([[0, 'Primeira.'], [1, '  '], [2, 'Terceira.']]), [2, 1, 0]);
  assert.deepEqual(r, { texto: 'Terceira.\n\nPrimeira.', vazias: [1] });
  assert.equal(textoDasPaginas({ '0': 'a'.repeat(MAX_TEXTO_NARRAR + 50) }, [0]).texto.length, MAX_TEXTO_NARRAR);
});

test('WAV gravado em pedaços é idêntico ao WAV inteiro (com as pausas) e abre no leitor de WAV do app', async () => {
  const taxa = 48000, a = new Float32Array(1000).map((_, i) => Math.sin(i / 7) * 0.5), b = new Float32Array(500).map((_, i) => (i % 50) / 60 - 0.4);
  const arquivo = new Uint8Array(1 << 16); let tam = 0;
  const g = gravadorWav(taxa, async (bytes, pos) => { arquivo.set(bytes, pos); tam = Math.max(tam, pos + bytes.length); });
  await g.acrescentar(a); await g.acrescentar(b);
  const fim = await g.terminar();
  const pausa = silencio(220, taxa), tudo = new Float32Array(a.length + pausa.length + b.length);
  tudo.set(a); tudo.set(b, a.length + pausa.length);
  const esperado = wav16(tudo, taxa);
  assert.equal(tam, esperado.length); assert.equal(fim.bytes, esperado.length);
  assert.deepEqual(arquivo.slice(0, tam), esperado);
  assert.equal(parseWav16(esperado).durationMs, fim.duracaoMs);
  await assert.rejects(g.acrescentar(a), /terminada/);
  assert.deepEqual(cabecalhoWav(0, taxa), wav16(new Float32Array(0), taxa));
});

test('nome do arquivo, duração e entrega única para o PDF Animado', () => {
  const nome = nomeNarracao(4, new Date(2026, 11, 16, 9, 5), 'Capítulo: Ação/1');
  assert.equal(nome, 'Capitulo Acao1 - Narracao Voz 4 2026-12-16 09h05.wav');
  assert.equal(duracaoTexto(125_400), '2:05');
  assert.ok(cabeNaPagina(1000)); assert.ok(!cabeNaPagina(LIMITE_MIDIA_PAGINA + 1)); assert.ok(!cabeNaPagina(44));
  const n = { uri: 'file:///x.wav', nome: 'x.wav', voz: 3, bytes: 5000, duracaoMs: 26, pagina: 2 };
  assert.throws(() => entregarNarracao({ ...n, bytes: LIMITE_MIDIA_PAGINA + 2 }), /longa demais/);
  entregarNarracao(n, 1000);
  assert.deepEqual(verNarracao(2000), n);
  assert.deepEqual(retirarNarracao(2000), n);
  assert.equal(retirarNarracao(2000), null);
  entregarNarracao(n, 0); assert.equal(retirarNarracao(31 * 60 * 1000), null);
});

test('Baixar vozes tem endereço público padrão; variável de montagem ainda pode trocar', () => {
  assert.match(ORIGEM_PADRAO_VOZES, /^https:\/\/raw\.githubusercontent\.com\/Infilmes\/Megasena\/[0-9a-f]{40}$/);
  assert.equal(origemDasVozes(undefined), ORIGEM_PADRAO_VOZES);
  assert.equal(origemDasVozes('  '), ORIGEM_PADRAO_VOZES);
  assert.equal(origemDasVozes('https://exemplo.test/v'), 'https://exemplo.test/v');
  assert.equal(urlArquivo(ORIGEM_PADRAO_VOZES, 'decodificador.onnx.parte-00'), ORIGEM_PADRAO_VOZES + '/decodificador.onnx.parte-00');
});
