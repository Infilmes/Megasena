import {sniffMime} from '../extensions/pdf-animado-webext/portablePublication.mjs';
import {resourceReference,type Digest} from './nativePortableWriter.ts';
export type MediaKind='audio'|'video';
export type StagedMedia={pageIndex:number;kind:MediaKind;title:string;bytes:Uint8Array};
export type PageMedia={pageIndex:number;kind:MediaKind;title:string;reference:string};
export type MediaManifest={pageCount:number;audioTracks?:unknown[];videoClips?:unknown[]};
export const localMediaMime=(kind:MediaKind,mime:string)=>kind==='audio'?mime==='audio/wav'||mime==='audio/mpeg':mime==='video/mp4';
const validPage=(p:number,n:number)=>Number.isSafeInteger(n)&&n>=1&&n<=100000&&Number.isSafeInteger(p)&&p>=0&&p<n;
const validTitle=(s:unknown):s is string=>typeof s==='string'&&s.trim().length>0&&s.length<=240;
const ref=/^pdfanimado-resource:[a-f0-9]{64}$/;
export function selectPageMedia(manifest:MediaManifest,pageIndex:number):PageMedia[]{
 if(!validPage(pageIndex,manifest.pageCount))return [];
 const result:PageMedia[]=[],seen=new Set<string>();
 for(const [kind,list,field] of [['audio',manifest.audioTracks,'localAudioPath'],['video',manifest.videoClips,'localVideoPath']] as const){
  if(!Array.isArray(list))continue;
  for(const raw of list){
   if(!raw||typeof raw!=='object')continue;const item=raw as Record<string,unknown>;
   const reference=item[field];if(item.pageIndex!==pageIndex||typeof reference!=='string'||!ref.test(reference)||!validTitle(item.title))continue;
   const key=kind+':'+reference;if(seen.has(key))continue;seen.add(key);
   result.push({kind,pageIndex,title:item.title,reference});
  }
 }
 return result;
}
export async function buildPageMediaBatch(pageCount:number,entries:readonly StagedMedia[],digest:Digest){
 if(!Number.isSafeInteger(pageCount)||pageCount<1||pageCount>100000||entries.length>2048)throw Error('Quantidade de mídias inválida.');
 const audioTracks:{pageIndex:number;title:string;localAudioPath:string}[]=[],videoClips:{pageIndex:number;title:string;localVideoPath:string}[]=[],assets=new Map<string,Uint8Array>(),seen=new Set<string>();let total=0;
 for(const e of entries){
  if(!validPage(e.pageIndex,pageCount)||!validTitle(e.title)||(e.kind!=='audio'&&e.kind!=='video')||e.bytes.length<1||e.bytes.length>64*1024*1024)throw Error('Mídia inválida.');
  const mime=sniffMime(e.bytes);if(!mime||!localMediaMime(e.kind,mime))throw Error('Formato não corresponde ao tipo de mídia.');
  const reference=await resourceReference(e.bytes,digest),key=e.pageIndex+':'+e.kind+':'+reference;
  if(seen.has(key))throw Error('Mídia duplicada na mesma página.');seen.add(key);
  if(!assets.has(reference)){total+=e.bytes.length;if(total>128*1024*1024)throw Error('Limite de recursos excedido.');assets.set(reference,e.bytes)}
  if(e.kind==='audio')audioTracks.push({pageIndex:e.pageIndex,title:e.title,localAudioPath:reference});
  else videoClips.push({pageIndex:e.pageIndex,title:e.title,localVideoPath:reference});
 }
 return {audioTracks,videoClips,assets:[...assets.values()]};
}
export async function verifyPageMedia(manifest:MediaManifest,read:(ref:string)=>Promise<{bytes:Uint8Array;mime:string|null}>,entries:readonly StagedMedia[],digest:Digest){
 const batch=await buildPageMediaBatch(manifest.pageCount,entries,digest);
 if((manifest.audioTracks?.length??0)!==batch.audioTracks.length||(manifest.videoClips?.length??0)!==batch.videoClips.length)throw Error('Quantidade de mídias divergente.');
 for(const item of entries){
  const reference=await resourceReference(item.bytes,digest);
  if(!selectPageMedia(manifest,item.pageIndex).some(row=>row.kind===item.kind&&row.reference===reference&&row.title===item.title))throw Error('Mídia não vinculada à página.');
  const actual=await read(reference);if(actual.mime===null||!localMediaMime(item.kind,actual.mime)||actual.bytes.length!==item.bytes.length||actual.bytes.some((v,i)=>v!==item.bytes[i]))throw Error('Mídia não restaurada.');
 }
}
