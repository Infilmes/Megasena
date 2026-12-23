import test from 'node:test';import assert from 'node:assert/strict';
import {blank,validate,pose,put,ease,curve,evaluate,type Timeline} from './timelineModel.ts';
import {aplicarPredefinicao,nomesPredefinicoes,mudarCurva,moverChave,moverCamada,moverBorda,alternarTrava,apagarCamada,trazerFrente,curvasProntas,FORA} from './animarMovimentos.ts';
import {interpretarMovimento,iaMotion,camadaCitada,textoEntreAspas,exemplosIAMotion} from './animarIAMotion.ts';
import {alvoDoToque} from './timelineArrasto.ts';

const base=():Timeline=>({...blank(),layers:[{id:'a',name:'Título',text:'Oi',visible:true,start:0,end:10000,tracks:{}},{id:'b',name:'Logo',text:'',visible:true,start:0,end:10000,tracks:{}}]});
const near=(a:number,b:number,e=1e-3)=>assert.ok(Math.abs(a-b)<=e,a+' ≉ '+b);

test('easing: extremos fixos, monotônico, in < linear < out no meio, Bézier aproxima a curva',()=>{
 for(const e of ['linear','in','out','inout'] as const){near(ease(0,e),0);near(ease(1,e),1);let prev=-1;for(let i=0;i<=50;i++){const v=ease(i/50,e);assert.ok(v>=prev-1e-12);prev=v}}
 assert.ok(ease(.5,'in')<.5&&ease(.5,'out')>.5);near(ease(.5,'inout'),.5);
 near(curve(.5,[0,0,1,1]),.5,1e-4);assert.ok(curve(.2,[0,0,.2,1])>.4);assert.ok(curve(.2,[.7,0,.84,0])<.05);
});
test('interpolação entre quadros-chave usa a curva da chave da esquerda',()=>{
 const keys=[{time:0,value:0,ease:'in' as const},{time:1000,value:10,ease:'linear' as const},{time:2000,value:0,ease:'out' as const}];
 near(evaluate(keys,500,0),10*ease(.5,'in'));near(evaluate(keys,1500,0),5);near(evaluate(keys,-5,0),0);near(evaluate(keys,5000,0),0);
 let t=put(base(),'a','x',{time:0,value:0,ease:'linear'});t=put(t,'a','x',{time:1000,value:1,ease:'linear'});
 near(pose(t.layers[0],250).x,.25);t=mudarCurva(t,'a','x',0,'linear',[.7,0,.84,0]);assert.ok(pose(t.layers[0],250).x<.05);
 t=mudarCurva(t,'a','x',0,'out');assert.equal(t.layers[0].tracks.x![0].curve,undefined);near(pose(t.layers[0],500).x,ease(.5,'out'));
 assert.throws(()=>mudarCurva(t,'a','x',300,'in'),/quadro-chave no cursor/);
 for(const c of curvasProntas)assert.doesNotThrow(()=>validate(mudarCurva(t,'a','todas',0,c.ease,c.curve)));
});
test('todas as predefinições geram quadros válidos que mudam a pose e cabem na camada',()=>{
 for(const n of nomesPredefinicoes){const t=aplicarPredefinicao(base(),'a',n,2000),l=t.layers[0];validate(JSON.parse(JSON.stringify(t)));
  const ks=Object.values(l.tracks).flat();assert.ok(ks.length>=2,n);assert.ok(ks.every(k=>k!.time>=2000&&k!.time<=10000),n);
  const amostras=Array.from({length:40},(_,i)=>JSON.stringify(pose(l,2000+i*50)));assert.ok(new Set(amostras).size>1,n+' não se mexe')}
 const e=aplicarPredefinicao(base(),'a','Entrar pela esquerda',0);near(pose(e.layers[0],0).x,-FORA);near(pose(e.layers[0],900).x,0);
 const sa=aplicarPredefinicao(base(),'a','Sair por cima',1000);near(pose(sa.layers[0],1900).y,-FORA);
 const d=aplicarPredefinicao(base(),'a','Desaparecer',0);near(pose(d.layers[0],800).opacity,0);
 const p=aplicarPredefinicao(base(),'a','Pulsar',0);assert.ok(Math.max(...Array.from({length:30},(_,i)=>pose(p.layers[0],i*50).scale))>1.15);near(pose(p.layers[0],1500).scale,1);
 // perto do fim da camada o movimento é comprimido para caber
 const fim=aplicarPredefinicao(base(),'a','Quicar',9500);assert.ok(Object.values(fim.layers[0].tracks).flat().every(k=>k!.time<=10000));
});
test('camadas: ordenar, travar bloqueia edição, apagar respeita trava',()=>{
 let t=trazerFrente(base(),'a',1);assert.deepEqual(t.layers.map(l=>l.id),['b','a']);t=trazerFrente(t,'a',1);assert.deepEqual(t.layers.map(l=>l.id),['b','a']);
 t=alternarTrava(t,'a');assert.equal(t.layers[1].locked,true);assert.deepEqual(validate(JSON.parse(JSON.stringify(t))),t);
 assert.throws(()=>aplicarPredefinicao(t,'a','Pulsar',0),/travada/);assert.throws(()=>apagarCamada(t,'a'),/travada/);assert.throws(()=>iaMotion(t,'a','gira',0),/travada/);
 t=alternarTrava(t,'a');assert.equal('locked' in t.layers[1],false);t=apagarCamada(t,'a');assert.deepEqual(t.layers.map(l=>l.id),['b']);
 assert.throws(()=>validate({...base(),layers:[{...base().layers[0],locked:'sim' as any}]}),/Trava/);
});
test('arrastar: chave, barra da camada e bordas',()=>{
 let t=aplicarPredefinicao(base(),'a','Aparecer',1000);t=moverChave(t,'a',1000,1500);assert.deepEqual(t.layers[0].tracks.opacity!.map(k=>k.time),[1500,1800]);
 assert.throws(()=>moverChave(t,'a',1500,1800),/Já existe/);
 t=moverCamada(t,'a',-500);assert.equal(t.layers[0].start,0);assert.equal(t.layers[0].end,10000);// já encostado: não sai do projeto
 t=moverBorda(t,'a','fim',6000);t=moverCamada(t,'a',2000);assert.deepEqual([t.layers[0].start,t.layers[0].end],[2000,8000]);assert.deepEqual(t.layers[0].tracks.opacity!.map(k=>k.time),[3500,3800]);
 t=moverBorda(t,'a','inicio',9000);assert.equal(t.layers[0].start,7999);
 const row={start:.2,end:.8,keys:[3500]};assert.deepEqual(alvoDoToque(row,35+3,100,10000),{tipo:'chave',tempo:3500});
 assert.equal(alvoDoToque(row,20,100,10000).tipo,'inicio');assert.equal(alvoDoToque(row,80,100,10000).tipo,'fim');assert.equal(alvoDoToque(row,60,100,10000).tipo,'barra');assert.equal(alvoDoToque(row,95,100,10000).tipo,'cursor');assert.equal(alvoDoToque(row,60,100,10000,true).tipo,'cursor');
});

