import test from 'node:test';
import assert from 'node:assert/strict';
import {tipoDoArquivo, podeSalvarEmFotos, nomeSeguro, nomeLivre, acoesPara, blocosDeCopia} from './compartilharLogica.ts';

test('tipo certo para e-book, PDF, imagens, OBJ, áudio e vídeo', () => {
  assert.equal(tipoDoArquivo('livro.pdf').uti, 'com.adobe.pdf');
  assert.equal(tipoDoArquivo('capa.JPG').mime, 'image/jpeg');
  assert.equal(tipoDoArquivo('cena.obj').mime, 'model/obj');
  assert.equal(tipoDoArquivo('voz.m4a').uti, 'com.apple.m4a-audio');
  assert.equal(tipoDoArquivo('filme.mov').mime, 'video/quicktime');
  assert.equal(tipoDoArquivo('sem-extensao').mime, 'application/octet-stream');
});

test('Salvar em Fotos só aparece para imagem e vídeo', () => {
  assert.deepEqual(acoesPara('foto.png'), ['compartilhar', 'arquivos', 'fotos']);
  assert.deepEqual(acoesPara('filme.mp4'), ['compartilhar', 'arquivos', 'fotos']);
  assert.deepEqual(acoesPara('livro.pdf'), ['compartilhar', 'arquivos']);
  assert.deepEqual(acoesPara('musica.mp3'), ['compartilhar', 'arquivos']);
  assert.equal(podeSalvarEmFotos('modelo.obj'), false);
});

test('nome do arquivo que sai do app é limpo e mantém a extensão', () => {
  assert.equal(nomeSeguro('Meu Livro: parte 1/2', 'pdf'), 'Meu Livro parte 1 2.pdf');
  assert.equal(nomeSeguro('  ', 'pdf'), 'PDF Animado.pdf');
  assert.equal(nomeSeguro('../segredo', 'pdf'), 'segredo.pdf');
  assert.equal(nomeSeguro('música.MP3', 'mp3'), 'música.mp3');
  assert.equal(nomeSeguro('a'.repeat(300), 'pdf').length, 120);
  assert.throws(() => nomeSeguro('x', '../pdf'));
});

test('nunca sobrescreve arquivo com o mesmo nome na pasta escolhida', () => {
  assert.equal(nomeLivre('Livro.pdf', ['outro.pdf']), 'Livro.pdf');
  assert.equal(nomeLivre('Livro.pdf', ['livro.pdf', 'Livro (2).pdf']), 'Livro (3).pdf');
});

test('cópia em blocos cobre o arquivo inteiro sem sobra', () => {
  const b = blocosDeCopia(10_500_000);
  assert.equal(b.length, 3);
  assert.equal(b.reduce((a, x) => a + x.tamanho, 0), 10_500_000);
  assert.deepEqual(blocosDeCopia(0), []);
  assert.throws(() => blocosDeCopia(-1));
});
