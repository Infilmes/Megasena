import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {emptyBook, paragraph, validateBook, chapter, type Draft} from './bookModel.ts';
import {exportBook} from './bookExport.ts';
import {partesDoTitulo, tituloCompleto, destinoDoArrasto, moverCapituloPara, proximaLista, revisarTexto, dividirEmParagrafos, sugerirNomeDoCapitulo, contagem, maisRepetidas, tituloDoPedido} from './ebookTela.ts';
import {entregarPedido, retirarPedido} from './studioHandoff.ts';
import {rotearPrompt} from './studioPromptRouter.ts';

function livro(n = 4): Draft {
  const d = emptyBook(); d.title = 'Livro';
  d.chapters = Array.from({length: n}, (_, i) => ({...chapter(i + 1), title: 'Capítulo ' + (i + 1) + ' – Nome ' + (i + 1), paragraphs: [{...paragraph(), text: 'Texto do capítulo ' + (i + 1) + '.'}]}));
  return validateBook(d);
}

test('nome do capítulo em duas linhas, como na lista da tela', () => {
  assert.deepEqual(partesDoTitulo('Capítulo 1 – O Controle da Mente', 0), {rotulo: 'Capítulo 1', nome: 'O Controle da Mente'});
  assert.deepEqual(partesDoTitulo('Capítulo 3', 2), {rotulo: 'Capítulo 3', nome: ''});
  assert.deepEqual(partesDoTitulo('A Chegada', 1), {rotulo: 'Capítulo 2', nome: 'A Chegada'});
  assert.equal(tituloCompleto('A Chegada', 1), 'Capítulo 2 – A Chegada');
  assert.equal(tituloCompleto('Capítulo 5', 4), 'Capítulo 5');
});

test('arrastar pela alça move o capítulo para a linha solta, a qualquer distância', () => {
  assert.equal(destinoDoArrasto(0, 130, 64, 4), 2);
  assert.equal(destinoDoArrasto(3, -1000, 64, 4), 0);
  assert.equal(destinoDoArrasto(1, 20, 64, 4), 1);
  assert.equal(destinoDoArrasto(1, NaN, 64, 4), 1);
  assert.throws(() => destinoDoArrasto(5, 0, 64, 4));
  const d = livro();
  const r = moverCapituloPara(d, 0, 2);
  assert.equal(r.indice, 2);
  assert.deepEqual(r.livro.chapters.map(c => c.title.slice(-6)), ['Nome 2', 'Nome 3', 'Nome 1', 'Nome 4']);
  assert.deepEqual(moverCapituloPara(d, 3, 0).livro.chapters.map(c => c.title.slice(-6)), ['Nome 4', 'Nome 1', 'Nome 2', 'Nome 3']);
  assert.equal(moverCapituloPara(d, 2, 99).indice, 3);
});

test('ícone de lista alterna marcadores, numerada e sem lista', () => {
  assert.equal(proximaLista('none'), 'bullet'); assert.equal(proximaLista('bullet'), 'number'); assert.equal(proximaLista('number'), 'none');
});

test('revisão sem IA corrige espaços, pontuação, maiúsculas e palavra repetida, sem inventar texto', () => {
  const r = revisarTexto('você  não controla sua mente ,você nunca controlou.O que que você chama de livre-arbítrio? é apenas isso...  e nada mais ');
  assert.equal(r.texto, 'Você não controla sua mente, você nunca controlou. O que você chama de livre-arbítrio? É apenas isso... e nada mais');
  assert.ok(r.mudancas >= 6);
  assert.ok(r.itens.some(i => i.startsWith('Palavra repetida')));
  const limpo = revisarTexto('Texto já correto. Nada muda.');
  assert.equal(limpo.mudancas, 0); assert.equal(limpo.texto, 'Texto já correto. Nada muda.');
  assert.equal(revisarTexto('Você você sabe.').texto, 'Você sabe.');
});

