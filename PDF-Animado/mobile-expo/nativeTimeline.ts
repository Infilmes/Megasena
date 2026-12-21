import {validate,properties,layerKind,validateSettings,type Timeline,type Layer,type Property,type Easing,type Curve,type Effect,type Book3D,type Settings,type Depth3D,type Telao3D,depthMotions} from './timelineModel.ts';
import {PERSONAGENS,type Personagem} from './telaoCena.ts';
import {validarCenaCriada,type CenaCriada} from './telaoCriado.ts';
import {detectAudio,animarAudioDuration,type AnimarAudioFormat} from './animarAudio.ts';
import {resourceReference,type Digest} from './nativePortableWriter.ts';
import {validateTimedAudio,wavDuration,type TimedAudio} from './timedAudio.ts';
import {mp4Duration} from './timedVideo.ts';
import {sniffMime} from '../extensions/pdf-animado-webext/portablePublication.mjs';
const FORMAT='expo-page-timeline-v1',REF=/^pdfanimado-resource:[a-f0-9]{64}$/;
const MAX_IMAGE=64*1024*1024,MAX_TOTAL=128*1024*1024;
const validMime=(mime:unknown)=>mime==='image/png'||mime==='image/jpeg'||mime==='image/webp';
const propertiesWire:Record<Property,string>={x:'X',y:'Y',scale:'SCALE',rotation:'ROTATION',opacity:'OPACITY'};
const easeWire:Record<Easing,string>={linear:'LINEAR',in:'EASE_IN',out:'EASE_OUT',inout:'EASE_IN_OUT'};
type WireKey={timeMs:number;value:number;easing:string;curve?:{x1:number;y1:number;x2:number;y2:number}};
type WireKind='TEXT'|'IMAGE'|'EFFECT'|'BOOK3D'|'DEPTH3D'|'TELAO3D';
// Telão 3D: só o personagem viaja no PDF (a cena 3D é refeita pelo tempo no leitor, sem imagens).
type WireTelao3D={character:Personagem}|{created:CenaCriada};
// 3D a olho nu: a foto vai em imagePath e o mapa de profundidade (PNG cinza) em depth3d.mapPath, ambos pelo SHA-256.
type WireDepth3D={amount:number;motion:Depth3D['motion'];mapPath:string};
type WireLayer={id:string;name:string;kind:WireKind;text:string;imagePath?:string;effect?:Effect;book?:Book3D;depth3d?:WireDepth3D;telao3d?:WireTelao3D;visible:boolean;startMs:number;endMs:number;tracks:{property:string;keys:WireKey[]}[]};
// Áudio comprimido (MP3, AAC/ADTS, M4A) leva audioFormat; WAV e vídeo MP4 ficam como antes (sem o campo), então PDFs antigos continuam idênticos.
export type CompressedAudio='mp3'|'aac'|'m4a';
export type WireMedia=TimedAudio&{audioFormat?:CompressedAudio};
/** positions:'FRAME' = x/y proporcionais ao quadro. PDFs antigos não têm o campo (posição em pixels) e são convertidos ao abrir. */
export type PortableTimeline={format:typeof FORMAT;pageIndex:number;durationMs:number;layers:WireLayer[];media:WireMedia[];settings?:Settings;positions?:'FRAME'};
const compressed:readonly string[]=['mp3','aac','m4a'];
/** MIME que o leitor de publicação deduz dos bytes (sniffMime) para cada formato: ADTS começa com 0xFFF e é lido como audio/mpeg; M4A tem ftyp. */
const sniffedAs:Record<CompressedAudio,string>={mp3:'audio/mpeg',aac:'audio/mpeg',m4a:'video/mp4'};
/** MIME real do formato, entregue a localize() para o arquivo ganhar a extensão certa e o expo-audio tocar. */
export const audioMime:Record<CompressedAudio,string>={mp3:'audio/mpeg',aac:'audio/aac',m4a:'audio/mp4'};
/** Extensão do arquivo local para cada MIME de recurso da animação. */
export function timelineResourceExtension(mime:string|null){switch(mime){case 'image/png':return 'png';case 'image/jpeg':return 'jpg';case 'image/webp':return 'webp';case 'audio/wav':return 'wav';case 'video/mp4':return 'mp4';case 'audio/mpeg':return 'mp3';case 'audio/aac':return 'aac';case 'audio/mp4':return 'm4a';default:throw Error('Formato de recurso da animação não suportado.')}}
const wireKind:Record<ReturnType<typeof layerKind>,WireKind>={text:'TEXT',image:'IMAGE',effect:'EFFECT',book3d:'BOOK3D',depth3d:'DEPTH3D',telao3d:'TELAO3D'};
export type TimelineAttachment={timeline:PortableTimeline;assets:Uint8Array[]};
export async function resolveTimelineAttachment(
  attached:TimelineAttachment|null, pending:Timeline|null, priorTimeline:unknown,
  pageIndex:number, pageCount:number, readLocal:(uri:string)=>Promise<Uint8Array>, digest:Digest,
):Promise<TimelineAttachment|null> {
  if (attached || !pending || priorTimeline !== undefined) return attached;
  return buildTimelineAttachment(pending,pageIndex,pageCount,readLocal,digest);
}
type Resource={bytes:Uint8Array;mime:string|null};
function requirePage(pageIndex:number,pageCount:number){if(!Number.isSafeInteger(pageCount)||pageCount<1||pageCount>100000||!Number.isSafeInteger(pageIndex)||pageIndex<0||pageIndex>=pageCount)throw Error('Página de animação inválida.')}
function requireLayer(l:Layer){if(typeof l.id!=='string'||!l.id.trim()||l.id.length>240||typeof l.name!=='string'||l.name.length>240||typeof l.visible!=='boolean'||typeof l.text!=='string'||l.text.length>20000||!l.tracks||typeof l.tracks!=='object'||Array.isArray(l.tracks)||Object.keys(l.tracks).some(k=>!properties.includes(k as Property)))throw Error('Camada de animação inválida.')}
export async function buildTimelineAttachment(t:Timeline,pageIndex:number,pageCount:number,readLocal:(uri:string)=>Promise<Uint8Array>,digest:Digest):Promise<TimelineAttachment>{
 requirePage(pageIndex,pageCount);validate(t);if(!t.layers.length&&!t.media?.length)throw Error('Adicione ao menos uma camada ou faixa de áudio.');
 const assets=new Map<string,Uint8Array>();let total=0;const layers:WireLayer[]=[];
 for(const l of t.layers){requireLayer(l);let imagePath:string|undefined;
  if(l.image){if(!l.image.startsWith('file:///'))throw Error('Imagem não local.');const bytes=await readLocal(l.image);if(bytes.length<1||bytes.length>MAX_IMAGE||!validMime(sniffMime(bytes)))throw Error('Imagem de animação inválida.');imagePath=await resourceReference(bytes,digest);if(!assets.has(imagePath)){total+=bytes.length;if(total>MAX_TOTAL)throw Error('Limite de imagens da animação excedido.');assets.set(imagePath,Uint8Array.from(bytes))}}
  const kind=wireKind[layerKind(l)];if(kind==='EFFECT'&&imagePath)throw Error('Efeito não leva imagem.');
  let depth3d:WireDepth3D|undefined;
  if(kind==='DEPTH3D'){const d=l.depth3d!,bytes=await readLocal(d.map);if(!imagePath||bytes.length<1||bytes.length>MAX_IMAGE||sniffMime(bytes)!=='image/png')throw Error('Mapa de profundidade inválido.');const mapPath=await resourceReference(bytes,digest);if(!assets.has(mapPath)){total+=bytes.length;if(total>MAX_TOTAL)throw Error('Limite de imagens da animação excedido.');assets.set(mapPath,Uint8Array.from(bytes))}depth3d={amount:d.amount,motion:d.motion,mapPath}}
  layers.push({id:l.id,name:l.name,kind:kind==='IMAGE'&&!imagePath?'TEXT':kind,text:l.text,...(imagePath?{imagePath}:{}),...(kind==='EFFECT'?{effect:{type:l.effect!.type,amount:l.effect!.amount}}:{}),...(kind==='BOOK3D'?{book:{turns:l.book!.turns}}:{}),...(depth3d?{depth3d}:{}),...(kind==='TELAO3D'?{telao3d:l.telao3d!.criado?{created:l.telao3d!.criado}:{character:l.telao3d!.personagem!}}:{}),visible:l.visible,startMs:l.start,endMs:l.end,tracks:properties.filter(p=>(l.tracks[p]?.length??0)>0).map(p=>({property:propertiesWire[p],keys:l.tracks[p]!.map(k=>({timeMs:k.time,value:k.value,easing:easeWire[k.ease],...(k.curve?{curve:{x1:k.curve[0],y1:k.curve[1],x2:k.curve[2],y2:k.curve[3]}}:{})}))}))});
 }
 const media:WireMedia[]=[];
 for(const clip of t.media??[]){const bytes=await readLocal(clip.localPath);if(bytes.length<1||bytes.length>MAX_IMAGE)throw Error('Áudio da timeline inválido.');
  let audioFormat:CompressedAudio|undefined;
  if(clip.kind==='VIDEO'){if(sniffMime(bytes)!=='video/mp4'||mp4Duration(bytes)!==clip.sourceDurationMs)throw Error('Vídeo da timeline inválido.')}
  else{let found:AnimarAudioFormat,ms:number;try{({format:found,ms}=animarAudioDuration(bytes))}catch(e){throw Error('Áudio da timeline inválido: '+(e instanceof Error?e.message:String(e)))}
   if(ms!==clip.sourceDurationMs)throw Error('Áudio da timeline inválido (duração mudou).');
   if(found==='wav'){if(sniffMime(bytes)!=='audio/wav')throw Error('Áudio da timeline inválido.')}
   else{audioFormat=found;if(sniffMime(bytes)!==sniffedAs[found])throw Error('Áudio '+found.toUpperCase()+' com dados antes do primeiro quadro: regrave o arquivo para enviar ao PDF.')}}
  const localPath=await resourceReference(bytes,digest);if(!assets.has(localPath)){total+=bytes.length;if(total>MAX_TOTAL)throw Error('Limite de recursos da animação excedido.');assets.set(localPath,Uint8Array.from(bytes))}
  const {audioFormat:_old,...plain}=clip as WireMedia;media.push({...plain,localPath,...(audioFormat?{audioFormat}:{})})}
 const settings=t.settings?validateSettings({fps:t.settings.fps,background:t.settings.background,aspect:t.settings.aspect}):undefined;
 return {timeline:{format:FORMAT,pageIndex,durationMs:t.duration,layers,media,...(settings?{settings}:{}),...(t.posicao==='quadro'?{positions:'FRAME' as const}:{})},assets:[...assets.values()]};
}
export function timelineOnPage(raw:unknown,page:number,pageCount:number):boolean{if(!raw||typeof raw!=='object')return false;const t=raw as Partial<PortableTimeline>;return t.format===FORMAT&&t.pageIndex===page&&Number.isSafeInteger(page)&&page>=0&&page<pageCount}
export async function restoreTimeline(raw:unknown,page:number,pageCount:number,read:(ref:string)=>Promise<Resource>,localize:(ref:string,resource:Resource)=>Promise<string>,digest:Digest):Promise<Timeline>{
 requirePage(page,pageCount);if(!timelineOnPage(raw,page,pageCount))throw Error('Animação não vinculada à página.');
 const t=raw as PortableTimeline;if(!Array.isArray(t.layers)||t.layers.length>200||!Array.isArray(t.media)||(!t.layers.length&&!t.media.length))throw Error('Composição inválida ou mídia temporal não suportada.');
 const layers:Layer[]=[],cache=new Map<string,string>();let total=0;
 for(const w of t.layers){if(!w||!['TEXT','IMAGE','EFFECT','BOOK3D','DEPTH3D','TELAO3D'].includes(w.kind)||!Array.isArray(w.tracks)||w.tracks.length>5)throw Error('Camada portátil inválida.');const tracks:Layer['tracks']={};const used=new Set<Property>();
  for(const tr of w.tracks){const prop=properties.find(p=>propertiesWire[p]===tr.property);if(!prop||used.has(prop)||!Array.isArray(tr.keys)||tr.keys.length>10000)throw Error('Trilha inválida.');used.add(prop);tracks[prop]=tr.keys.map(k=>{const easing=(Object.keys(easeWire) as Easing[]).find(e=>easeWire[e]===k.easing);if(!easing)throw Error('Interpolação inválida.');const c=k.curve;return {time:k.timeMs,value:k.value,ease:easing,...(c?{curve:[c.x1,c.y1,c.x2,c.y2] as Curve}:{})}})}
  const l:Layer={id:w.id,name:w.name,text:w.text,visible:w.visible,start:w.startMs,end:w.endMs,tracks};requireLayer(l);
  if(w.kind==='EFFECT'){const e=w.effect;if(!e||typeof e!=='object'||Object.keys(e).sort().join()!=='amount,type'||w.book!==undefined)throw Error('Efeito portátil inválido.');l.kind='effect';l.effect={type:e.type,amount:e.amount}}
  else if(w.kind==='BOOK3D'){const b=w.book;if(!b||typeof b!=='object'||Object.keys(b).join()!=='turns'||w.effect!==undefined)throw Error('Livro 3D portátil inválido.');l.kind='book3d';l.book={turns:b.turns}}
  else if(w.kind==='DEPTH3D'){const d=w.depth3d;if(!d||typeof d!=='object'||Object.keys(d).sort().join()!=='amount,mapPath,motion'||w.effect!==undefined||w.book!==undefined||typeof d.mapPath!=='string'||!REF.test(d.mapPath)||!(depthMotions as readonly string[]).includes(d.motion))throw Error('3D a olho nu portátil inválido.');
   const res=await read(d.mapPath);if(res.bytes.length<1||res.bytes.length>MAX_IMAGE||res.mime!=='image/png'||sniffMime(res.bytes)!=='image/png'||await resourceReference(res.bytes,digest)!==d.mapPath)throw Error('Mapa de profundidade corrompido.');
   let map=cache.get(d.mapPath);if(!map){total+=res.bytes.length;if(total>MAX_TOTAL)throw Error('Limite de imagens excedido.');map=await localize(d.mapPath,res);if(!map.startsWith('file:///'))throw Error('Cache não local.');cache.set(d.mapPath,map)}
   l.kind='depth3d';l.depth3d={amount:d.amount,motion:d.motion,map}}
  else if(w.kind==='TELAO3D'){const c=w.telao3d as Record<string,unknown>|undefined;if(!c||typeof c!=='object'||w.effect!==undefined||w.book!==undefined||w.depth3d!==undefined)throw Error('Telão 3D portátil inválido.');l.kind='telao3d';
   if(Object.keys(c).join()==='created'){if(w.imagePath===undefined)throw Error('Telão 3D portátil inválido.');let cena:CenaCriada;try{cena=validarCenaCriada(JSON.parse(JSON.stringify(c.created)))}catch{throw Error('Telão 3D portátil inválido.')}l.telao3d={criado:cena}}
   else{if(Object.keys(c).join()!=='character'||!(PERSONAGENS as readonly string[]).includes(c.character as string)||w.imagePath!==undefined)throw Error('Telão 3D portátil inválido.');l.telao3d={personagem:c.character as Personagem}}}
  if(w.kind!=='TELAO3D'&&w.telao3d!==undefined)throw Error('Camada portátil inválida.');
  if(w.kind!=='DEPTH3D'&&w.depth3d!==undefined)throw Error('Camada portátil inválida.');
  if(w.kind==='TEXT'||w.kind==='IMAGE'){if(w.effect!==undefined||w.book!==undefined)throw Error('Camada portátil inválida.')}
  if(w.kind==='IMAGE'||w.kind==='DEPTH3D'||((w.kind==='BOOK3D'||w.kind==='TELAO3D')&&w.imagePath!==undefined)){const ref=w.imagePath;if(typeof ref!=='string'||!REF.test(ref))throw Error('Referência externa recusada.');let uri=cache.get(ref);if(!uri){const res=await read(ref);if(res.bytes.length<1||res.bytes.length>MAX_IMAGE||!validMime(res.mime)||sniffMime(res.bytes)!==res.mime||await resourceReference(res.bytes,digest)!==ref)throw Error('Imagem de animação corrompida.');total+=res.bytes.length;if(total>MAX_TOTAL)throw Error('Limite de imagens excedido.');uri=await localize(ref,res);if(!uri.startsWith('file:///'))throw Error('Cache não local.');cache.set(ref,uri)}l.image=uri}
  else if(w.imagePath!==undefined)throw Error('Referência de imagem inesperada.');
  layers.push(l);
 }
 const media:TimedAudio[]=[];for(const clip of validateTimedAudio(t.durationMs,t.media,true) as WireMedia[]){const ref=clip.localPath,res=await read(ref),fmt=clip.audioFormat;
  if(fmt!==undefined&&(clip.kind==='VIDEO'||!compressed.includes(fmt)))throw Error('Formato de áudio portátil inválido.');
  if(res.bytes.length<1||res.bytes.length>MAX_IMAGE||await resourceReference(res.bytes,digest)!==ref)throw Error('Áudio da timeline corrompido.');
  let ok:boolean;try{ok=fmt?res.mime===sniffedAs[fmt]&&detectAudio(res.bytes)===fmt&&animarAudioDuration(res.bytes).ms===clip.sourceDurationMs:res.mime===(clip.kind==='VIDEO'?'video/mp4':'audio/wav')&&(clip.kind==='VIDEO'?mp4Duration(res.bytes):wavDuration(res.bytes))===clip.sourceDurationMs}catch{ok=false}
  if(!ok)throw Error('Áudio da timeline corrompido.');
  let uri=cache.get(ref);if(!uri){total+=res.bytes.length;if(total>MAX_TOTAL)throw Error('Limite de recursos excedido.');uri=await localize(ref,fmt?{bytes:res.bytes,mime:audioMime[fmt]}:res);if(!uri.startsWith('file:///'))throw Error('Cache não local.');cache.set(ref,uri)}
  const {audioFormat:_f,...plain}=clip;media.push({...plain,localPath:uri})}
 let settings:Settings|undefined;if(t.settings!==undefined){const c=t.settings;if(!c||typeof c!=='object'||Object.keys(c).sort().join()!=='aspect,background,fps')throw Error('Ajustes portáteis inválidos.');settings=validateSettings({fps:c.fps,background:c.background,aspect:c.aspect})}
 if(t.positions!==undefined&&t.positions!=='FRAME')throw Error('Formato de posição portátil inválido.');
 return validate({duration:t.durationMs,layers,...(media.length?{media}:{}),...(settings?{settings}:{}),...(t.positions==='FRAME'?{posicao:'quadro' as const}:{})});
}
export async function verifyTimelineAttachment(raw:unknown,pageCount:number,attachment:TimelineAttachment|null,read:(ref:string)=>Promise<Resource>,digest:Digest){
 if(!attachment){if(raw!==undefined)throw Error('Animação inesperada.');return}
 if(JSON.stringify(raw)!==JSON.stringify(attachment.timeline))throw Error('Composição exportada divergente.');
 const expected=new Map<string,Uint8Array>();for(const bytes of attachment.assets)expected.set(await resourceReference(bytes,digest),bytes);
 await restoreTimeline(raw,attachment.timeline.pageIndex,pageCount,async ref=>{const res=await read(ref),bytes=expected.get(ref);if(!bytes||bytes.length!==res.bytes.length||bytes.some((v,i)=>v!==res.bytes[i]))throw Error('Imagem não restaurada.');return res},async ref=>'file:///verified-'+ref.slice('pdfanimado-resource:'.length),digest);
}
