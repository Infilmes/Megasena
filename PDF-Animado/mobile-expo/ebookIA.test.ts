import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyBook, paragraph, validateBook, chapter, type Draft} from './bookModel.ts';
import {sugerirTitulosDoLivro, sumarioDoLivro, pedidoDeImagemDoCapitulo} from './ebookTela.ts';

function livro(): Draft {
  const d = emptyBook(); d.title = 'Sem título';
  d.chapters = [
    {...chapter(1), title: 'Capítulo 1 – A Mente Controlada', paragraphs: [{...paragraph(), text: 'O medo nasce cedo. O medo cresce quando o medo é alimentado pela culpa, e a culpa volta. A culpa pesa, a culpa cala.'}]},
    {...chapter(2), title: 'Capítulo 2', paragraphs: [{...paragraph(), text: ''}]},
  ];
  return validateBook(d);
}

test('títulos sugeridos saem só do texto da pessoa', () => {
  const t = sugerirTitulosDoLivro(livro());
  assert.equal(t[0], 'A Mente Controlada');
  assert.ok(t.includes('Culpa e medo') || t.includes('Medo e culpa'), JSON.stringify(t));
  assert.ok(t.includes('O medo nasce cedo'));
  assert.ok(t.length <= 3 && new Set(t).size === t.length);
  assert.deepEqual(sugerirTitulosDoLivro(validateBook(emptyBook())).length <= 1, true);
});

test('sumário lista os capítulos na ordem', () => {
  assert.equal(sumarioDoLivro(livro()), 'Capítulo 1 – A Mente Controlada\nCapítulo 2');
});

test('pedido para o Ilustrar: nome + começo do texto, até 600 letras; capítulo vazio sem nome não vai', () => {
  const p = pedidoDeImagemDoCapitulo(livro(), 0)!;
  assert.ok(p.startsWith('A Mente Controlada. O medo nasce cedo.'));
  assert.equal(pedidoDeImagemDoCapitulo(livro(), 1), null);
  assert.equal(pedidoDeImagemDoCapitulo(livro(), 9), null);
  const d = livro(); d.chapters[0].paragraphs[0].text = 'á'.repeat(2000);
  assert.equal(Array.from(pedidoDeImagemDoCapitulo(d, 0)!).length, 600);
});
