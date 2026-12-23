// Movimentos do Animar: predefinições (entrar, sair, pulsar...), arrastar chaves e camadas,
// trava de camada e troca de curva entre quadros-chave. Tudo puro e determinístico:
// gera quadros-chave comuns da linha do tempo, que a prévia e o vídeo exportado leem igual.
import {properties,pose,edit,validate,type Timeline,type Layer,type Property,type Key,type Easing,type Curve} from './timelineModel.ts';

/** Fora da cena: com x/y = ±1 na borda do quadro, 1,9 tira a camada inteira de vista. */
export const FORA=1.9;
export type Estado={x:number;y:number;scale:number;rotation:number;opacity:number};
export type Direcao='esquerda'|'direita'|'cima'|'baixo';
export type Acao=
 |{tipo:'entrar';de:Direcao}
 |{tipo:'sair';para:Direcao}
 |{tipo:'aparecer'}
 |{tipo:'sumir'}
 |{tipo:'opacidade';valor:number}
 |{tipo:'girar';graus:number}
 |{tipo:'pulsar';vezes:number;forca:number}
 |{tipo:'piscar';vezes:number}
 |{tipo:'quicar';vezes:number;forca:number}
 |{tipo:'cair'}
 |{tipo:'tremer';forca:number}
 |{tipo:'balancar';vezes:number;forca:number}
 |{tipo:'flutuar';vezes:number;forca:number}
 |{tipo:'mover';x?:number;y?:number;relativo:boolean}
 |{tipo:'atravessar';de:Direcao}
 |{tipo:'escala';fator:number;de?:number}
 |{tipo:'zigue';vezes:number;para:Direcao}
 |{tipo:'circulo';vezes:number;raio:number;horario:boolean}
 |{tipo:'voltar'}
 |{tipo:'esperar'};
export type Passo={acao:Acao;dur:number;ease?:Easing;curve?:Curve};

type K={t:number;v:number;e:Easing;c?:Curve};
type Gerado={keys:Partial<Record<Property,K[]>>;fim:Estado};
const vetor=(d:Direcao)=>d==='esquerda'?{x:-1,y:0}:d==='direita'?{x:1,y:0}:d==='cima'?{x:0,y:-1}:{x:0,y:1};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));

