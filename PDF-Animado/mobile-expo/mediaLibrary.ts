import {isSubtitleReference,type SubtitleReference} from './mediaSubtitles.ts';

export type LibraryItem={id:string;name:string;kind:'audio'|'video';file:string;durationMs?:number;subtitle?:SubtitleReference;cover?:string};
export type LibrarySnapshot={version:1;revision:number;items:LibraryItem[]};
export type LibraryStore={read:(slot:0|1)=>string|null;write:(slot:0|1,text:string)=>void};
const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const suffix=/^(mp3|wav|m4a|aac|ogg|opus|flac|aiff|mp4|m4v|mov|webm|mkv|3gp|caf|bin)$/;
export const emptyLibrary=():LibrarySnapshot=>({version:1,revision:0,items:[]});
export function validateLibrary(value:unknown):LibrarySnapshot{
 if(!value||typeof value!=='object')throw Error('Biblioteca inválida.');
 const s=value as LibrarySnapshot;
 if(s.version!==1||!Number.isSafeInteger(s.revision)||s.revision<0||!Array.isArray(s.items)||s.items.length>1000)throw Error('Biblioteca inválida.');
 const seen=new Set<string>();
 for(const i of s.items){if(!i||!idPattern.test(i.id)||seen.has(i.id)||typeof i.name!=='string'||!i.name.trim()||i.name.length>240||!['audio','video'].includes(i.kind)||typeof i.file!=='string'||!i.file.startsWith(i.id+'.')||!suffix.test(i.file.slice(i.id.length+1))||(i.durationMs!==undefined&&(!Number.isSafeInteger(i.durationMs)||i.durationMs<1||i.durationMs>86400000))||(i.cover!==undefined&&(typeof i.cover!=='string'||!new RegExp('^'+i.id+'-capa\\.(jpg|png)$').test(i.cover))))throw Error('Item de mídia inválido.');seen.add(i.id)}
 for (const item of s.items) {
  if (item.subtitle !== undefined && (item.kind !== 'video' || !isSubtitleReference(item.subtitle,item.id))) {
   throw Error('Legenda não corresponde ao item de vídeo.');
  }
 }
 return s;
}
export function libraryItem(id:string,name:string,mime?:string|null):LibraryItem|null{
 if(!idPattern.test(id)||typeof name!=='string'||!name.trim())throw Error('Identidade de mídia inválida.');
 const ext=(name.match(/\.([a-z0-9]+)$/i)?.[1]??'').toLowerCase();
 const audio=/^(mp3|wav|m4a|aac|ogg|opus|flac|aiff|caf)$/;
 const video=/^(mp4|m4v|mov|webm|mkv|3gp)$/;
 const type=mime?.toLowerCase()??'';
 const kind=type.startsWith('audio/')?'audio':type.startsWith('video/')?'video':!type||type==='application/octet-stream'?audio.test(ext)?'audio':video.test(ext)?'video':null:null;
 if(!kind)return null;
 return {id,name:name.trim().slice(0,240),kind,file:id+'.'+(suffix.test(ext)?ext:'bin')};
}
export function loadLibrary(store:LibraryStore):LibrarySnapshot{
 const rows=[store.read(0),store.read(1)];const valid:LibrarySnapshot[]=[];
 for(let i=0;i<rows.length;i++){const raw=rows[i];if(raw===null)continue;try{const v=validateLibrary(JSON.parse(raw));if(v.revision%2===i)valid.push(v)}catch{/* preserve the other committed slot */}}
 if(!valid.length){if(rows.every(x=>x===null))return emptyLibrary();throw Error('Biblioteca local ilegível. Os arquivos anteriores foram preservados.');}
 return valid.sort((a,b)=>b.revision-a.revision)[0];
}
export function commitLibrary(store:LibraryStore,previous:LibrarySnapshot,items:LibraryItem[]):LibrarySnapshot{
 if(JSON.stringify(loadLibrary(store))!==JSON.stringify(previous))throw Error('A biblioteca foi alterada. Reabra a tela.');
 const next=validateLibrary({version:1,revision:previous.revision+1,items});const slot=(next.revision%2) as 0|1;const text=JSON.stringify(next);
 store.write(slot,text);if(store.read(slot)!==text)throw Error('Gravação da biblioteca não confirmada.');return next;
}
export function moveLibraryItem(items:LibraryItem[],id:string,delta:-1|1){const next=items.slice(),i=next.findIndex(x=>x.id===id);if(i<0)throw Error('Item ausente.');const j=i+delta;if(j<0||j>=next.length)return next;[next[i],next[j]]=[next[j],next[i]];return next}
