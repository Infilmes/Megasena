import test from 'node:test';import assert from 'node:assert/strict';import {lerPedido,pedidoVazio} from './videoIALogica.ts';
test('pedido de vídeo com IA volta igual e ignora valores inválidos',()=>{const p={...pedidoVazio(),texto:'um farol',duracao:60 as const,proporcao:'1:1' as const,qualidade:'1080p' as const,imagem:'file:///a.png'};
 assert.deepEqual(lerPedido(JSON.stringify(p)),p);assert.deepEqual(lerPedido(null),pedidoVazio());assert.deepEqual(lerPedido('{quebrado'),pedidoVazio());
 assert.deepEqual(lerPedido(JSON.stringify({...p,duracao:90,proporcao:'2:1',imagem:'http://x/y.png'})),{...p,duracao:10,proporcao:'9:16',imagem:null})});
