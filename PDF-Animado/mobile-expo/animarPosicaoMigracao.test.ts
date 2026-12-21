import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {migrarPosicao,caixaAntiga,validate,pose,blank,animationExample,type Timeline} from './timelineModel.ts';
import {fitAspect} from './animarEfeitos.ts';
import {buildTimelineAttachment,restoreTimeline} from './nativeTimeline.ts';
const digest=async(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const near=(a:number,b:number,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,a+' ≉ '+b);
// Animação antiga (sem marca): deslocamento grande, x=±1,5 (225 px) e y=−1,2 (−240 px) no formato de pixels.
const antiga=(aspect?:'9:16'|'16:9'):Timeline=>({duration:4000,...(aspect?{settings:{fps:30,background:'#000000',aspect}}:{}),layers:[{id:'a',name:'Título',text:'Oi',visible:true,start:0,end:4000,tracks:{x:[{time:0,value:-1.5,ease:'out'},{time:2000,value:1.5,ease:'linear'}],y:[{time:0,value:-1.2,ease:'linear'}],scale:[{time:0,value:2,ease:'linear'}]}}]});
// Deslocamento desenhado: antigo = x·150 px, y·200 px; novo (AnimationStage) = x·(largura/2), y·(altura/2) da caixa.
const pxAntigo=(p:{x:number;y:number})=>({x:p.x*150,y:p.y*200});
const pxNovo=(p:{x:number;y:number},w:number,h:number)=>({x:p.x*w/2,y:p.y*h/2});
test('animação antiga de deslocamento grande: mesma posição visual na caixa antiga antes e depois',()=>{
 for(const aspect of [undefined,'9:16','16:9'] as const){const t=antiga(aspect),m=migrarPosicao(t);validate(m);assert.equal(m.posicao,'quadro');
  const c=caixaAntiga(t),box=aspect?fitAspect(aspect,c.largura,c.altura):{width:c.largura,height:c.altura};
  for(const ms of [0,700,1000,2000,3999]){const a=pxAntigo(pose(t.layers[0],ms)),n=pxNovo(pose(m.layers[0],ms),box.width,box.height);near(n.x,a.x,1e-6);near(n.y,a.y,1e-6)}
  assert.deepEqual(m.layers[0].tracks.scale,t.layers[0].tracks.scale);assert.deepEqual(m.layers[0].tracks.x!.map(k=>[k.time,k.ease]),[[0,'out'],[2000,'linear']])}
 // 9:16 na caixa antiga 185,6×330: x=1,5 → 225 px.
 near(pxNovo(pose(migrarPosicao(antiga()).layers[0],2000),330*9/16,330).x,225);
});
test('marca de versão: não converte duas vezes; projetos novos já nascem marcados',()=>{
 const m=migrarPosicao(antiga());assert.equal(migrarPosicao(m),m);assert.deepEqual(migrarPosicao(JSON.parse(JSON.stringify(m))),JSON.parse(JSON.stringify(m)));
 assert.equal(blank().posicao,'quadro');assert.equal(animationExample().posicao,'quadro');{const b=blank();assert.equal(migrarPosicao(b),b)}
 assert.throws(()=>validate({...blank(),posicao:'px' as any}),/posição/);
 // sem chaves de posição: só ganha a marca
 const s:Timeline={duration:2000,layers:[{id:'t',name:'T',text:'x',visible:true,start:0,end:2000,tracks:{opacity:[{time:0,value:0,ease:'linear'}]}}]};assert.deepEqual(migrarPosicao(s),{...s,posicao:'quadro'});
});
test('PDF Animado: PDF exportado antes (sem marca) é convertido ao abrir; novo leva a marca e não converte de novo',async()=>{
 const read=async()=>new Uint8Array();
 const velho=await buildTimelineAttachment(antiga(),0,1,read,digest);assert.equal('positions' in velho.timeline,false);// formato que os PDFs antigos gravavam
 const loc=async()=>'file:///x';const noRead=async()=>{throw Error('sem recurso')};
 const aberto=await restoreTimeline(velho.timeline,0,1,noRead,loc,digest);assert.equal(aberto.posicao,undefined);
 const tocado=migrarPosicao(aberto);for(const ms of [0,1000,2000]){const a=pxAntigo(pose(antiga().layers[0],ms)),n=pxNovo(pose(tocado.layers[0],ms),330*9/16,330);near(n.x,a.x);near(n.y,a.y)}
 const novo=await buildTimelineAttachment(tocado,0,1,read,digest);assert.equal(novo.timeline.positions,'FRAME');
 const reaberto=await restoreTimeline(JSON.parse(JSON.stringify(novo.timeline)),0,1,noRead,loc,digest);assert.equal(reaberto.posicao,'quadro');assert.deepEqual(migrarPosicao(reaberto).layers,tocado.layers);
 await assert.rejects(restoreTimeline({...novo.timeline,positions:'PX'},0,1,noRead,loc,digest),/posição/);
});
