import test from 'node:test';
import assert from 'node:assert/strict';
import {pecasDaDescricao,montarCena,resumoPecas} from './cenaDescricao.ts';
import {blankScene,validateScene} from './sceneModel.ts';
test('lê formas, quantidade e cor em português',()=>{
 const p=pecasDaDescricao('Uma bola vermelha sobre um chão e dois cubos azuis');
 assert.deepEqual(p.map(x=>x.forma),['sphere','plane','cube','cube']);
 assert.equal(p[0].cor,'#d62828');assert.equal(p[2].nomeCor,'azul');assert.equal(p[1].nomeCor,null);
 assert.equal(resumoPecas(p),'1 esfera vermelha, 1 chão, 2 cubo azul');
 assert.deepEqual(pecasDaDescricao('3 cilindros dourados').map(x=>x.cor),['#d4a017','#d4a017','#d4a017']);
 assert.equal(pecasDaDescricao('um castelo mágico ao pôr do sol').length,0);
 assert.equal(pecasDaDescricao('cem cubos '.repeat(20)).length<=32,true);
});
test('monta a cena válida, lado a lado, com chão embaixo',()=>{
 let n=0;const r=montarCena(blankScene(),pecasDaDescricao('uma esfera verde, um cone amarelo e um piso'),()=>'o'+(n++));
 assert.equal(r.postas,3);validateScene(r.cena);
 const [esfera,cone,piso]=r.cena.objects;assert.equal(esfera.color,'#16a34a');assert.equal(cone.shape,'cone');
 assert.ok(esfera.position[0]<0&&cone.position[0]>0);assert.equal(piso.position[1],-1);assert.equal(esfera.name,'esfera verde');
});
