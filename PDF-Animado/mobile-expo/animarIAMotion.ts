// IA Motion do Animar: a pessoa descreve o movimento em português e o próprio aparelho cria os
// quadros-chave. Analisador local por regras (sem rede, sem modelo grande): entende verbos de
// movimento, direções, quantidades, graus, durações, velocidade, intensidade, curva, sequência
// ("depois", "e", vírgula) e simultaneidade ("enquanto", "ao mesmo tempo", gerúndio).
import {aplicarPassos,separarConflitos,propsDe,type Acao,type Passo,type Direcao} from './animarMovimentos.ts';
import type {Timeline,Easing} from './timelineModel.ts';
import {movimentoDaCamada} from './comandosCamera.ts';
import {movimentoParaPortugues,pedidoEmIngles} from './movimentoIngles.ts';

export const exemplosIAMotion=[
 'entra pela esquerda, pulsa duas vezes e sai pela direita',
 'cai de cima quicando e depois gira 90 graus devagar',
 'aparece aos poucos em 2 segundos enquanto cresce do nada',
 'vai para o canto superior direito e fica menor',
 'flutua sem parar',
 'treme forte e some no final',
];

const sem=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const PAL:Record<string,number>={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,onze:11,doze:12,quinze:15,vinte:20,trinta:30,meio:.5,meia:.5};
const NUM='(\\d+(?:[.,]\\d+)?|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|quinze|vinte|trinta|meio|meia)';
const num=(x:string)=>PAL[x]??Number(x.replace(',','.'));

type Lido={acoes:{acao:Acao;dur:number}[];paralelo:boolean;texto:string};
export type Plano={grupos:Passo[][];inicios:(number|undefined)[];resumo:string[];naoEntendido:string[]};

function direcao(c:string):Direcao|undefined{
 const m=c.match(/\b(esquerda|direita|cima|topo|alto|baixo|embaixo|chao)\b/);if(!m)return;
 return m[1]==='esquerda'?'esquerda':m[1]==='direita'?'direita':['cima','topo','alto'].includes(m[1])?'cima':'baixo';
}
function contar(c:string){const m=c.match(new RegExp('\\b'+NUM+'\\s*(vezes|vez|x|voltas?|pulos?|saltos?|batidas?|piscadas?|ciclos?|quiques?)\\b'));return m?Math.max(1,Math.round(num(m[1]))):undefined}
function forca(c:string){return /\b(muito forte|bem forte|violent\w*|intens\w*|forte|bastante|muito)\b/.test(c)?1.7:/\b(leve\w*|de leve|pouco|pouquinho|sutil\w*|delicad\w*)\b/.test(c)?.5:1}
function duracao(c:string){
 let m=c.match(new RegExp('\\b'+NUM+'\\s*(segundos?|seg|s)\\s+e\\s+meio\\b'));if(m)return (num(m[1])+.5)*1000;
 m=c.match(/\b(\d+)\s*(milissegundos|ms)\b/);if(m)return Number(m[1]);
 m=c.match(new RegExp('\\b(?:em|por|durante|dura(?:ndo)?|de)?\\s*'+NUM+'\\s*(segundos?|seg|s)\\b'));if(m&&!/\b(a partir|aos|no segundo|comec\w*|inicia\w*)\s*(de|em|dos?)?\s*$/.test(c.slice(0,m.index)))return num(m[1])*1000;
 if(/\bmeio segundo\b/.test(c))return 500;return undefined;
}
function inicioFixo(c:string){const m=c.match(new RegExp('\\b(?:a partir de|aos|no segundo|comecando em|comeca em|em)\\s*(?:o\\s*)?'+NUM+'\\s*(?:segundos?|s)?\\s*(?:da animacao|do video)?\\b'));if(m&&/\b(a partir de|aos|no segundo|comec\w* em)\b/.test(m[0]))return num(m[1])*1000;return undefined}
function velocidade(c:string){return /\bmuito (rapid\w*|depressa)\b/.test(c)?.35:/\b(rapid\w*|depressa|veloz\w*|ligeir\w*|rapidinho)\b/.test(c)?.55:/\bmuito (devagar|lent\w*)\b/.test(c)?2.5:/\b(devagar\w*|lent\w*|calm\w*|tranquil\w*|preguic\w*)\b/.test(c)?1.7:1}
function curvaDe(c:string):Easing|undefined{return /\b(acelerand\w*|acelera\w*|ganhando velocidade)\b/.test(c)?'in':/\b(frean\w*|freia\w*|desaceler\w*|perdendo velocidade|parando devagar)\b/.test(c)?'out':/\b(suave\w*|macio|natural)\b/.test(c)?'inout':/\b(constante|linear|uniforme|robotic\w*)\b/.test(c)?'linear':undefined}

