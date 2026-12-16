import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument, PDFRawStream, PDFArray, decodePDFRawStream, type PDFPage} from 'pdf-lib';
import {emptyBook, paragraph, validateBook} from './bookModel.ts';
import {exportBook} from './bookExport.ts';
import {aplicarAoTrecho, alternarNoTrecho, trechoTem, limparTrecho, semMarcaNosTrechos, reposicionarTrechos, pedacos, quebrarLinhas, estiloEm, validarTrechos} from './ebookTrechos.ts';

const p0 = (text: string) => ({...paragraph(), text});

function textosDaPagina(pdf: PDFDocument, pagina: PDFPage) {
  const c: any = pagina.node.Contents();
  const lista = c instanceof PDFArray ? c.asArray().map((r: any) => pdf.context.lookup(r)) : [c];
  const out: {fonte: string; cor: string; texto: string}[] = [];
  let fonte = '', cor = '';
  for (const st of lista) {
    const raw = Buffer.from(st instanceof PDFRawStream ? decodePDFRawStream(st).decode() : st.getContents()).toString('latin1');
    for (const linha of raw.split('\n')) {
      const f = /^\/([A-Za-z-]+)-\d+ [\d.]+ Tf$/.exec(linha); if (f) fonte = f[1];
      const r = /^([\d.]+ [\d.]+ [\d.]+) rg$/.exec(linha); if (r) cor = r[1];
      const t = /^<([0-9A-F]*)> Tj$/.exec(linha); if (t) out.push({fonte, cor, texto: Buffer.from(t[1], 'hex').toString('latin1')});
    }
  }
  return out;
}

test('negrito, itálico, sublinhado, tachado e cor valem só para o trecho selecionado', () => {
  const p = p0('Olá mundo bonito');
  p.spans = alternarNoTrecho(p, 4, 9, 'bold');
  assert.deepEqual(p.spans, [{inicio: 4, fim: 9, bold: true}]);
  assert.equal(trechoTem(p, 4, 9, 'bold'), true);
  assert.equal(trechoTem(p, 0, 9, 'bold'), false);
  p.spans = aplicarAoTrecho(p, 6, 16, {color: '#B91C1C'});
  p.spans = alternarNoTrecho(p, 10, 16, 'italic');
  p.spans = alternarNoTrecho(p, 0, 3, 'underline');
  p.spans = alternarNoTrecho(p, 0, 3, 'strike');
  assert.equal(estiloEm(p, 1).underline && estiloEm(p, 1).strike, true);
  assert.equal(estiloEm(p, 5).bold, true);
  assert.equal(estiloEm(p, 5).color, '#222222');
  assert.equal(estiloEm(p, 7).color, '#B91C1C');
  assert.equal(estiloEm(p, 12).italic && !estiloEm(p, 12).bold, true);
  assert.equal(p.style.bold, false);
  validarTrechos(p.spans, p.text.length);
  assert.equal(pedacos(p).map(x => x.texto).join(''), p.text);
  p.spans = alternarNoTrecho(p, 4, 9, 'bold');
  assert.equal(estiloEm(p, 5).bold, false);
  p.spans = limparTrecho(p, 0, 16);
  assert.deepEqual(p.spans, []);
  assert.throws(() => aplicarAoTrecho(p, 3, 3, {bold: true}));
  assert.throws(() => aplicarAoTrecho(p, 0, 2, {color: 'red'}));
});

test('digitar e apagar mantém a formatação no mesmo pedaço de texto', () => {
  const p = p0('abc NEGRITO fim');
  p.spans = aplicarAoTrecho(p, 4, 11, {bold: true});
  const antes = reposicionarTrechos(p.text, 'xx abc NEGRITO fim', p.spans, p.style)!;
  assert.deepEqual(antes, [{inicio: 7, fim: 14, bold: true}]);
  const dentro = reposicionarTrechos(p.text, 'abc NEGR-ITO fim', p.spans, p.style)!;
  assert.deepEqual(dentro, [{inicio: 4, fim: 12, bold: true}]);
  const depois = reposicionarTrechos(p.text, 'abc NEGRITO fim!!', p.spans, p.style)!;
  assert.deepEqual(depois, [{inicio: 4, fim: 11, bold: true}]);
  assert.equal(reposicionarTrechos(p.text, 'abc fim', p.spans, p.style), undefined);
  assert.deepEqual(reposicionarTrechos(p.text, 'abc NEGRO fim', p.spans, p.style), [{inicio: 4, fim: 9, bold: true}]);
});

