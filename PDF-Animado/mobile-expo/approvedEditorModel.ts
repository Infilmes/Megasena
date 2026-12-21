import {properties,validate,type Timeline} from './timelineModel.ts';
export const ebookTabs=['Editor','Imagens','IA','Layout','Tipografia','Configurações'] as const;
export type EbookTab=typeof ebookTabs[number];
export function chapterNeighbor(count:number,index:number,direction:-1|1){if(!Number.isSafeInteger(count)||count<1||!Number.isSafeInteger(index)||index<0||index>=count)throw Error('Capítulo inválido.');return Math.max(0,Math.min(count-1,index+direction))}
export function timelineRows(t:Timeline){validate(t);return [...t.layers.map(l=>({id:l.id,name:l.name,kind:'layer' as const,start:l.start/t.duration,end:l.end/t.duration,keys:[...new Set(properties.flatMap(p=>(l.tracks[p]??[]).map(k=>k.time)))].sort((a,b)=>a-b)})),...(t.media??[]).map(m=>({id:m.id,name:m.title,kind:'media' as const,start:m.startMs/t.duration,end:(m.startMs+m.sourceOutMs-m.sourceInMs)/t.duration,keys:[] as number[]}))]}

export function timelineSeekPosition(x:number,width:number,duration:number){if(!Number.isFinite(x)||!Number.isFinite(width)||width<=0||!Number.isSafeInteger(duration)||duration<=0)throw Error('Posição temporal inválida.');return Math.round(Math.max(0,Math.min(1,x/width))*duration)}