/** Quadros-chave de uma ação em tempo relativo (0..dur) a partir do estado atual. */
export function gerar(p:Passo,s:Estado):Gerado{
 const a=p.acao,d=Math.max(1,p.dur),e=(padrao:Easing):Easing=>p.ease??padrao,c=p.curve,keys:Gerado['keys']={},fim={...s};
 const dois=(prop:Property,de:number,para:number,ease:Easing)=>{keys[prop]=[{t:0,v:de,e:ease,c},{t:d,v:para,e:'linear'}];fim[prop]=para};
 const ciclo=(prop:Property,base:number,pico:number,n:number,ease:Easing)=>{const ks:K[]=[{t:0,v:base,e:ease,c}];for(let i=0;i<n;i++){ks.push({t:d*(2*i+1)/(2*n),v:pico,e:ease,c},{t:d*(2*i+2)/(2*n),v:base,e:ease,c})}ks[ks.length-1].e='linear';keys[prop]=ks;fim[prop]=base};
 const n=(v:number)=>Math.max(1,Math.min(60,Math.round(v)));
 switch(a.tipo){
  case 'entrar':{const v=vetor(a.de);if(v.x)dois('x',s.x+v.x*FORA,s.x,e('out'));else dois('y',s.y+v.y*FORA,s.y,e('out'));if(s.opacity<.05)dois('opacity',1,1,'linear');break}
  case 'sair':{const v=vetor(a.para);if(v.x)dois('x',s.x,s.x+v.x*FORA,e('in'));else dois('y',s.y,s.y+v.y*FORA,e('in'));break}
  case 'aparecer':dois('opacity',s.opacity>.05&&s.opacity<1?0:0,s.opacity>.05?s.opacity:1,e('out'));break;
  case 'sumir':dois('opacity',s.opacity>.05?s.opacity:1,0,e('in'));break;
  case 'opacidade':dois('opacity',s.opacity,clamp(a.valor,0,1),e('inout'));break;
  case 'girar':dois('rotation',s.rotation,s.rotation+a.graus,e('inout'));break;
  case 'pulsar':ciclo('scale',s.scale,s.scale*(1+.22*a.forca),n(a.vezes),e('inout'));break;
  case 'piscar':ciclo('opacity',s.opacity>.05?s.opacity:1,0,n(a.vezes),e('linear'));break;
  case 'balancar':{const m=n(a.vezes),amp=15*a.forca,ks:K[]=[{t:0,v:s.rotation,e:e('inout'),c}];for(let i=0;i<m;i++)ks.push({t:d*(4*i+1)/(4*m),v:s.rotation+amp,e:e('inout'),c},{t:d*(4*i+3)/(4*m),v:s.rotation-amp,e:e('inout'),c});ks.push({t:d,v:s.rotation,e:'linear'});keys.rotation=ks;break}
  case 'flutuar':ciclo('y',s.y,s.y-.1*a.forca,n(a.vezes),e('inout'));break;
  case 'quicar':{const m=n(a.vezes),ks:K[]=[{t:0,v:s.y,e:'out'}];let h=.4*a.forca,w=0;const pesos=Array.from({length:m},(_,i)=>.6**i),soma=pesos.reduce((x,y)=>x+y,0);for(let i=0;i<m;i++){const span=d*pesos[i]/soma;ks.push({t:w+span/2,v:s.y-h,e:'in'},{t:w+span,v:s.y,e:'out'});w+=span;h*=.55}ks[ks.length-1].e='linear';keys.y=ks;break}
  case 'cair':keys.y=[{t:0,v:s.y-FORA,e:'in'},{t:d*.72,v:s.y,e:'out'},{t:d*.86,v:s.y-.12,e:'in'},{t:d,v:s.y,e:'linear'}];break;
  case 'tremer':{const m=Math.max(4,Math.min(60,Math.round(d/55))),amp=.045*a.forca,ks:K[]=[{t:0,v:s.x,e:'linear'}];for(let i=1;i<m;i++)ks.push({t:d*i/m,v:s.x+(i%2?amp:-amp)*(1-i/(m+1)),e:'linear'});ks.push({t:d,v:s.x,e:'linear'});keys.x=ks;break}
  case 'mover':{const x=a.x===undefined?s.x:a.relativo?s.x+a.x:a.x,y=a.y===undefined?s.y:a.relativo?s.y+a.y:a.y;if(x!==s.x)dois('x',s.x,x,e('inout'));if(y!==s.y)dois('y',s.y,y,e('inout'));break}
  case 'atravessar':{const v=vetor(a.de);if(v.x)dois('x',v.x*FORA,-v.x*FORA,e('linear'));else dois('y',v.y*FORA,-v.y*FORA,e('linear'));break}
  case 'escala':{const de=a.de===undefined?s.scale:Math.max(.02,s.scale*a.de);dois('scale',de,clamp(s.scale*a.fator,.02,20),e('inout'));break}
  case 'zigue':{const m=n(a.vezes)*2,v=vetor(a.para),ks:K[]=[],ko:K[]=[];const eixo:Property=v.x?'x':'y',outro:Property=v.x?'y':'x',base=s[eixo],b2=s[outro],passo=.9*(v.x||v.y);for(let i=0;i<=m;i++){ks.push({t:d*i/m,v:base+passo*i/m,e:'linear'});ko.push({t:d*i/m,v:i===0||i===m?b2:b2+(i%2?-.15:.15),e:'linear'})}keys[eixo]=ks;keys[outro]=ko;fim[eixo]=base+passo;break}
  case 'circulo':{const m=n(a.vezes)*16,r=a.raio,sinal=a.horario?1:-1,kx:K[]=[],ky:K[]=[];for(let i=0;i<=m;i++){const th=2*Math.PI*i/16;kx.push({t:d*i/m,v:s.x+sinal*r*Math.sin(th),e:'linear'});ky.push({t:d*i/m,v:s.y-r+r*Math.cos(th),e:'linear'})}keys.x=kx;keys.y=ky;break}
  case 'voltar':{if(s.x!==0)dois('x',s.x,0,e('inout'));if(s.y!==0)dois('y',s.y,0,e('inout'));if(s.scale!==1)dois('scale',s.scale,1,e('inout'));const r=Math.round(s.rotation/360)*360;if(s.rotation!==r)dois('rotation',s.rotation,r,e('inout'));if(s.opacity<1)dois('opacity',s.opacity,1,e('inout'));break}
  case 'esperar':break;
 }
 return {keys,fim};
}

