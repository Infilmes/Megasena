// Telão 3D realista: pedido ao motor, moldura e movimento pela descrição (qualquer assunto), recorte com profundidade
// nas fotos reais do Z-Image da prova pública (Infilmes/Megasena run 51056692309), malha deslocada (não cartão plano)
// que sai da moldura, com three de verdade (sem GPU), e mesmo tempo = mesmo quadro.
import test from 'node:test';import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import * as THREE from 'three';
import {pedidoRealista,sujeitoDaDescricao,fundoDaDescricao,animacaoDaDescricao,montarCenaRealista,mascaraDoSujeito,validarCenaRealista,texturaDaMoldura,molduraDe,COMPLEMENTO_REALISTA,type CenaRealista} from './telaoRealista.ts';
import {criarTelaoRealista,poseRealista} from './telaoRealistaCena.ts';
import {decodificarImagem,type Imagem} from './profundidadeImagem.ts';
import type {Three} from './telaoCena.ts';
const T=THREE as unknown as Three;
const lerMapaPng=(b:Uint8Array)=>{const m=decodificarImagem(b),d=new Uint8Array(m.width*m.height);for(let i=0;i<d.length;i++)d[i]=m.data[4*i];return {width:m.width,height:m.height,normal:d}};
const PASTA='../artifacts/telao-realista/fotos-z-image/';

test('moldura e movimento vêm da descrição, sem lista pronta de assuntos',()=>{
 assert.equal(fundoDaDescricao('uma pessoa de cabelo comprido colocando a mão na tela do Instagram'),'rede-social');
 assert.equal(fundoDaDescricao('um prato de macarrão escorrendo para fora da tela do celular'),'celular');
 assert.equal(fundoDaDescricao('um golden retriever pulando para fora da tela'),'telao');
 assert.equal(animacaoDaDescricao('um prato de macarrão escorrendo para fora da tela do celular'),'escorrer');
 assert.equal(animacaoDaDescricao('um golden retriever pulando para fora da tela'),'pular');
 assert.equal(animacaoDaDescricao('um peixe nadando'),'voar');
 assert.equal(animacaoDaDescricao('uma pessoa sorrindo e fazendo sinal de joinha'),'vivo');
});
test('o motor recebe só o sujeito + complemento realista (a moldura é desenhada pelo app)',()=>{
 assert.equal(sujeitoDaDescricao('um prato de macarrão escorrendo para fora da tela do celular'),'um prato de macarrão escorrendo');
 assert.equal(sujeitoDaDescricao('uma pessoa colocando a mão na tela do Instagram, sorrindo'),'uma pessoa colocando a mão, sorrindo');
 assert.equal(pedidoRealista('a dog jumping.'),'a dog jumping. '+COMPLEMENTO_REALISTA);
 assert.throws(()=>pedidoRealista('  '),/Descreva/);
 assert.ok(!/instagram|logo/i.test(COMPLEMENTO_REALISTA.replace('no logo','')));
});
test('moldura: buraco transparente (janela) e peça opaca; rede social sem marca',()=>{
 for(const f of ['rede-social','celular','telao'] as const){
  const t=texturaDaMoldura(f,9/16,320),m=molduraDe(f,9/16),px=(x:number,y:number)=>t.data[((Math.round((1-y)/2*t.height))*t.width+Math.round((x+9/16)/(2*9/16)*t.width))*4+3];
  assert.equal(px(0,(m.buraco.y0+m.buraco.y1)/2),0,f+': centro do buraco transparente');
  assert.equal(px(0,m.peca.y0+.01),255,f+': peça opaca');
  assert.equal(px(-9/16+.005,.99),255,f+': fundo opaco');
 }
});

const real=(k:string)=>{const f=PASTA+k+'-320.png',p=PASTA+k+'-prof.png';if(!existsSync(f)||!existsSync(p))return null;return {img:decodificarImagem(new Uint8Array(readFileSync(f))),mapa:lerMapaPng(new Uint8Array(readFileSync(p)))}};
test('recorte nas fotos reais do Z-Image: pessoa (camiseta branca em fundo claro fica), cachorro (chão sai), prato',(t)=>{
 const casos:[string,number,number][]=[['pessoa-joinha-v0-s1',.35,.8],['golden-v1-s1',.12,.45],['macarrao-v1-s1',.15,.55]];
 for(const [k,min,max] of casos){
  const r=real(k);if(!r){t.skip('fotos da prova não encontradas');return}
  const m=mascaraDoSujeito(r.img,r.mapa);let cob=0;for(const a of m.alfa)cob+=a>127?1:0;cob/=m.alfa.length;
  assert.ok(cob>min&&cob<max,k+': cobertura '+cob.toFixed(2));
  if(k.startsWith('golden')){let chao=0;for(let x=0;x<320;x++)chao+=m.alfa[315*320+x]>127?1:0;assert.ok(chao<40,'chão iluminado não entra no recorte ('+chao+')')}
  if(k.startsWith('pessoa')){let cam=0;for(let x=100;x<220;x++)cam+=m.alfa[300*320+x]>127?1:0;assert.ok(cam>90,'camiseta branca fica ('+cam+')')}
 }
});

