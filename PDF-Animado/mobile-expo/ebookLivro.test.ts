import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument, PDFRawStream, PDFArray, decodePDFRawStream, type PDFPage} from 'pdf-lib';
import {emptyBook, paragraph, validateBook, aplicarAoLivro, adicionarCapitulo, removerCapitulo, moverCapitulo, renomearCapitulo, MIN_LETRA, type Draft} from './bookModel.ts';
import {exportBook} from './bookExport.ts';
import {abrirRascunho, salvarRascunho, type GuardaRascunho} from './ebookRascunho.ts';

type Desenho = {fonte: string; tamanho: number; cor: string; x: number; y: number; texto: string};
// Lê o que foi desenhado em cada página: letra, tamanho, cor, posição e texto.
function desenhos(pdf: PDFDocument, pagina: PDFPage): Desenho[] {
  const c: any = pagina.node.Contents();
  const lista = c instanceof PDFArray ? c.asArray().map((r: any) => pdf.context.lookup(r)) : [c];
  const out: Desenho[] = [];
  let fonte = '', tamanho = 0, cor = '', x = 0, y = 0;
  for (const st of lista) {
    const raw = Buffer.from(st instanceof PDFRawStream ? decodePDFRawStream(st).decode() : st.getContents()).toString('latin1');
    for (const linha of raw.split('\n')) {
      const f = /^\/([A-Za-z-]+)-\d+ ([\d.]+) Tf$/.exec(linha); if (f) { fonte = f[1]; tamanho = Number(f[2]); }
      const r = /^([\d.]+ [\d.]+ [\d.]+) rg$/.exec(linha); if (r) cor = r[1];
      const m = /^1 0 0 1 ([-\d.]+) ([-\d.]+) Tm$/.exec(linha); if (m) { x = Number(m[1]); y = Number(m[2]); }
      const t = /^<([0-9A-F]*)> Tj$/.exec(linha); if (t) out.push({fonte, tamanho, cor, x, y, texto: Buffer.from(t[1], 'hex').toString('latin1')});
    }
  }
  return out;
}

const texto = Array(260).fill('Palavra comprida de teste').join(' ');
function livro(): Draft {
  const d = emptyBook();
  d.title = 'Livro de teste'; d.author = 'Autor';
  d.chapters[0].paragraphs = [{...paragraph(), text: texto}, {...paragraph(), text: 'Segundo parágrafo curto.'}];
  return d;
}

test('capítulos: criar, renomear, reordenar e apagar chegam ao PDF na ordem certa', async () => {
  let d = livro();
  let r = adicionarCapitulo(d); d = r.livro; assert.equal(r.indice, 1); assert.equal(d.chapters[1].title, 'Capítulo 2');
  d = renomearCapitulo(d, 1, 'Começo');
  d.chapters[1].paragraphs[0].text = 'Texto do começo.';
  r = adicionarCapitulo(d); d = renomearCapitulo(r.livro, 2, 'Fim apagado');
  d.chapters[2].paragraphs[0].text = 'Não deve aparecer.';
  r = moverCapitulo(d, 1, -1); d = r.livro; assert.equal(r.indice, 0);
  r = removerCapitulo(d, 2); d = r.livro; assert.equal(r.indice, 1);
  assert.throws(() => removerCapitulo({...d, chapters: [d.chapters[0]]}, 0));
  const pdf = await PDFDocument.load(await exportBook(d));
  const tudo = pdf.getPages().map(p => desenhos(pdf, p).map(x => x.texto).join(' ')).join('\n');
  assert.ok(tudo.indexOf('Começo') < tudo.indexOf('Capítulo 1'));
  assert.ok(tudo.includes('Texto do começo.'));
  assert.ok(!tudo.includes('Fim apagado') && !tudo.includes('Não deve aparecer.'));
});

test('padrão do livro: justificado, margens iguais dos dois lados, sem letra pequena, espaço entre parágrafos', async () => {
  const d = livro();
  assert.equal(d.chapters[0].paragraphs[0].style.align, 'justify');
  const pdf = await PDFDocument.load(await exportBook(d));
  const W = 420;
  let linhasJustificadas = 0;
  for (const pagina of pdf.getPages().slice(1)) {
    const ds = desenhos(pdf, pagina);
    for (const x of ds) assert.ok(x.tamanho >= MIN_LETRA, 'letra pequena: ' + x.tamanho + ' ' + x.texto);
    // Corpo: palavras numa mesma linha (mesmo y); a primeira começa na margem esquerda.
    const porLinha = new Map<number, Desenho[]>();
    for (const x of ds.filter(x => x.tamanho === 18)) porLinha.set(x.y, [...(porLinha.get(x.y) ?? []), x]);
    for (const [, linha] of porLinha) {
      assert.equal(linha[0].x, d.margin);
    }
    linhasJustificadas += porLinha.size;
  }
  assert.ok(linhasJustificadas > 20);
  // Margem direita: a última palavra das linhas justificadas termina exatamente na margem direita.
  const fonte = await pdf.embedFont('Times-Roman');
  let conferidas = 0;
  for (const pagina of pdf.getPages().slice(1)) {
    const linhas = new Map<number, Desenho[]>();
    for (const x of desenhos(pdf, pagina).filter(x => x.tamanho === 18)) linhas.set(x.y, [...(linhas.get(x.y) ?? []), x]);
    const ys = [...linhas.keys()];
    for (const y of ys.slice(0, -1)) {
      const l = linhas.get(y)!, u = l[l.length - 1];
      if (l.length < 2) continue;
      const fimDireito = u.x + fonte.widthOfTextAtSize(u.texto, 18);
      if (u.texto === 'teste' || u.texto === 'Palavra' || u.texto === 'comprida' || u.texto === 'de') {
        assert.ok(Math.abs(W - d.margin - fimDireito) < 0.01, 'margem direita ' + (W - fimDireito));
        conferidas++;
      }
    }
  }
  assert.ok(conferidas > 10);
  // Nenhum hífen inserido: só as palavras do texto original.
  const palavras = new Set(pdf.getPages().slice(1).flatMap(p => desenhos(pdf, p).map(x => x.texto)));
  for (const w of palavras) assert.ok(!w.endsWith('-'));
});

