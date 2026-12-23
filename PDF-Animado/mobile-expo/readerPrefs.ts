// Preferências do Leitor: tamanho de letra, zoom da página, tema e velocidade da narração.
// Padrão: tema claro no estilo aprovado (Liquid Glass, fundo claro, turquesa); o escuro fica como opção para leitura à noite.
export type TemaLeitor='escuro'|'claro';
export type PreferenciasLeitor={versao:1;letra:number;zoom:number;tema:TemaLeitor;velocidade:number;folhear:boolean};
export const PADRAO_LEITOR:PreferenciasLeitor={versao:1,letra:1,zoom:1,tema:'claro',velocidade:1,folhear:true};
export const LIMITES={letra:[0.85,1.6,0.15],zoom:[1,3,0.25],velocidade:[0.75,1.5,0.25]} as const;
type Campo=keyof typeof LIMITES;
const arred=(n:number)=>Math.round(n*100)/100;
function faixa(campo:Campo,v:unknown):number{const [min,max]=LIMITES[campo];const n=typeof v==='number'&&Number.isFinite(v)?v:PADRAO_LEITOR[campo];return arred(Math.min(max,Math.max(min,n)))}
export function normalizarPreferencias(raw:unknown):PreferenciasLeitor{
 const v=(raw&&typeof raw==='object'?raw:{}) as Partial<PreferenciasLeitor>;
 return {versao:1,letra:faixa('letra',v.letra),zoom:faixa('zoom',v.zoom),tema:v.tema==='escuro'?'escuro':'claro',velocidade:faixa('velocidade',v.velocidade),folhear:v.folhear!==false};
}
export function lerPreferencias(json:string|null|undefined):PreferenciasLeitor{if(!json)return {...PADRAO_LEITOR};try{return normalizarPreferencias(JSON.parse(json))}catch{return {...PADRAO_LEITOR}}}
/** Um passo para mais (+1) ou para menos (-1), sem passar dos limites. */
export function passo(p:PreferenciasLeitor,campo:Campo,sentido:1|-1):PreferenciasLeitor{const [,,d]=LIMITES[campo];return normalizarPreferencias({...p,[campo]:p[campo]+sentido*d})}
export function podeMudar(p:PreferenciasLeitor,campo:Campo,sentido:1|-1){const [min,max]=LIMITES[campo];return sentido>0?p[campo]<max:p[campo]>min}
export function rotulo(n:number){return n.toLocaleString('pt-BR',{maximumFractionDigits:2})+'x'}
export type CoresLeitor={fundo:string;titulo:string;texto:string;botao:string;botaoTexto:string;papel:string;painel:string};
export function coresDoTema(t:TemaLeitor):CoresLeitor{
 return t==='claro'
  ?{fundo:'#dceef5',titulo:'#007c83',texto:'#082438',botao:'rgba(255,255,255,0.8)',botaoTexto:'#006a72',papel:'#ffffff',painel:'rgba(255,255,255,0.93)'}
  :{fundo:'#07192c',titulo:'#33d6ba',texto:'#c0cddd',botao:'#16645e',botaoTexto:'#ffffff',papel:'#fffdf6',painel:'#0d2a44'};
}