/** Lê uma oração e devolve as ações que ela pede (podem ser simultâneas, ex.: "entra girando"). */
function ler(c0:string):Lido{
 let c=' '+c0+' ';const acoes:{acao:Acao;dur:number;pos:number}[]=[];const n=contar(c),f=forca(c),d=direcao(c);
 const tem=(re:RegExp)=>{const m=c.match(re);if(!m)return -1;c=c.slice(0,m.index)+' '.repeat(m[0].length)+c.slice(m.index!+m[0].length);return m.index!};
 const add=(pos:number,acao:Acao,dur:number)=>{if(pos>=0)acoes.push({acao,dur,pos})};
 const horario=!/\b(gir\w*|rod\w*|vir\w*) (para a|pra|pela) esquerda\b/.test(c)&&!/\b(anti[- ]?horari\w*|sentido contrario|ao contrario|para tras)\b/.test(c);
 add(tem(/\b(em circulos?|circul\w*|orbit\w*|rodeia\w*|da(?:r)? (?:uma )?volta em (?:torno|circulo)|faz(?:er)? (?:um )?circulo)\b/),{tipo:'circulo',vezes:n??1,raio:.3*f,horario},1600*(n??1));
 add(tem(/\b(zigue[- ]?zague|zig[- ]?zag|ziguezague\w*)\b/),{tipo:'zigue',vezes:n??3,para:d==='esquerda'||d==='cima'||d==='baixo'?d:'direita'},600*(n??3));
 let p=tem(/\b(atravess\w*|cruza\w*|passa\w* pela tela|passa\w* de um lado)\b/);
 if(p>=0){const de=/\bda direita\b/.test(c0)?'direita':/\bde cima\b/.test(c0)?'cima':/\bde baixo\b/.test(c0)?'baixo':'esquerda';add(p,{tipo:'atravessar',de},1800)}
 p=tem(/\b(sai|sair|saindo|saia|sai de cena|vai embora|indo embora|foge|fugindo|deixa a tela)\b/);
 if(p<0&&d&&/\b(pela|pelo|para a|pra|para o)\s+(esquerda|direita|cima|baixo|topo)\b/.test(c))p=tem(/\b(some|sumir|sumindo|desaparec\w*)\b/);
 if(p>=0)add(p,{tipo:'sair',para:d??'direita'},900);
 p=tem(/\b(cai|cair|caindo|despenc\w*|desab\w*|tomba\w*)\b/);if(p>=0)add(p,{tipo:'cair'},1100);
 p=tem(/\b(entra|entrar|entrando|entre|chega|chegando|vem|vindo)\b/);
 if(p<0&&d&&/\b(pela|pelo|da|do|de)\s+(esquerda|direita|cima|baixo|topo|lado)\b/.test(c))p=tem(/\b(surge|surgindo|aparece|aparecendo|aparecer)\b/);
 if(p>=0)add(p,{tipo:'entrar',de:d??'esquerda'},900);
 p=tem(/\b(quic\w*|pul(a|ar|ando|o|os|inho|inhos|e)|salt(a|ar|ando|o|os|inho|inhos|ita|itando)|bounce)\b/);if(p>=0)add(p,{tipo:'quicar',vezes:n??3,forca:f},450*(n??3));
 p=tem(/\b(puls\w*|batid\w*|bate como|coracao|respir\w*|latej\w*|pulsacao)\b/);if(p>=0)add(p,{tipo:'pulsar',vezes:n??3,forca:f},500*(n??3));
 p=tem(/\b(pisc\w*|cintil\w*|pisca-pisca)\b/);if(p>=0)add(p,{tipo:'piscar',vezes:n??3},300*(n??3));
 p=tem(/\b(trem(e|er|endo|ida|ido|elica)|vibr\w*|chacoalh\w*|sacud\w*|sacode|estremec\w*)\b/);if(p>=0)add(p,{tipo:'tremer',forca:f},600);
 p=tem(/\b(balanc\w*|oscil\w*|pendul\w*|abana\w*|rebol\w*|gingad\w*|danc\w*|requebr\w*)\b/);if(p>=0)add(p,{tipo:'balancar',vezes:n??2,forca:f},700*(n??2));
 p=tem(/\b(flutu\w*|boia\w*|levit\w*|plana\w*|pairando|paira)\b/);if(p>=0)add(p,{tipo:'flutuar',vezes:n??2,forca:f},1400*(n??2));
 p=tem(/\b(gir\w*|rodopi\w*|rod(a|ar|ando|opio)|rotacion\w*|rotacao|capot\w*|cambalhota\w*|piruet\w*|volta completa|voltas)\b/);
 if(p>=0){const g=c0.match(new RegExp(NUM+'\\s*(graus|°)'));let graus=g?num(g[1]):/\bmeia volta\b/.test(c0)?180:/\bum quarto de volta\b/.test(c0)?90:360*(n??1);add(p,{tipo:'girar',graus:horario?graus:-graus},Math.max(600,1000*Math.abs(graus)/360))}
 // escala
 const fatorM=c0.match(new RegExp(NUM+'\\s*vezes\\s*(maior|o tamanho|mais)'))??c0.match(new RegExp(NUM+'\\s*(%|por cento)'));
 p=tem(/\b(cresc\w*|aument\w*|ampli\w*|maior|zoom in|aproxim\w*|expand\w*|infl\w*|dobro|triplo|agiganta\w*)\b/);
 if(p>=0){const doNada=/\b(do nada|do zero|de pequen\w*|do pequen\w*|de um ponto|minusculo)\b/.test(c0);let fator=/\btriplo\b/.test(c0)?3:/\bdobro\b/.test(c0)?2:fatorM?(fatorM[2]==='%'||fatorM[2]==='por cento'?1+num(fatorM[1])/100:num(fatorM[1])):1.5;if(doNada)fator=1;add(p,{tipo:'escala',fator,...(doNada?{de:.05}:{})},800)}
 p=tem(/\b(diminu\w*|encolh\w*|reduz\w*|menor|zoom out|afast\w*|metade|mingu\w*|murch\w*|some ao fundo)\b/);
 if(p>=0){const fator=/\bmetade\b/.test(c0)?.5:fatorM&&(fatorM[2]==='%'||fatorM[2]==='por cento')?num(fatorM[1])/100:.6;add(p,{tipo:'escala',fator},800)}
 // opacidade
 p=tem(/\b(meio transparente|semitransparente|semi transparente|meia transparencia|translucid\w*)\b/);if(p>=0)add(p,{tipo:'opacidade',valor:.5},800);
 p=tem(/\b(aparec\w*|surg\w*|revel\w*|fade in|clare\w*|materializ\w*|ilumin\w*|mostr\w*|nasce\w*)\b/);if(p>=0)add(p,{tipo:'aparecer'},800);
 p=tem(/\b(some|sumir|sumindo|suma|desaparec\w*|apag\w*|fade out|esmaec\w*|escurec\w*|dissolv\w*|evapor\w*|transparente|invisivel)\b/);if(p>=0)add(p,{tipo:'sumir'},800);
 // volta ao lugar
 p=tem(/\b(volta|voltar|voltando|retorn\w*|regress\w*)\b(?=.*\b(centro|meio|lugar|inicio|posicao|normal|original)\b)/);if(p>=0)add(p,{tipo:'voltar'},800);
 // deslocamentos
 const canto=c0.match(/\bcanto (superior|inferior|de cima|de baixo)?\s*(?:a |da |do )?(direito|esquerdo|direita|esquerda)?\s*(superior|inferior|de cima|de baixo)?/);
 const verbo=/\b(mov\w*|vai|ir|indo|and\w*|desliz\w*|desloc\w*|segue|seguindo|caminh\w*|corre\w*|empurr\w*|leva\w*|escorreg\w*|viaja\w*|para o|para a|pro|pra)\b/;
 if(canto){const v=(canto[1]??canto[3]??'');const h=canto[2]??'';p=Math.max(0,c.indexOf('canto'));tem(verbo);add(p,{tipo:'mover',x:/direit/.test(h)?.6:/esquerd/.test(h)?-.6:0,y:/superior|cima/.test(v)?-.7:/inferior|baixo/.test(v)?.7:0,relativo:false},900)}
 else{
  p=tem(/\b(sobe|subir|subindo|suba|ergue\w*|levanta\w*|eleva\w*)\b/);if(p>=0)add(p,{tipo:'mover',y:-.6*f,relativo:true},900);
  p=tem(/\b(desce|descer|descendo|desca|abaixa\w*)\b/);if(p>=0)add(p,{tipo:'mover',y:.6*f,relativo:true},900);
  if(/\b(centro|meio)\b/.test(c)&&(p=tem(verbo))>=0)add(p,{tipo:'mover',x:0,y:0,relativo:false},900);
  else{const vm=c.match(verbo);if((vm||!acoes.length)&&d&&!acoes.some(a=>a.acao.tipo==='entrar'||a.acao.tipo==='sair'||a.acao.tipo==='girar'||a.acao.tipo==='zigue'||a.acao.tipo==='atravessar')){p=vm?tem(verbo):c.indexOf(d);const v=d==='esquerda'?{x:-.6*f}:d==='direita'?{x:.6*f}:d==='cima'?{y:-.6*f}:{y:.6*f};add(Math.max(0,p),{tipo:'mover',...v,relativo:true},900)}}
 }
 p=tem(/\b(espera\w*|pausa\w*|para por|fica parad\w*|parad\w*|aguarda\w*|congela\w*|descansa\w*|fica assim)\b/);if(p>=0)add(p,{tipo:'esperar'},1000);
 acoes.sort((a,b)=>a.pos-b.pos);
 return {acoes:acoes.map(({acao,dur})=>({acao,dur})),paralelo:/^\s*(enquanto|ao mesmo tempo|junto|simultaneamente|e ao mesmo tempo)\b/.test(c0)||/\bao mesmo tempo\b|\bjunto(s)? com\b|\bsimultaneamente\b/.test(c0)&&!/^\s*$/.test(c0),texto:c0.trim()};
}