function cenaDe(k:string,descricao:string){const r=real(k);return r?montarCenaRealista(descricao,r.img,r.mapa):null}
test('cena: malha com volume (relevo da profundidade), sai da moldura e volta; mesmo tempo = mesmo quadro',(t)=>{
 const pr=cenaDe('pessoa-joinha-v0-s1','uma pessoa de cabelo comprido colocando a mão na tela do Instagram, sorrindo e fazendo sinal de joinha');
 if(!pr){t.skip('fotos da prova não encontradas');return}
 validarCenaRealista(JSON.parse(JSON.stringify(pr.cena)));
 const v=criarTelaoRealista(T,pr.cena,pr.foto);
 v.atualizar(0);const ini=v.sonda();assert.equal(ini.frente,0,'começa dentro da tela');
 v.atualizar(3000);const meio=v.sonda();
 assert.ok(meio.frente>.2,'parte do sujeito à frente da moldura ('+meio.frente.toFixed(2)+')');
 assert.ok(meio.zMax-meio.zMin>.3,'volume real, não cartão plano ('+(meio.zMax-meio.zMin).toFixed(2)+')');
 const pos=(v.scene.children.find(o=>(o as THREE.Mesh).isMesh&&(o as THREE.Mesh).renderOrder===2) as THREE.Mesh).geometry.attributes.position.array.slice();
 v.atualizar(9999);v.atualizar(3000);
 assert.deepEqual((v.scene.children.find(o=>(o as THREE.Mesh).isMesh&&(o as THREE.Mesh).renderOrder===2) as THREE.Mesh).geometry.attributes.position.array.slice(),pos,'mesmo tempo, mesma malha');
 v.liberar();
});
test('pular e escorrer: o cachorro inteiro sai para a frente; os fios do macarrão passam da borda de baixo do buraco',(t)=>{
 const g=cenaDe('golden-v1-s1','um golden retriever pulando para fora da tela');if(!g){t.skip('fotos da prova não encontradas');return}
 const v=criarTelaoRealista(T,g.cena,g.foto);v.atualizar(4000);assert.equal(v.sonda().frente,1,'cachorro todo à frente da tela');v.atualizar(7700);assert.ok(v.sonda().frente<.2,'volta para dentro no fim do laço');v.liberar();
 const mc=cenaDe('macarrao-v1-s1','um prato de macarrão escorrendo para fora da tela do celular')!;
 const w=criarTelaoRealista(T,mc.cena,mc.foto);w.atualizar(6500);
 const fios=w.scene.children.filter(o=>(o as THREE.Mesh).isMesh&&(o as THREE.Mesh).renderOrder===2)[1] as THREE.Mesh;
 const a=fios.geometry.attributes.position.array as Float32Array;let ymin=Infinity;for(let i=1;i<a.length;i+=3)ymin=Math.min(ymin,a[i]);
 assert.ok(ymin<molduraDe('celular',9/16).buraco.y0,'fios passam da borda de baixo ('+ymin.toFixed(2)+')');w.liberar();
 assert.ok(poseRealista('pular',3000,8000).saiu>.9&&poseRealista('pular',100,8000).saiu===0);
});
test('validação recusa cena adulterada',()=>{
 const base:CenaRealista={versao:1,descricao:'x',fundo:'telao',animacao:'vivo',duracaoMs:8000,foto:{largura:4,altura:4},profundidade:{columns:2,rows:2,samples:'AAAAAA=='},corFundo:'#dddddd'};
 assert.throws(()=>validarCenaRealista({...base,fundo:'instagram'}),/inválida/);
 assert.throws(()=>validarCenaRealista({...base,profundidade:{columns:4,rows:4,samples:'AAAA'}}),/incompleta/);
 const foto:Imagem={width:3,height:4,data:new Uint8Array(48)};
 assert.throws(()=>criarTelaoRealista(T,validarCenaRealista({...base,profundidade:{columns:2,rows:2,samples:'AQIDBA=='}}),foto),/não confere/);
});