export function exigirLivre(l:Layer|undefined){if(!l)throw Error('Selecione uma camada.');if(l.locked)throw Error('A camada "'+l.name+'" está travada. Toque em Destravar para editar.');return l}

/** Aplica grupos de passos em sequência; passos do mesmo grupo correm ao mesmo tempo.
 *  `inicios` (opcional) fixa o início absoluto de cada grupo; sem ele o grupo começa quando o anterior termina. */
export function aplicarPassos(t:Timeline,id:string,grupos:Passo[][],inicio:number,inicios?:(number|undefined)[]):{timeline:Timeline;inicio:number;fim:number;comprimido:boolean}{
 const l=exigirLivre(t.layers.find(x=>x.id===id));if(!grupos.length)throw Error('Nenhum movimento para aplicar.');
 const ini=Math.round(clamp(inicio,l.start,l.end-1)),espaco=l.end-ini;if(espaco<100)throw Error('Falta tempo na camada depois do cursor.');
 const durs=grupos.map(g=>Math.max(...g.map(p=>p.dur)));const total=durs.reduce((a,b)=>a+b,0);const livres=inicios?inicios.every(x=>x===undefined):true;
 const fator=livres&&total>espaco?espaco/total:1;
 let s:Estado=(({x,y,scale,rotation,opacity})=>({x,y,scale,rotation,opacity}))(pose(l,ini)),cursor=ini,primeiro=Infinity,ultimo=-Infinity;
 const novas:Partial<Record<Property,Map<number,Key>>>={},faixas:Partial<Record<Property,[number,number]>>={};
 grupos.forEach((g,gi)=>{const dur=Math.max(1,Math.round(durs[gi]*fator)),fixo=inicios?.[gi];let t0=fixo===undefined?cursor:Math.round(clamp(fixo,l.start,l.end-1));if(t0+dur>l.end)t0=Math.max(l.start,l.end-dur);
  const fim={...s};
  for(const p of g){const pd=Math.max(1,Math.round(p.dur*fator*Math.min(1,dur/Math.max(1,Math.round(durs[gi]*fator))))),r=gerar({...p,dur:Math.min(pd,l.end-t0)},s);
   for(const prop of properties){const ks=r.keys[prop];if(!ks)continue;fim[prop]=r.fim[prop];const m=novas[prop]??(novas[prop]=new Map());let a=Infinity,b=-Infinity;
    for(const k of ks){const tt=Math.round(clamp(t0+k.t,l.start,l.end));const v=prop==='scale'?Math.max(.02,k.v):prop==='opacity'?clamp(k.v,0,1):k.v;m.set(tt,{time:tt,value:Math.round(v*10000)/10000,ease:k.e,...(k.c?{curve:k.c}:{})});a=Math.min(a,tt);b=Math.max(b,tt)}
    const f=faixas[prop];faixas[prop]=f?[Math.min(f[0],a),Math.max(f[1],b)]:[a,b]}}
  s=fim;primeiro=Math.min(primeiro,t0);ultimo=Math.max(ultimo,t0+dur);cursor=t0+dur});
 const timeline=edit(t,id,x=>({...x,tracks:{...x.tracks,...Object.fromEntries(properties.filter(p=>novas[p]).map(p=>{const [a,b]=faixas[p]!;return [p,[...(x.tracks[p]??[]).filter(k=>k.time<a||k.time>b),...novas[p]!.values()].sort((u,v)=>u.time-v.time)]}))}}));
 return {timeline,inicio:primeiro===Infinity?ini:primeiro,fim:ultimo===-Infinity?ini:Math.min(l.end,ultimo),comprimido:fator<1};
}

