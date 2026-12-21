// Avisos locais do app (sino do Estúdio): exportação concluída, ilustração pronta, livro adicionado etc.
// Ficam só no aparelho. Qualquer tela pode chamar avisar(); o Estúdio mostra a lista.
export type TipoAviso='sucesso'|'info'|'erro';
export type Aviso={id:string;titulo:string;texto:string;tipo:TipoAviso;em:string;lido:boolean};
export const LIMITE_AVISOS=40;
export type GuardaAvisos={ler:()=>string|null;gravar:(texto:string)=>void};
function valido(x:unknown):x is Aviso{const a=x as Aviso;return !!a&&typeof a.id==='string'&&!!a.id&&typeof a.titulo==='string'&&!!a.titulo.trim()&&typeof a.texto==='string'&&(a.tipo==='sucesso'||a.tipo==='info'||a.tipo==='erro')&&typeof a.em==='string'&&!Number.isNaN(Date.parse(a.em))&&typeof a.lido==='boolean'}
export function lerAvisos(json:string|null|undefined):Aviso[]{if(!json)return [];try{const v=JSON.parse(json);const l=Array.isArray(v)?v:v?.avisos;return Array.isArray(l)?l.filter(valido).slice(0,LIMITE_AVISOS):[]}catch{return []}}
export function novoAviso(lista:readonly Aviso[],a:{titulo:string;texto?:string;tipo?:TipoAviso},agora:Date,id:string):Aviso[]{
 const titulo=String(a.titulo??'').trim().slice(0,120);if(!titulo)return [...lista];
 return [{id,titulo,texto:String(a.texto??'').trim().slice(0,500),tipo:a.tipo??'info',em:agora.toISOString(),lido:false},...lista].slice(0,LIMITE_AVISOS);
}
export function marcarTodosLidos(lista:readonly Aviso[]):Aviso[]{return lista.map(a=>a.lido?a:{...a,lido:true})}
export function naoLidos(lista:readonly Aviso[]){return lista.filter(a=>!a.lido).length}
export function quando(em:string,agora:Date):string{
 const s=Math.max(0,Math.round((agora.getTime()-Date.parse(em))/1000));
 if(s<60)return 'agora';const m=Math.round(s/60);if(m<60)return 'há '+m+' min';const h=Math.round(m/60);if(h<24)return 'há '+h+' h';const d=Math.round(h/24);return d===1?'ontem':'há '+d+' dias';
}
// Central em memória com gravação opcional (o app liga a gravação em arquivo).
let avisos:Aviso[]=[];let guarda:GuardaAvisos|null=null;let seq=0;const ouvintes=new Set<(l:Aviso[])=>void>();
function publicar(){if(guarda)try{guarda.gravar(JSON.stringify({versao:1,avisos}))}catch{/* sem gravar, segue em memória */}for(const f of ouvintes)f(avisos)}
export function ligarGuarda(g:GuardaAvisos|null){guarda=g;if(g){try{const antigos=lerAvisos(g.ler());const ids=new Set(avisos.map(a=>a.id));avisos=[...avisos,...antigos.filter(a=>!ids.has(a.id))].slice(0,LIMITE_AVISOS)}catch{/* arquivo ilegível: começa vazio */}}for(const f of ouvintes)f(avisos)}
export function avisar(a:{titulo:string;texto?:string;tipo?:TipoAviso},agora=new Date()){avisos=novoAviso(avisos,a,agora,agora.getTime().toString(36)+'-'+(++seq));publicar()}
export function avisosAtuais(){return avisos}
export function lerTodos(){avisos=marcarTodosLidos(avisos);publicar()}
export function limparAvisos(){avisos=[];publicar()}
export function assinarAvisos(f:(l:Aviso[])=>void){ouvintes.add(f);return()=>{ouvintes.delete(f)}}