const tipos=(p:string)=>interpretarMovimento(p,8000,0,10000).grupos.map(g=>g.map(x=>x.acao.tipo).join('+'));
test('IA Motion entende pedidos variados em português',()=>{
 const casos:[string,string[]][]=[
  ['entra pela esquerda, pulsa duas vezes e sai pela direita',['entrar','pulsar','sair']],
  ['cai de cima quicando e depois gira 90 graus devagar',['cair','quicar','girar']],
  ['aparece aos poucos em 2 segundos enquanto cresce do nada',['aparecer+escala']],
  ['vai para o canto superior direito e fica menor',['mover','escala']],
  ['treme forte e some no final',['tremer','sumir']],
  ['Gira duas vezes no sentido anti-horário',['girar']],
  ['faz um zigue-zague para a direita',['zigue']],
  ['dá uma volta em círculo bem devagar',['circulo']],
  ['pisca 4 vezes rápido',['piscar']],
  ['balança de leve',['balancar']],
  ['dança',['balancar']],
  ['aumenta para o dobro em 1,5 segundos e depois volta ao normal',['escala','voltar']],
  ['fica meio transparente',['opacidade']],
  ['atravessa a tela da direita para a esquerda',['atravessar']],
  ['cresce e gira ao mesmo tempo',['escala+girar']],
  ['espera 2 segundos e depois desaparece',['esperar','sumir']],
  ['O TÍTULO SURGE PELA DIREITA GIRANDO RAPIDAMENTE',['entrar+girar']],
  ['sobe',['mover']],['desliza para a esquerda',['mover']],['flutua sem parar',['flutuar']],['vibra',['tremer']],['pula 2 vezes',['quicar']],
 ];
 for(const [p,esp] of casos)assert.deepEqual(tipos(p),esp,p);
 const sd=interpretarMovimento('sobe e desce três vezes',8000).grupos.map(g=>g[0].acao.tipo);assert.equal(sd.length,6);
 for(const x of exemplosIAMotion)assert.doesNotThrow(()=>interpretarMovimento(x,8000),x);
 assert.throws(()=>interpretarMovimento('blablabla',8000),/Não reconheci/);assert.throws(()=>interpretarMovimento('   ',8000),/Descreva/);
});
test('IA Motion respeita números, graus, durações, velocidade e sentido',()=>{
 const g=(p:string)=>interpretarMovimento(p,8000,0,10000).grupos;
 const gi=g('gira 90 graus')[0][0];assert.deepEqual(gi.acao,{tipo:'girar',graus:90});
 assert.equal((g('gira duas vezes no sentido anti-horario')[0][0].acao as any).graus,-720);
 assert.equal((g('gira meia volta')[0][0].acao as any).graus,180);
 assert.equal(g('aparece em 3 segundos')[0][0].dur,3000);assert.equal(g('some em meio segundo')[0][0].dur,500);assert.equal(g('gira em 1,5 segundos')[0][0].dur,1500);assert.equal(g('gira em 250 ms')[0][0].dur,250);
 assert.ok(g('gira rapido')[0][0].dur<g('gira')[0][0].dur&&g('gira devagar')[0][0].dur>g('gira')[0][0].dur);
 assert.equal((g('pulsa 5 vezes')[0][0].acao as any).vezes,5);assert.equal((g('cresce para o triplo')[0][0].acao as any).fator,3);assert.equal((g('diminui pela metade')[0][0].acao as any).fator,.5);
 assert.equal(g('gira suavemente')[0][0].ease,'inout');assert.equal(g('desliza para a direita acelerando')[0][0].ease,'in');
 const flu=g('flutua sem parar')[0][0];assert.ok(flu.dur>6000&&flu.dur<=8000);
 const pl=interpretarMovimento('a partir de 3 segundos gira e no final some',8000,0,10000);assert.equal(pl.inicios[0],3000);assert.equal(pl.inicios[1],9200);
 const solto=interpretarMovimento('gira, devagar',8000);assert.equal(solto.grupos.length,1);assert.ok(solto.grupos[0][0].dur>1000);
 assert.deepEqual(interpretarMovimento('gira e faz xyz qwe',8000).naoEntendido,['faz xyz qwe']);
});
test('IA Motion grava quadros-chave reais que a prévia/vídeo leem (pose)',()=>{
 const r=iaMotion(base(),'a','entra pela esquerda, pulsa duas vezes e sai pela direita',0),l=r.timeline.layers[0];validate(JSON.parse(JSON.stringify(r.timeline)));
 near(pose(l,0).x,-FORA);near(pose(l,900).x,0);assert.ok(Math.max(...Array.from({length:20},(_,i)=>pose(l,900+i*50).scale))>1.1);near(pose(l,9999).x,FORA);
 const c=iaMotion(base(),'a','cresce e gira ao mesmo tempo',1000).timeline.layers[0];assert.ok(pose(c,1400).scale>1&&pose(c,1400).rotation>0);near(pose(c,2000).rotation,360);
 // pedido longo demais é comprimido para caber na camada
 const t=base();t.layers[0]={...t.layers[0],end:2000};const k=iaMotion(t,'a','gira 3 vezes devagar e depois pulsa 5 vezes',0);assert.equal(k.comprimido,true);assert.ok(Object.values(k.timeline.layers[0].tracks).flat().every(x=>x!.time<=2000));
 // começa do cursor, mantendo chaves anteriores fora do trecho
 let q=put(base(),'a','x',{time:500,value:.3,ease:'linear'});q=iaMotion(q,'a','sobe',3000).timeline;assert.equal(q.layers[0].tracks.x![0].time,500);near(pose(q.layers[0],3900).y,-.6);near(pose(q.layers[0],3900).x,.3);
 assert.equal(camadaCitada(base(),'o logo gira')?.id,'b');assert.equal(camadaCitada(base(),'gira'),undefined);assert.equal(textoEntreAspas('o texto "Promoção" entra'),'Promoção');
});
test('alça ⋮⋮: arrastar na lista muda a ordem de frente/trás; volume da prévia não muda o projeto',async()=>{
 const {arrastarNaLista,volumePrevia}=await import('./animarMovimentos.ts');
 const t=validate({...base(),layers:[...base().layers,{id:'c',name:'Fundo',text:'x',visible:true,start:0,end:10000,tracks:{}}]});
 // lista (topo=frente): c, b, a. Arrastar "c" 2 linhas para baixo leva para trás de todas.
 assert.deepEqual(arrastarNaLista(t,'c',2).layers.map(l=>l.id),['c','a','b']);
 assert.deepEqual(arrastarNaLista(t,'a',-1).layers.map(l=>l.id),['b','a','c']);
 assert.deepEqual(arrastarNaLista(t,'a',-9).layers.map(l=>l.id),['b','c','a']);
 assert.equal(arrastarNaLista(t,'b',0),t);assert.throws(()=>arrastarNaLista(t,'z',1),/ausente/);
 const m={...t,media:[{id:'m',title:'som',kind:'SOUNDTRACK' as const,localPath:'file:///a.wav',startMs:0,sourceDurationMs:1000,sourceInMs:0,sourceOutMs:1000,volume:.8,muted:false}]};
 assert.equal(volumePrevia(m,.5).media![0].volume,.4);assert.equal(m.media[0].volume,.8);assert.equal(volumePrevia(m,1),m);assert.equal(volumePrevia(m,7),m);assert.equal(volumePrevia(m,-1).media![0].volume,0);
});