const NOME:Record<Acao['tipo'],string>={entrar:'Entrar',sair:'Sair',aparecer:'Aparecer',sumir:'Desaparecer',opacidade:'Transparência',girar:'Girar',pulsar:'Pulsar',piscar:'Piscar',quicar:'Quicar',cair:'Cair',tremer:'Tremer',balancar:'Balançar',flutuar:'Flutuar',mover:'Mover',atravessar:'Atravessar a tela',escala:'Mudar tamanho',zigue:'Zigue-zague',circulo:'Círculo',voltar:'Voltar ao lugar',esperar:'Pausa'};
function descrever(a:Acao){switch(a.tipo){case 'entrar':return 'Entrar '+(a.de==='cima'?'por cima':a.de==='baixo'?'por baixo':'pela '+a.de);case 'sair':return 'Sair '+(a.para==='cima'?'por cima':a.para==='baixo'?'por baixo':'pela '+a.para);case 'girar':return 'Girar '+Math.round(a.graus)+'°';case 'pulsar':case 'piscar':case 'quicar':case 'balancar':case 'flutuar':case 'zigue':case 'circulo':return NOME[a.tipo]+' '+a.vezes+'×';case 'escala':return a.de!==undefined?'Crescer do nada':a.fator>=1?'Crescer ×'+a.fator.toFixed(2).replace(/\.?0+$/,'').replace('.',','):'Diminuir ×'+a.fator.toFixed(2).replace(/\.?0+$/,'').replace('.',',');case 'opacidade':return 'Transparência '+Math.round(a.valor*100)+'%';case 'mover':{if(!a.relativo)return a.x===0&&a.y===0?'Ir para o centro':'Ir para o canto '+((a.y??0)<0?'superior':(a.y??0)>0?'inferior':'')+((a.x??0)>0?' direito':(a.x??0)<0?' esquerdo':'');return (a.y??0)<0?'Subir':(a.y??0)>0?'Descer':(a.x??0)>0?'Ir para a direita':'Ir para a esquerda'}default:return NOME[a.tipo]}}

