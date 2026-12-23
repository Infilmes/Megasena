// Texto Animado: frases que entram animadas SOBRE a página do PDF (Criar meu PDF Animado).
// Cada item diz o texto, o efeito de entrada, quando começa e quanto dura, onde fica e como aparece.
// Vai no manifesto do PDF exportado (campo pageTextAnimations) e o leitor toca ao abrir a página.
// Funções puras: a tela e o leitor desenham com textoAnimadoQuadro(item, tempo).
export const efeitosTexto=['aparecer','subir','deslizar','zoom','maquina','pulsar'] as const;
export type EfeitoTexto=typeof efeitosTexto[number];
export const rotuloEfeitoTexto:Record<EfeitoTexto,string>={aparecer:'Aparecer',subir:'Subir',deslizar:'Deslizar',zoom:'Zoom',maquina:'Máquina de escrever',pulsar:'Pulsar'};
export const posicoesTexto=['topo','centro','base'] as const;
export type PosicaoTexto=typeof posicoesTexto[number];
export const rotuloPosicaoTexto:Record<PosicaoTexto,string>={topo:'Em cima',centro:'No meio',base:'Embaixo'};
export const tamanhosTexto=['pequeno','medio','grande'] as const;
export type TamanhoTexto=typeof tamanhosTexto[number];
export const rotuloTamanhoTexto:Record<TamanhoTexto,string>={pequeno:'Pequeno',medio:'Médio',grande:'Grande'};
/** Tamanho da letra em fração da largura da página (cresce junto com a página em qualquer tela). */
export const fracaoTamanhoTexto:Record<TamanhoTexto,number>={pequeno:.055,medio:.08,grande:.115};
export const coresTexto=['#ffffff','#0b2233','#0f9ea6','#f2c14e','#d93a3a'] as const;
export type TextoAnimado={id:string;pageIndex:number;text:string;effect:EfeitoTexto;delayMs:number;durationMs:number;position:PosicaoTexto;size:TamanhoTexto;color:string};
export const LIMITES={texto:300,itens:2000,atrasoMax:30000,duracaoMin:200,duracaoMax:10000};
const CHAVES='color,delayMs,durationMs,effect,id,pageIndex,position,size,text';
export function validarTextosAnimados(raw:unknown,count:number):TextoAnimado[]{
 if(!Number.isSafeInteger(count)||count<1||count>100000||!Array.isArray(raw)||raw.length>LIMITES.itens)throw Error('Textos animados inválidos.');
 const vistos=new Set<string>();
 for(const x of raw as TextoAnimado[]){
  if(!x||typeof x!=='object'||Object.keys(x).sort().join(',')!==CHAVES||typeof x.id!=='string'||!/^[a-zA-Z0-9-]{1,120}$/.test(x.id)||vistos.has(x.id)
   ||!Number.isSafeInteger(x.pageIndex)||x.pageIndex<0||x.pageIndex>=count
   ||typeof x.text!=='string'||!x.text.trim()||x.text.length>LIMITES.texto
   ||!(efeitosTexto as readonly string[]).includes(x.effect)||!(posicoesTexto as readonly string[]).includes(x.position)||!(tamanhosTexto as readonly string[]).includes(x.size)
   ||!Number.isSafeInteger(x.delayMs)||x.delayMs<0||x.delayMs>LIMITES.atrasoMax
   ||!Number.isSafeInteger(x.durationMs)||x.durationMs<LIMITES.duracaoMin||x.durationMs>LIMITES.duracaoMax
   ||typeof x.color!=='string'||!/^#[0-9a-fA-F]{6}$/.test(x.color))throw Error('Texto animado inválido.');
  vistos.add(x.id);
 }
 return raw as TextoAnimado[];
}
/** Textos de uma página, em ordem de entrada. Dado ausente ou corrompido = nenhum texto (o PDF continua abrindo). */
export function textosDaPagina(raw:unknown,count:number,page:number):TextoAnimado[]{if(raw===undefined)return [];try{return validarTextosAnimados(raw,count).filter(x=>x.pageIndex===page).sort((a,b)=>a.delayMs-b.delayMs)}catch{return []}}
export function novoTextoAnimado(id:string,pageIndex:number,text:string):TextoAnimado{return {id,pageIndex,text:text.trim(),effect:'subir',delayMs:300,durationMs:1200,position:'centro',size:'medio',color:'#ffffff'}}
export function gravarTextoAnimado(lista:TextoAnimado[],count:number,item:TextoAnimado):TextoAnimado[]{const valor={...item,text:item.text.trim()},antes=validarTextosAnimados(lista,count);return validarTextosAnimados(antes.some(x=>x.id===item.id)?antes.map(x=>x.id===item.id?valor:x):[...antes,valor],count)}
export function removerTextoAnimado(lista:TextoAnimado[],id:string){return lista.filter(x=>x.id!==id)}
export function conferirTextosAnimados(raw:unknown,count:number,esperado:TextoAnimado[]){if(JSON.stringify(validarTextosAnimados(raw??[],count))!==JSON.stringify(validarTextosAnimados(esperado,count)))throw Error('Textos animados não restaurados.')}
/** Fim da animação de entrada da página (ms): depois disso os textos ficam parados, legíveis. */
export function fimDosTextos(itens:TextoAnimado[]){return itens.reduce((m,x)=>Math.max(m,x.delayMs+x.durationMs),0)}
const suave=(t:number)=>1-Math.pow(1-t,3);
/** Quadro do texto no tempo `ms` desde a abertura da página. Termina exatamente parado e inteiro.
 *  Movimento reduzido: só aparece (fade curto), sem deslocamento. x/y em fração da largura da página. */
export function textoAnimadoQuadro(item:TextoAnimado,ms:number,reduzido=false){
 const bruto=(ms-item.delayMs)/(reduzido?Math.min(250,item.durationMs):item.durationMs),t=Math.max(0,Math.min(1,Number.isFinite(bruto)?bruto:1)),e=suave(t),total=item.text.length;
 if(t>=1)return {opacity:1,x:0,y:0,scale:1,letras:total};
 if(reduzido)return {opacity:t,x:0,y:0,scale:1,letras:total};
 switch(item.effect){
  case 'aparecer':return {opacity:t,x:0,y:0,scale:1,letras:total};
  case 'subir':return {opacity:Math.min(1,t*1.6),x:0,y:.12*(1-e),scale:1,letras:total};
  case 'deslizar':return {opacity:Math.min(1,t*1.6),x:-.35*(1-e),y:0,scale:1,letras:total};
  case 'zoom':return {opacity:Math.min(1,t*1.4),x:0,y:0,scale:.4+.6*e,letras:total};
  case 'maquina':return {opacity:t>0?1:0,x:0,y:0,scale:1,letras:t>=1?total:Math.floor(total*t)};
  case 'pulsar':return {opacity:Math.min(1,t*2),x:0,y:0,scale:t>=1?1:1+.18*Math.sin(Math.PI*t),letras:total};
 }
}