/** Predefinições de movimento dos botões do Animar (começam no cursor). */
export const predefinicoes={
 'Entrar pela esquerda':{acao:{tipo:'entrar',de:'esquerda'},dur:900},
 'Entrar pela direita':{acao:{tipo:'entrar',de:'direita'},dur:900},
 'Entrar por cima':{acao:{tipo:'entrar',de:'cima'},dur:900},
 'Entrar por baixo':{acao:{tipo:'entrar',de:'baixo'},dur:900},
 'Sair pela direita':{acao:{tipo:'sair',para:'direita'},dur:900},
 'Sair pela esquerda':{acao:{tipo:'sair',para:'esquerda'},dur:900},
 'Sair por cima':{acao:{tipo:'sair',para:'cima'},dur:900},
 'Sair por baixo':{acao:{tipo:'sair',para:'baixo'},dur:900},
 'Aparecer':{acao:{tipo:'aparecer'},dur:800},
 'Desaparecer':{acao:{tipo:'sumir'},dur:800},
 'Pulsar':{acao:{tipo:'pulsar',vezes:3,forca:1},dur:1500},
 'Piscar':{acao:{tipo:'piscar',vezes:3},dur:900},
 'Quicar':{acao:{tipo:'quicar',vezes:3,forca:1},dur:1400},
 'Cair':{acao:{tipo:'cair'},dur:1100},
 'Tremer':{acao:{tipo:'tremer',forca:1},dur:600},
 'Balançar':{acao:{tipo:'balancar',vezes:2,forca:1},dur:1400},
 'Flutuar':{acao:{tipo:'flutuar',vezes:2,forca:1},dur:2800},
 'Girar 360°':{acao:{tipo:'girar',graus:360},dur:1000},
 'Zoom de entrada':{acao:{tipo:'escala',fator:1,de:.05},dur:800},
 'Zoom de saída':{acao:{tipo:'escala',fator:.02},dur:800},
 'Crescer':{acao:{tipo:'escala',fator:1.5},dur:800},
 'Diminuir':{acao:{tipo:'escala',fator:.6},dur:800},
} satisfies Record<string,Passo>;
export type Predefinicao=keyof typeof predefinicoes;
export const nomesPredefinicoes=Object.keys(predefinicoes) as Predefinicao[];
/** Predefinições de saída terminam no fim da camada quando o cursor está perto do fim. */
export function aplicarPredefinicao(t:Timeline,id:string,nome:Predefinicao,inicio:number,dur?:number){const p=predefinicoes[nome];return aplicarPassos(t,id,[[{...p,dur:dur??p.dur}]],inicio).timeline}

