// Estação Digital: dados do projeto (texto, transcrição e legendas) guardados no aparelho.
import type {SubtitleCue} from './mediaSubtitles.ts';
export type ParteEstacao='gravar'|'digitalizar'|'assinar'|'acessibilidade';
export type ProjetoEstacao={versao:1;texto:string;transcricao:string;legendas:SubtitleCue[]};
export const PROJETO_VAZIO:ProjetoEstacao={versao:1,texto:'',transcricao:'',legendas:[]};
export function lerProjeto(json:string|null|undefined):ProjetoEstacao{
 try{const v=JSON.parse(json??'');if(!v||v.versao!==1)return PROJETO_VAZIO;
  const legendas=Array.isArray(v.legendas)?v.legendas.filter((c:any)=>c&&Number.isFinite(c.startMs)&&Number.isFinite(c.endMs)&&c.endMs>c.startMs&&typeof c.text==='string').map((c:any)=>({startMs:c.startMs,endMs:c.endMs,text:c.text})):[];
  return {versao:1,texto:typeof v.texto==='string'?v.texto.slice(0,20000):'',transcricao:typeof v.transcricao==='string'?v.transcricao:'',legendas}}catch{return PROJETO_VAZIO}}