test('botão sem seleção continua valendo para o parágrafo inteiro', () => {
  const p = p0('um dois tres');
  p.spans = aplicarAoTrecho(p, 3, 7, {bold: true, color: '#0F766E'});
  assert.deepEqual(semMarcaNosTrechos(p, {bold: true}), [{inicio: 3, fim: 7, color: '#0F766E'}]);
  assert.equal(semMarcaNosTrechos({...p, spans: [{inicio: 3, fim: 7, bold: true}]}, {bold: false}), undefined);
});

test('validação recusa trechos fora do texto, sobrepostos ou com chaves estranhas', () => {
  for (const ruim of [[{inicio: 0, fim: 99, bold: true}], [{inicio: 0, fim: 3, bold: true}, {inicio: 2, fim: 4, italic: true}], [{inicio: 0, fim: 2}], [{inicio: 0, fim: 2, bold: 'sim'}], [{inicio: 0, fim: 2, font: 'Mono'}], 'x']) assert.throws(() => validarTrechos(ruim, 10));
  const d = emptyBook();
  d.chapters[0].paragraphs = [{...p0('abc'), spans: [{inicio: 0, fim: 4, bold: true}]}];
  assert.throws(() => validateBook(d));
});

test('quebra de linha com estilos misturados respeita a largura', () => {
  const p = p0(Array(40).fill('palavra').join(' '));
  p.spans = aplicarAoTrecho(p, 8, 60, {bold: true});
  const medir = (t: string, s: {bold: boolean}) => t.length * (s.bold ? 7 : 6);
  const linhas = quebrarLinhas(pedacos(p), 120, medir, p.style);
  assert.ok(linhas.length > 5);
  for (const l of linhas) assert.ok(l.largura <= 120, String(l.largura));
  assert.equal(linhas.flatMap(l => l.palavras.map(w => w.segmentos.map(s => s.texto).join(''))).join(' '), p.text);
  assert.equal(linhas[linhas.length - 1].ultima, true);
  const longa = quebrarLinhas(pedacos(p0('x'.repeat(50))), 60, medir, p.style);
  assert.ok(longa.length >= 5 && longa.every(l => l.largura <= 60));
});

test('PDF exportado: só o trecho sai em negrito vermelho; parágrafos sem trecho continuam iguais', async () => {
  const d = emptyBook();
  d.title = 'Trechos';
  const p = {...p0('Olá mundo bonito'), link: 'https://example.com/'};
  p.spans = aplicarAoTrecho(p, 4, 9, {bold: true, color: '#B91C1C'});
  p.spans = aplicarAoTrecho(p, 10, 16, {italic: true, underline: true});
  d.chapters[0].paragraphs = [p, {...p0('Parágrafo comum'), style: {...paragraph().style, list: 'number'}}];
  validateBook(d);
  const pdf = await PDFDocument.load(await exportBook(JSON.parse(JSON.stringify(d))));
  const t = textosDaPagina(pdf, pdf.getPages()[1]);
  const achar = (texto: string) => t.find(x => x.texto === texto)!;
  assert.equal(achar('Olá').fonte, 'Times-Roman');
  assert.equal(achar('mundo').fonte, 'Times-Bold');
  assert.equal(achar('mundo').cor, '0.7254901960784313 0.10980392156862745 0.10980392156862745');
  assert.equal(achar('bonito').fonte, 'Times-Italic');
  assert.equal(achar('Olá').cor, '0.13333333333333333 0.13333333333333333 0.13333333333333333');
  assert.ok(t.some(x => x.texto === '2. Parágrafo comum' && x.fonte === 'Times-Roman'));
  const annots = pdf.getPages()[1].node.Annots();
  assert.equal(annots?.size(), 1);
  const semTrecho = emptyBook();
  semTrecho.title = 'Trechos';
  semTrecho.chapters[0].paragraphs = [{...p0('Olá mundo bonito'), link: 'https://example.com/'}];
  const igual = await PDFDocument.load(await exportBook(semTrecho));
  assert.deepEqual(textosDaPagina(igual, igual.getPages()[1]).map(x => x.texto), ['Capítulo 1', 'Olá mundo bonito']);
});