/** Curvas de easing com nome (Bézier dentro de 0..1, aceitas pela linha do tempo e pelo vídeo). */
export const curvasProntas:{nome:string;ease:Easing;curve?:Curve}[]=[
 {nome:'Linear',ease:'linear'},{nome:'Acelerando (ease in)',ease:'in'},{nome:'Freando (ease out)',ease:'out'},{nome:'Suave (ease in out)',ease:'inout'},
 {nome:'Suave padrão',ease:'linear',curve:[.25,.1,.25,1]},{nome:'Arrancada',ease:'linear',curve:[0,0,.2,1]},{nome:'Chegada lenta',ease:'linear',curve:[.05,.7,.1,1]},
 {nome:'Partida lenta',ease:'linear',curve:[.7,0,.84,0]},{nome:'Exponencial',ease:'linear',curve:[.87,0,.13,1]},
];
/** Troca a curva do trecho que começa na chave `time` (até a próxima chave) sem mudar o valor. */
export function mudarCurva(t:Timeline,id:string,prop:Property|'todas',time:number,ease:Easing,curve?:Curve){
 const l=exigirLivre(t.layers.find(x=>x.id===id)),props=prop==='todas'?[...properties]:[prop];
 if(!props.some(p=>(l.tracks[p]??[]).some(k=>k.time===time)))throw Error('Não há quadro-chave no cursor. Leve o cursor até uma chave (◆).');
 return edit(t,id,x=>({...x,tracks:{...x.tracks,...Object.fromEntries(props.filter(p=>x.tracks[p]).map(p=>[p,x.tracks[p]!.map(k=>{if(k.time!==time)return k;const {curve:_c,...sem}=k;return curve?{...sem,ease,curve}:{...sem,ease}})]))}}));
}
/** Arrasta todas as chaves de um instante da camada para outro instante (dentro da camada). */
export function moverChave(t:Timeline,id:string,de:number,para:number){
 const l=exigirLivre(t.layers.find(x=>x.id===id));para=Math.round(clamp(para,l.start,l.end));if(para===de)return t;
 if(!properties.some(p=>(l.tracks[p]??[]).some(k=>k.time===de)))throw Error('Quadro-chave não encontrado.');
 for(const p of properties){const ks=l.tracks[p]??[];if(ks.some(k=>k.time===de)&&ks.some(k=>k.time===para))throw Error('Já existe quadro-chave em '+(para/1000).toFixed(2)+' s.')}
 return edit(t,id,x=>({...x,tracks:Object.fromEntries(properties.filter(p=>x.tracks[p]).map(p=>[p,x.tracks[p]!.map(k=>k.time===de?{...k,time:para}:k).sort((a,b)=>a.time-b.time)]))}));
}
/** Arrasta a barra da camada no tempo: início, fim e chaves andam juntos. */
export function moverCamada(t:Timeline,id:string,delta:number){
 const l=exigirLivre(t.layers.find(x=>x.id===id)),dd=Math.round(clamp(delta,-l.start,t.duration-l.end));if(!dd)return t;
 return edit(t,id,x=>({...x,start:x.start+dd,end:x.end+dd,tracks:Object.fromEntries(properties.filter(p=>x.tracks[p]).map(p=>[p,x.tracks[p]!.map(k=>({...k,time:clamp(k.time+dd,0,t.duration)}))]))}));
}
/** Arrasta a borda da camada (aparece / some). */
export function moverBorda(t:Timeline,id:string,borda:'inicio'|'fim',time:number){
 const l=exigirLivre(t.layers.find(x=>x.id===id));time=Math.round(time);
 return borda==='inicio'?edit(t,id,x=>({...x,start:clamp(time,0,l.end-1)})):edit(t,id,x=>({...x,end:clamp(time,l.start+1,t.duration)}));
}
export function alternarTrava(t:Timeline,id:string){const l=t.layers.find(x=>x.id===id);if(!l)throw Error('Camada ausente');return validate({...t,layers:t.layers.map(x=>x.id!==id?x:x.locked?(({locked:_l,...r})=>r)(x):{...x,locked:true})})}
export function apagarCamada(t:Timeline,id:string){exigirLivre(t.layers.find(x=>x.id===id));return validate({...t,layers:t.layers.filter(l=>l.id!==id)})}
/** Ordem de empilhamento: o último da lista fica na frente. delta +1 = para a frente. */
export function trazerFrente(t:Timeline,id:string,delta:1|-1){const a=[...t.layers],i=a.findIndex(l=>l.id===id);if(i<0)throw Error('Camada ausente');const j=clamp(i+delta,0,a.length-1);if(i===j)return t;[a[i],a[j]]=[a[j],a[i]];return validate({...t,layers:a})}
/** Propriedades que uma ação anima (para não juntar duas ações na mesma propriedade ao mesmo tempo). */
export function propsDe(a:Acao):Property[]{if(a.tipo==='esperar')return [...properties];return Object.keys(gerar({acao:a,dur:1000},{x:.137,y:.137,scale:1.37,rotation:13,opacity:.5}).keys) as Property[]}
/** Divide passos simultâneos que disputam a mesma propriedade em grupos sucessivos, na ordem dada. */
export function separarConflitos(passos:Passo[]):Passo[][]{const out:Passo[][]=[];for(const p of passos){const ps=propsDe(p.acao),g=out[out.length-1];if(g&&!g.some(q=>propsDe(q.acao).some(x=>ps.includes(x))))g.push(p);else out.push([p])}return out}
/** Arrastar pela alça ⋮⋮ na lista de camadas: a lista mostra a camada da frente no topo (ordem inversa de `layers`).
 * `passos` > 0 = arrastou para baixo (vai para trás); < 0 = para cima (vem para a frente). */
export function arrastarNaLista(t:Timeline,id:string,passos:number){const a=[...t.layers],i=a.findIndex(l=>l.id===id);if(i<0)throw Error('Camada ausente');const j=clamp(i-Math.round(passos),0,a.length-1);if(i===j)return t;const [l]=a.splice(i,1);a.splice(j,0,l);return validate({...t,layers:a})}
/** Volume da prévia (0..1): multiplica o volume de cada faixa só na prévia; o projeto e o vídeo exportado ficam como estão. */
export function volumePrevia(t:Timeline,volume:number){const v=clamp(Number.isFinite(volume)?volume:1,0,1);return v===1||!t.media?.length?t:{...t,media:t.media.map(c=>({...c,volume:Math.round(c.volume*v*1000)/1000}))}}