test('tipografia, margens e espaçamento mudam o PDF de verdade', async () => {
  let d = livro();
  d = aplicarAoLivro(d, {font: 'Sans', size: 20});
  d.titleColor = '#7a1e1e';
  d.margin = 64; d.line = 1.6; d.gap = 30;
  validateBook(d);
  assert.throws(() => aplicarAoLivro(d, {size: 10}));
  const pdf = await PDFDocument.load(await exportBook(d));
  const p1 = desenhos(pdf, pdf.getPage(1));
  const titulo = p1.find(x => x.texto.startsWith('Capítulo'))!;
  assert.equal(titulo.fonte, 'Helvetica-Bold');
  const [r, g, b] = titulo.cor.split(' ').map(Number);
  assert.ok(Math.abs(r - 0x7a / 255) < 1e-3 && Math.abs(g - 0x1e / 255) < 1e-3 && Math.abs(b - 0x1e / 255) < 1e-3);
  const corpo = p1.filter(x => x.tamanho === 20);
  assert.ok(corpo.length > 10 && corpo.every(x => x.fonte === 'Helvetica'));
  assert.ok(corpo.every(x => x.x >= 64 - 1e-6));
  const ys = [...new Set(corpo.map(x => x.y))].sort((a, b) => b - a);
  assert.ok(Math.abs(ys[0] - ys[1] - 20 * 1.6) < 1e-6, 'entrelinhas');
  // Espaço entre parágrafos: o segundo parágrafo começa linha + gap abaixo da última linha do primeiro.
  const todas = pdf.getPages().slice(1).flatMap(p => desenhos(pdf, p));
  const seg = todas.find(x => x.texto.startsWith('Segundo'))!;
  const pagSeg = pdf.getPages().findIndex(p => desenhos(pdf, p).some(x => x.texto.startsWith('Segundo')));
  const daPagina = desenhos(pdf, pdf.getPage(pagSeg)).filter(x => x.tamanho === 20 && x.y > seg.y);
  assert.ok(daPagina.length, 'segundo parágrafo deve ter o primeiro acima na mesma página');
  {
    const acima = Math.min(...daPagina.map(x => x.y));
    assert.ok(Math.abs(acima - seg.y - (20 * 1.6 + 30)) < 1e-6, 'espaço entre parágrafos');
  }
});

test('emoji ou símbolo fora do alfabeto não derruba a exportação', async () => {
  const d = livro();
  d.chapters[0].paragraphs[1].text = 'Fim 😀 → ok';
  const pdf = await PDFDocument.load(await exportBook(d));
  assert.ok(pdf.getPageCount() > 1);
});

test('salvamento automático em duas vagas reabre a última versão boa e o capítulo aberto', () => {
  const mem: Record<string, string> = {};
  const guarda: GuardaRascunho = {ler: v => mem[String(v)] ?? null, gravar: (v, t) => { mem[String(v)] = t; }};
  assert.equal(abrirRascunho(guarda), null);
  let d = livro(); d = adicionarCapitulo(d).livro;
  let pos = salvarRascunho(guarda, {seq: 0, vaga: null}, d, 1);
  d = renomearCapitulo(d, 1, 'Versão dois');
  pos = salvarRascunho(guarda, pos, d, 1);
  let aberto = abrirRascunho(guarda)!;
  assert.equal(aberto.livro.chapters[1].title, 'Versão dois'); assert.equal(aberto.capitulo, 1);
  // Gravação interrompida na vaga mais nova: reabre a anterior, sem perder o livro.
  mem[String(pos.vaga)] = mem[String(pos.vaga)].slice(0, 50);
  aberto = abrirRascunho(guarda)!;
  assert.equal(aberto.livro.chapters[1].title, 'Capítulo 2');
  assert.ok(aberto.aviso);
  // Rascunho antigo (uma vaga) ainda é lido.
  const antigo: Record<string, string> = {antigo: JSON.stringify(livro())};
  const a2 = abrirRascunho({ler: v => antigo[String(v)] ?? null, gravar: () => {}})!;
  assert.equal(a2.livro.title, 'Livro de teste');
  // Tudo danificado: não abre vazio por cima, avisa.
  assert.throws(() => abrirRascunho({ler: v => v === 0 ? '{quebrado' : null, gravar: () => {}}));
});