test('dividir em parágrafos mantém o estilo; nome sugerido vem da primeira frase', () => {
  const p = {...paragraph(), text: 'Primeiro trecho.\n\nSegundo trecho.\nTerceiro.', link: 'https://example.com/'};
  const partes = dividirEmParagrafos(p);
  assert.deepEqual(partes.map(x => x.text), ['Primeiro trecho.', 'Segundo trecho.', 'Terceiro.']);
  assert.equal(partes[0].link, 'https://example.com/'); assert.equal(partes[1].link, undefined);
  assert.equal(partes[2].style.align, 'justify');
  assert.deepEqual(dividirEmParagrafos({...paragraph(), text: 'Um só.'}).length, 1);
  assert.equal(sugerirNomeDoCapitulo('você não controla sua mente, você nunca controlou. O resto.'), 'Você não controla sua mente, você nunca…');
  assert.equal(sugerirNomeDoCapitulo('A chegada.'), 'A chegada');
  assert.equal(sugerirNomeDoCapitulo('   '), null);
});

test('contagem de palavras e repetidas', () => {
  const d = livro(2); d.chapters[0].paragraphs[0].text = Array(400).fill('mente').join(' ');
  const c = contagem(d, 0);
  assert.equal(c.palavrasCapitulo, 400); assert.equal(c.minutosCapitulo, 2); assert.equal(c.palavrasLivro, 404);
  assert.deepEqual(maisRepetidas('mente mente mente para para para casa casa'), [{palavra: 'mente', vezes: 3}]);
});

test('pedido digitado no Estúdio para e-book chega a esta tela uma vez (retirarPedido)', () => {
  const pedido = rotearPrompt('E-book: um livro sobre cachorros que pulam');
  assert.equal(pedido?.destino, 'ebook');
  entregarPedido(pedido!.destino, pedido!.texto);
  assert.equal(retirarPedido('ebook'), 'um livro sobre cachorros que pulam');
  assert.equal(retirarPedido('ebook'), null);
  assert.equal(tituloDoPedido('  um livro\nsobre   cães '), 'um livro sobre cães');
});

test('os três layouts de página mudam o PDF de verdade', async () => {
  const d = livro(3);
  const paginas = async (x: Draft) => (await PDFDocument.load(await exportBook(x))).getPageCount();
  assert.equal(await paginas(d), 4); // capa + 3 capítulos, cada um em página nova
  assert.equal(await paginas({...d, pageLayout: 'continuo'}), 2); // capa + capítulos seguidos
  assert.equal(await paginas({...d, pageLayout: 'abertura'}), 7); // capa + (abertura + texto) por capítulo
  assert.throws(() => validateBook({...d, pageLayout: 'outro' as never}));
  assert.equal(validateBook(JSON.parse(JSON.stringify({...d, pageLayout: 'continuo'}))).pageLayout, 'continuo');
});

test('nome do capítulo: "Capítulo N – nome" e número que acompanha a posição', async () => {
  const {temPrefixo, tituloComNome, renumerar} = await import('./ebookTela.ts');
  assert.equal(tituloComNome('Capítulo 2', 1, 'A Chegada'), 'Capítulo 2 – A Chegada');
  assert.equal(tituloComNome('Capítulo 2 – A Chegada', 1, ''), 'Capítulo 2');
  assert.equal(tituloComNome('Prefácio', 0, 'Prefácio novo'), 'Prefácio novo');
  assert.ok(temPrefixo('')); assert.ok(!temPrefixo('Prefácio'));
  const d = livro(3);
  const movido = renumerar(moverCapituloPara(d, 0, 2).livro);
  assert.deepEqual(movido.chapters.map(c => c.title), ['Capítulo 1 – Nome 2', 'Capítulo 2 – Nome 3', 'Capítulo 3 – Nome 1']);
  assert.equal(renumerar(d), d);
});
