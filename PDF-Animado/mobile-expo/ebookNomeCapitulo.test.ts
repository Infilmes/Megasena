import test from 'node:test';
import assert from 'node:assert/strict';
import {nomeEmEdicao,tituloComNome} from './ebookTela.ts';
test('digitar A Chegada letra a letra mantém o espaço',()=>{
  let t='Capítulo 2';
  for(const ch of 'A Chegada'){const v=nomeEmEdicao(t)+ch;t=tituloComNome(t,1,v)}
  assert.equal(t,'Capítulo 2 – A Chegada');assert.equal(nomeEmEdicao(t),'A Chegada');
  assert.equal(nomeEmEdicao('Capítulo 3'),'');assert.equal(nomeEmEdicao('Capítulo 1 – O Controle'),'O Controle');
});