/** Interpreta o pedido em português. `disponivelMs` é o tempo da camada depois do cursor (para "sem parar"/"no final"). */
export function interpretarMovimento(pedido:string,disponivelMs:number,inicioCamada=0,fimCamada=disponivelMs):Plano{
 let s=sem(pedido).replace(/(\d)[,.](\d)/g,'$1#$2').replace(/["“”'‘’]/g,' ').replace(/\s+/g,' ').trim();
 if(!s)throw Error('Descreva o movimento. Ex.: '+exemplosIAMotion[0]+'.');
 s=s.replace(new RegExp(NUM+'\\s*(segundos?|seg|s)\\s+e\\s+mei[oa]\\b','g'),(_,a)=>(num(a)+.5)+' segundos');
 // Separadores de sequência; "enquanto"/"ao mesmo tempo" ficam no começo da oração seguinte (paralela).
 const partes=s.replace(/\b(e depois|depois disso|depois|em seguida|logo apos|apos isso|entao|e por fim|por fim|finalmente|e no final|e no fim)\b/g,m=>/final|fim/.test(m)&&/no/.test(m)?'| no final':'|')
  .replace(/\s*\b(enquanto|e ao mesmo tempo|ao mesmo tempo que|ao mesmo tempo em que)\b/g,'| enquanto').replace(/[,;.!]+/g,'|')
  .replace(/\s\be\b\s(?!(?:meio|meia)\b)/g,'|').split('|').map(x=>x.replace(/#/g,'.').trim()).filter(Boolean);
 const grupos:Passo[][]=[],inicios:(number|undefined)[]=[],resumo:string[]=[],nao:string[]=[];let ultimo:Lido|null=null,ultimoIni=0;
 for(const parte of partes){
  const l=ler(parte);
  if(!l.acoes.length){if(ultimo&&ultimo.acoes.length&&!/\b(o|a|um|uma)\b/.test(parte)&&parte.split(' ').length<=4){
   // Modificador solto aplicado à ação anterior (ex.: "gira, devagar").
   const g=grupos[grupos.length-1],k=velocidade(' '+parte+' '),dd=duracao(' '+parte+' ');if(g&&(k!==1||dd)){for(const p of g)p.dur=dd??p.dur*k;continue}}
   nao.push(parte);continue}
  const v=velocidade(' '+parte+' '),dd=duracao(' '+parte+' '),e=curvaDe(' '+parte+' '),sempre=/\b(sem parar|o tempo todo|ate o fim|ate o final|em loop|continuamente|infinit\w*|pra sempre|para sempre|toda a camada|o video todo)\b/.test(parte);
  const noFinal=/\b(no final|no fim|ao final|para terminar|terminando)\b/.test(parte),noInicio=/\b(no inicio|no comeco|logo de cara)\b/.test(parte),fixo=inicioFixo(' '+parte+' ');
  const passos:Passo[]=l.acoes.map(a=>{let dur=dd??a.dur*v;let acao=a.acao;
   if(sempre&&'vezes' in acao){const per=a.dur/(acao.vezes||1)*v,vezes=Math.max(1,Math.floor(disponivelMs/per));acao={...acao,vezes} as Acao;dur=per*vezes}
   else if(sempre)dur=disponivelMs;
   return {acao,dur:Math.max(60,Math.round(dur)),...(e?{ease:e}:{})}});
  const prev=grupos[grupos.length-1],livre=prev&&!prev.some(q=>propsDe(q.acao).some(x=>passos.some(p=>propsDe(p.acao).includes(x))));
  let junto=false;if(l.paralelo&&prev&&livre&&passos.length===separarConflitos(passos)[0].length){prev.push(...passos);junto=true}
  else if(!l.paralelo&&ultimo&&(contar(' '+parte+' ')??1)>1&&l.acoes.every(a=>!('vezes' in a.acao))&&!l.acoes.some(a=>a.acao.tipo==='girar')&&!/\b(maior|tamanho|mais)\b/.test(parte)){
   // "sobe e desce três vezes": repete a oração anterior e esta, N vezes no total.
   const vezes=Math.min(20,contar(' '+parte+' ')!),anterior=grupos.slice(ultimoIni),sub=separarConflitos(passos),bloco=[...anterior,...sub];for(const g of sub){grupos.push(g);inicios.push(undefined)}
   for(let k=1;k<vezes;k++)for(const g of bloco){grupos.push(g.map(p=>({...p})));inicios.push(undefined)}
   resumo.push(sub.map(g=>g.map(p=>descrever(p.acao)+' ('+(p.dur/1000).toFixed(2).replace('.',',')+' s)').join(' + ')).join(' → ')+' — tudo repetido '+vezes+'×');ultimo=l;continue}
  else{ultimoIni=grupos.length;const sub=separarConflitos(passos);sub.forEach((g,i)=>{grupos.push(g);inicios.push(i>0?undefined:fixo!==undefined?fixo:noFinal?Math.max(inicioCamada,fimCamada-sub.reduce((a,h)=>a+Math.max(...h.map(p=>p.dur)),0)):noInicio?inicioCamada:undefined)})}
  resumo.push(separarConflitos(passos).map(g=>g.map(p=>descrever(p.acao)+' ('+(p.dur/1000).toFixed(2).replace('.',',')+' s)').join(' + ')).join(' → ')+(junto?' — ao mesmo tempo que o anterior':''));
  ultimo=l;
 }
 if(!grupos.length)throw Error('Não reconheci nenhum movimento em "'+pedido.trim().slice(0,120)+'". Tente, por exemplo: '+exemplosIAMotion.slice(0,3).join(' · ')+'.');
 return {grupos,inicios,resumo,naoEntendido:nao};
}

/** Cria os quadros-chave na camada a partir do pedido, começando no cursor (ou onde o pedido mandar). */
export function iaMotion(t:Timeline,id:string,pedido0:string,cursor:number){
 // Movimento de câmera (biblioteca 101 a 120) vira movimento da camada; órbita, grua e afins precisam de cena filmada.
 const cam=movimentoDaCamada(pedido0);
 if(cam.semCena.length&&!cam.texto.replace(/[\s,.;]+|\be\b/g,''))throw Error('"'+cam.semCena.join('", "')+'" precisa de uma cena filmada ou gerada em vídeo; em imagem parada não dá para fazer de verdade.');
 const pedido=pedidoEmIngles(cam.texto)?movimentoParaPortugues(cam.texto):cam.texto;
 const l=t.layers.find(x=>x.id===id);if(!l)throw Error('Selecione uma camada.');
 const ini=Math.max(l.start,Math.min(l.end-1,Math.round(cursor)));
 const plano=interpretarMovimento(pedido,l.end-ini,l.start,l.end);
 const algumFixo=plano.inicios.some(x=>x!==undefined);
 // Com início fixo em algum grupo, os demais grupos seguem o anterior.
 let inicios=plano.inicios;if(algumFixo){let cur=ini;inicios=plano.grupos.map((g,i)=>{const d=Math.max(...g.map(p=>p.dur)),st=plano.inicios[i]??cur;cur=Math.min(l.end,Math.max(l.start,st)+d);return st})}
 const r=aplicarPassos(t,id,plano.grupos,ini,algumFixo?inicios:undefined);
 return {...r,resumo:plano.resumo,naoEntendido:[...plano.naoEntendido,...cam.semCena]};
}

/** Camada citada pelo nome no pedido (ex.: "o título entra..."), se houver. */
export function camadaCitada(t:Timeline,pedido:string){const p=' '+sem(pedido)+' ';return [...t.layers].filter(l=>sem(l.name).trim().length>=3&&p.includes(' '+sem(l.name).trim()+' ')).sort((a,b)=>b.name.length-a.name.length)[0]}
/** Texto entre aspas no pedido, para criar uma camada de texto quando não há camada. */
export function textoEntreAspas(pedido:string){const m=pedido.match(/["“]([^"”]{1,500})["”]/);return m?m[1].trim():undefined}
