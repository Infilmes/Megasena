import test from 'node:test';import assert from 'node:assert/strict';
import {formatoDoItem,tipoDoItem,tituloDoItem,rotuloVelocidade,interpretarPedido} from './mediaStudioModel.ts';
const lib=[{name:'Capítulo 1 - A Verdade Oculta.mp4',kind:'video' as const},{name:'Introdução - Narração.mp3',kind:'audio' as const},{name:'amostra-fala.mp4',kind:'video' as const}];
test('formato visível vem do arquivo guardado ou do nome original',()=>{
 assert.equal(formatoDoItem('00000000-0000-4000-8000-000000000001.mp4','x.mp4'),'MP4');
 assert.equal(formatoDoItem('id.mp3','voz.mp3'),'MP3');
 assert.equal(formatoDoItem('id.bin','gravacao.MOV'),'MOV');
 assert.equal(formatoDoItem('id.bin','sem-extensao'),'Arquivo');
 assert.equal(tipoDoItem('audio'),'Áudio');assert.equal(tipoDoItem('video'),'Vídeo');
 assert.equal(tituloDoItem('Estudo de Caso.mp4'),'Estudo de Caso');
 assert.equal(rotuloVelocidade(1),'1,0x');assert.equal(rotuloVelocidade(1.25),'1,25x');assert.equal(rotuloVelocidade(.5),'0,5x');
});
test('pedido do Estúdio abre o item pelo nome, sem acento nem diferença de maiúsculas',()=>{
 const r=interpretarPedido('toque a introducao narracao',lib);assert.equal(r.indice,1);assert.equal(r.legenda,false);
 assert.equal(interpretarPedido('Verdade oculta',lib).indice,0);
});
test('pedido de legenda escolhe vídeo e liga a legenda pela fala; áudio nunca recebe legenda',()=>{
 const r=interpretarPedido('gere a legenda pela fala da amostra fala',lib);assert.equal(r.indice,2);assert.equal(r.legenda,true);
 assert.equal(interpretarPedido('legenda',lib).indice,0);
 const a=interpretarPedido('legenda da introdução',lib);assert.equal(a.indice,1);assert.equal(a.legenda,false);
});
test('pedido sem item correspondente ou com biblioteca vazia não abre nada e explica',()=>{
 const r=interpretarPedido('toque meu podcast de culinária',lib);assert.equal(r.indice,-1);assert.match(r.mensagem,/Nenhum item/);
 assert.match(interpretarPedido('toque algo',[]).mensagem,/biblioteca está vazia/);
 assert.equal(interpretarPedido('ouvir música',lib).indice,1);
});
