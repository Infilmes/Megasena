import {verifySource,type SourceIdentity} from './nativeCreatorIntegrity.ts';
import {validatePageLinks,type PageLink} from './pageLinks.ts';
import {validarTextosAnimados,type TextoAnimado} from './textoAnimado.ts';
import {validatePageActions,type PageAction} from './pageActions.ts';
import {validatePageEffects,type PageEffect} from './pageEffects.ts';
import {buildIllustrationBatch,type StagedIllustration} from './nativeIllustrationBatch.ts';
import {buildPageMediaBatch,type StagedMedia} from './nativePageMedia.ts';
import {bindApprovedNarration,type ApprovedNarration} from './nativeApprovedNarration.ts';
import {detectAudio,m4aDuration} from './animarAudio.ts';
import {verifyTimelineAttachment,restoreTimeline,type TimelineAttachment,type PortableTimeline} from './nativeTimeline.ts';
import {sniffMime} from '../extensions/pdf-animado-webext/portablePublication.mjs';
import type {Digest} from './nativePortableWriter.ts';
const MiB=1024*1024,MAX=384*MiB,hex=/^[a-f0-9]{64}$/;
export type ProjectStore={write:(name:string,bytes:Uint8Array)=>Promise<void>;read:(name:string,max:number)=>Promise<Uint8Array>};
export type LocalResource={name:string;bytes:Uint8Array};
export type CreatorDraft={source:Uint8Array;identity:SourceIdentity;sourceName:string;title:string;page:number;actions:PageAction[];effects:PageEffect[];links?:PageLink[];textos?:TextoAnimado[];staged:StagedIllustration[];media:StagedMedia[];narration:ApprovedNarration|null;attachment:TimelineAttachment|null;pendingTimeline:TimelineAttachment|null;image:LocalResource|null;depth:LocalResource|null};
type Ref={hash:string;size:number};
type DraftRecord={version:1;identity:SourceIdentity;source:Ref;sourceName:string;title:string;page:number;actions:PageAction[];effects:PageEffect[];links?:PageLink[];textos?:TextoAnimado[];staged:{pageIndex:number;image:Ref;depth:Ref}[];media:{pageIndex:number;kind:StagedMedia['kind'];title:string;data:Ref}[];narration:Ref|null;attachment:{timeline:PortableTimeline;assets:Ref[]}|null;pendingTimeline:{timeline:PortableTimeline;assets:Ref[]}|null;image:{name:string;data:Ref}|null;depth:{name:string;data:Ref}|null};
const enc=new TextEncoder(),dec=new TextDecoder();
function basic(x:{identity:SourceIdentity;sourceName:string;title:string;page:number;actions:PageAction[];effects:PageEffect[];links?:PageLink[];textos?:TextoAnimado[]}){
 const n=x.identity.pageCount;
 if(!Number.isSafeInteger(x.page)||x.page<1||x.page>n||typeof x.title!=='string'||x.title.length>20000||typeof x.sourceName!=='string'||!x.sourceName.trim()||x.sourceName.length>512)throw Error('Projeto PDF inválido.');
 validatePageActions(x.actions,n);validatePageEffects(x.effects,n);if(x.links!==undefined)validatePageLinks(x.links,n);if(x.textos!==undefined)validarTextosAnimados(x.textos,n);
}
async function validateContent(x:CreatorDraft,digest:Digest){
 basic(x);if(x.source.length>128*MiB)throw Error('PDF excede limite.');
 await verifySource(x.source,x.identity,digest);
 if(x.staged.length)await buildIllustrationBatch(x.identity.pageCount,x.staged,digest);
 await buildPageMediaBatch(x.identity.pageCount,x.media,digest);
 if(x.narration){const verified=await bindApprovedNarration(x.identity,x.narration.audio,digest);if(JSON.stringify(verified.track)!==JSON.stringify(x.narration.track))throw Error('Narração alterada.')}
 for(const a of [x.attachment,x.pendingTimeline])if(a){const byRef=new Map<string,Uint8Array>();for(const b of a.assets){byRef.set('pdfanimado-resource:'+await digest(b),b)}await verifyTimelineAttachment(a.timeline,x.identity.pageCount,a,async ref=>{const bytes=byRef.get(ref);if(!bytes)throw Error('Recurso ausente.');return {bytes,mime:sniffMime(bytes)}},digest)}
 if(x.image&&(!x.image.bytes.length||x.image.bytes.length>64*MiB||!['image/png','image/jpeg','image/webp'].includes(sniffMime(x.image.bytes)??'')))throw Error('Imagem de projeto inválida.');
 if(x.depth&&(!x.depth.bytes.length||x.depth.bytes.length>65536))throw Error('Profundidade de projeto inválida.');
}
export async function saveCreatorDraft(x:CreatorDraft,store:ProjectStore,digest:Digest){
 await validateContent(x,digest);const stored=new Map<string,Ref>();let total=0;
 async function put(bytes:Uint8Array){const hash=await digest(bytes);if(!hex.test(hash))throw Error('Hash inválido.');const existing=stored.get(hash);if(existing)return existing;total+=bytes.length;if(total>MAX||stored.size>=4096)throw Error('Projeto excede limite local.');const ref={hash,size:bytes.length};await store.write(hash+'.bin',bytes);const restored=await store.read(hash+'.bin',bytes.length);if(restored.length!==bytes.length||await digest(restored)!==hash)throw Error('Gravação do recurso não confirmada.');stored.set(hash,ref);return ref}
 // Sequential writes avoid duplicate resource races.
 async function ordered<T,U>(rows:T[],fn:(row:T)=>Promise<U>){const result:U[]=[];for(const row of rows)result.push(await fn(row));return result}
 const attachment=x.attachment?{timeline:x.attachment.timeline,assets:await ordered(x.attachment.assets,put)}:null;
 const pendingTimeline=x.pendingTimeline?{timeline:x.pendingTimeline.timeline,assets:await ordered(x.pendingTimeline.assets,put)}:null;
 const r:DraftRecord={version:1,identity:x.identity,source:await put(x.source),sourceName:x.sourceName,title:x.title,page:x.page,actions:x.actions,effects:x.effects,...(x.links===undefined?{}:{links:x.links}),...(x.textos===undefined?{}:{textos:x.textos}),staged:await ordered(x.staged,async e=>({pageIndex:e.pageIndex,image:await put(e.image),depth:await put(e.depth)})),media:await ordered(x.media,async e=>({pageIndex:e.pageIndex,kind:e.kind,title:e.title,data:await put(e.bytes)})),narration:x.narration?await put(x.narration.audio):null,attachment,pendingTimeline,image:x.image?{name:x.image.name,data:await put(x.image.bytes)}:null,depth:x.depth?{name:x.depth.name,data:await put(x.depth.bytes)}:null};
 const manifest=enc.encode(JSON.stringify(r));if(manifest.length>8*MiB)throw Error('Metadados excedem limite.');
 await store.write('project.json',manifest);const actual=await store.read('project.json',8*MiB);if(await digest(actual)!==await digest(manifest))throw Error('Metadados não confirmados.');
 return r;
}
export async function openCreatorDraft(store:ProjectStore,digest:Digest):Promise<CreatorDraft>{
 const data=await store.read('project.json',8*MiB),r=JSON.parse(dec.decode(data)) as DraftRecord;
 if(!r||r.version!==1||!r.identity||!Array.isArray(r.staged)||r.staged.length>2048||!Array.isArray(r.media)||r.media.length>2048)throw Error('Formato de projeto inválido.');basic(r);
 const cache=new Map<string,Uint8Array>();let total=0;
 async function get(ref:Ref,max=64*MiB){if(!ref||!hex.test(ref.hash)||!Number.isSafeInteger(ref.size)||ref.size<1||ref.size>max)throw Error('Recurso inválido.');const prior=cache.get(ref.hash);if(prior){if(prior.length!==ref.size)throw Error('Tamanho divergente.');return prior}total+=ref.size;if(total>MAX||cache.size>=4096)throw Error('Projeto excede limite.');const bytes=await store.read(ref.hash+'.bin',ref.size);if(bytes.length!==ref.size||await digest(bytes)!==ref.hash)throw Error('Recurso corrompido.');cache.set(ref.hash,bytes);return bytes}
 async function ordered<T,U>(rows:T[],fn:(row:T)=>Promise<U>){const result:U[]=[];for(const row of rows)result.push(await fn(row));return result}
 async function timeline(a:DraftRecord['attachment']){if(!a)return null;if(!Array.isArray(a.assets)||a.assets.length>4096)throw Error('Animação inválida.');return {timeline:a.timeline,assets:await ordered(a.assets,b=>get(b))}}
 const source=await get(r.source,128*MiB);
 const x:CreatorDraft={source,identity:r.identity,sourceName:r.sourceName,title:r.title,page:r.page,actions:r.actions,effects:r.effects,...(r.links===undefined?{}:{links:r.links}),...(r.textos===undefined?{}:{textos:r.textos}),staged:await ordered(r.staged,async e=>({pageIndex:e.pageIndex,image:await get(e.image),depth:await get(e.depth,65536)})),media:await ordered(r.media,async e=>({pageIndex:e.pageIndex,kind:e.kind,title:e.title,bytes:await get(e.data)})),narration:r.narration?await bindApprovedNarration(r.identity,await get(r.narration),digest):null,attachment:await timeline(r.attachment),pendingTimeline:await timeline(r.pendingTimeline),image:r.image?{name:r.image.name,bytes:await get(r.image.data)}:null,depth:r.depth?{name:r.depth.name,bytes:await get(r.depth.data,65536)}:null};
 await validateContent(x,digest);return x;
}
export async function restoreDraftTimeline(a:TimelineAttachment,count:number,localize:(ref:string,bytes:Uint8Array)=>Promise<string>,digest:Digest){const data=new Map<string,Uint8Array>();for(const b of a.assets)data.set('pdfanimado-resource:'+await digest(b),b);return restoreTimeline(a.timeline,a.timeline.pageIndex,count,async ref=>{const bytes=data.get(ref);if(!bytes)throw Error('Recurso ausente.');return {bytes,mime:sniffMime(bytes)}},async(ref,res)=>localize(ref,res.bytes),digest)}

export function draftResourceExtension(bytes:Uint8Array){const mime=sniffMime(bytes);switch(mime){case 'image/png':return 'png';case 'image/jpeg':return 'jpg';case 'image/webp':return 'webp';case 'audio/wav':return 'wav';
 // MP3 e AAC (ADTS) aparecem como audio/mpeg; M4A só de som aparece como video/mp4 e ganha .m4a para o expo-audio.
 case 'audio/mpeg':{const f=detectAudio(bytes);if(f==='mp3'||f==='aac')return f;break}
 case 'video/mp4':{try{m4aDuration(bytes);return 'm4a'}catch{return 'mp4'}}}
 throw Error('Formato de recurso local não qualificado.')}
