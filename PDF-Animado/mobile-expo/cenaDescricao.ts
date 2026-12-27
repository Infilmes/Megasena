// Pedido do Estúdio para o Criar em 3D: "uma bola vermelha sobre um chão e dois cubos azuis".
// Regras locais em português (sem internet, sem IA): acha formas, quantidades e cores e monta a cena.
// O que não for forma conhecida não vira nada inventado; a tela oferece também "Virar texto 3D".
import {addSceneObject,editSceneObject,MAX_SCENE_OBJECTS,type PrimitiveShape,type SceneDraft,type XYZ} from './sceneModel.ts';
export type PecaDescrita={forma:PrimitiveShape;cor:string;nomeCor:string|null;palavra:string};
const sem=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
// Palavra (sem acento, singular ou plural) -> forma.
const FORMAS:[RegExp,PrimitiveShape,string][]=[
 [/^(cubos?|caixas?|dados?|blocos?|quadrados?)$/,'cube','cubo'],
 [/^(esferas?|bolas?|planetas?|globos?|bolhas?)$/,'sphere','esfera'],
 [/^(cilindros?|tubos?|colunas?|latas?|pilares?)$/,'cylinder','cilindro'],
 [/^(cones?|piramides?|chapeus?)$/,'cone','cone'],
 [/^(chao|chaos|planos?|pisos?|tapetes?|mesas?)$/,'plane','chão'],
];
const CORES:Record<string,string>={vermelho:'#d62828',vermelha:'#d62828',azul:'#1d4ed8',verde:'#16a34a',amarelo:'#facc15',amarela:'#facc15',laranja:'#f97316',roxo:'#7e22ce',roxa:'#7e22ce',rosa:'#ec4899',branco:'#f5f5f5',branca:'#f5f5f5',preto:'#1f1f1f',preta:'#1f1f1f',cinza:'#8a8a8a',marrom:'#7c4a21',dourado:'#d4a017',dourada:'#d4a017',prateado:'#c0c0c0',prateada:'#c0c0c0',turquesa:'#00a3ad'};
const NUMEROS:Record<string,number>={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10};
const singular=(p:string)=>p.replace(/uis$/,'ul').replace(/(oes|aes)$/,'ao').replace(/es$/,'e').replace(/s$/,'');
/** Lê as peças do texto, na ordem em que aparecem. Quantidade antes da forma; cor logo depois (ou antes). */
export function pecasDaDescricao(texto:string,max=MAX_SCENE_OBJECTS):PecaDescrita[]{
 const palavras=sem(texto).split(/[^a-z0-9]+/).filter(Boolean),out:PecaDescrita[]=[];
 for(let i=0;i<palavras.length&&out.length<max;i++){
  const achada=FORMAS.find(([r])=>r.test(palavras[i]));if(!achada)continue;
  const ant=palavras[i-1]??'',n=NUMEROS[ant]??(/^\d+$/.test(ant)?Number(ant):1);
  let nomeCor:string|null=null;for(const j of [i+1,i+2,i-1]){const w=palavras[j];if(w&&(CORES[w]||CORES[singular(w)])){nomeCor=CORES[w]?w:singular(w);break}}
  const forma=achada[1];const cor=nomeCor?CORES[nomeCor]:forma==='plane'?'#cfd8dc':'#33d6ba';
  for(let k=0;k<Math.min(Math.max(1,Math.floor(n)),10)&&out.length<max;k++)out.push({forma,cor,nomeCor,palavra:achada[2]});
 }
 return out;
}
/** Põe as peças lado a lado (chão embaixo, maior) e devolve a cena nova e quantas entraram. */
export function montarCena(s:SceneDraft,pecas:readonly PecaDescrita[],novoId:()=>string):{cena:SceneDraft;postas:number;ids:string[]}{
 const livres=Math.max(0,MAX_SCENE_OBJECTS-s.objects.length),lista=pecas.slice(0,livres),solidas=lista.filter(p=>p.forma!=='plane').length;
 let cena=s,k=0;const ids:string[]=[];
 for(const p of lista){const id=novoId();cena=addSceneObject(cena,id,p.forma);ids.push(id);
  const pos:XYZ=p.forma==='plane'?[0,-1,0]:[(k-(solidas-1)/2)*1.6,0,0];if(p.forma!=='plane')k++;
  cena=editSceneObject(cena,id,{name:p.palavra+(p.nomeCor?' '+p.nomeCor:''),color:p.cor,position:pos,scale:p.forma==='plane'?[Math.max(4,solidas*1.8),1,4]:[1,1,1]})}
 return {cena,postas:lista.length,ids};
}
export function resumoPecas(pecas:readonly PecaDescrita[]){if(!pecas.length)return 'nenhuma forma conhecida';const c=new Map<string,number>();for(const p of pecas){const k=p.palavra+(p.nomeCor?' '+p.nomeCor:'');c.set(k,(c.get(k)??0)+1)}return [...c].map(([k,n])=>n+' '+k).join(', ')}
