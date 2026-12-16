import { File, Paths } from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import { Unzlib, strFromU8, strToU8 } from 'fflate';
import { openPortablePublicationSource } from '../extensions/pdf-animado-webext/portablePublication.mjs';
import {localMediaMime,type PageMedia} from './nativePageMedia';

export type Resource={bytes:Uint8Array;mime:string};
export type Track={pageIndex:number;voiceId:string;voiceName:string;sampleWavPath:string;approvalStatus?:string;sourceTextSHA256?:string};
export type Publication={version:number;contentSha256:string;resourceHashes?:string[];manifest:{title?:string;pageCount:number;pageTexts?:Record<string,string>;reviewOnly?:boolean;releaseApproved?:boolean;narrations?:Track[];illustrations?:unknown[];audioTracks?:unknown[];videoClips?:unknown[];timeline?:unknown;pageActions?:unknown[];pageEffects?:unknown[];pageLinks?:unknown[]};readResource(ref:string):Promise<Resource>};
const prefix='pdfanimado-resource:';
export function inflateBounded(input:Uint8Array,max:number):Uint8Array {
  let total=0;const chunks:Uint8Array[]=[];
  const stream=new Unzlib((chunk)=>{total+=chunk.length;if(total>max)throw Error('Manifesto excede limite de descompressão');chunks.push(chunk.slice())});
  // Bound per-push expansion as well as cumulative output.
  for(let i=0;i<input.length;i+=1024)stream.push(input.subarray(i,i+1024),i+1024>=input.length);
  const output=new Uint8Array(total);let at=0;for(const chunk of chunks){output.set(chunk,at);at+=chunk.length}return output;
}
async function sha256(bytes:Uint8Array){const value=await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256,Uint8Array.from(bytes));return Array.from(new Uint8Array(value),b=>b.toString(16).padStart(2,'0')).join('')}
export async function openLocalPublication(uri:string):Promise<Publication|null>{
  if(!uri.startsWith('file://'))throw Error('Importe uma cópia local do PDF.');
  const file=new File(uri),size=file.size;
  if(!Number.isSafeInteger(size)||size<5)throw Error('Arquivo local inválido.');
  const source={size,read:async(start:number,end:number)=>{
    if(file.size!==size)throw Error('Arquivo alterado durante leitura.');
    const handle=file.open();try{handle.offset=start;return await handle.readBytes(end-start)}finally{await handle.close()}
  }};
  const result=await openPortablePublicationSource(source,{sha256,inflate:inflateBounded,encodeUTF8:strToU8,decodeUTF8:(bytes:Uint8Array)=>{const value=strFromU8(bytes),round=strToU8(value);if(round.length!==bytes.length||round.some((v,i)=>v!==bytes[i]))throw Error('UTF8 inválido');return value}});
  if(!result)return null;
  if(!Number.isSafeInteger(result.manifest.pageCount)||result.manifest.pageCount<1||result.manifest.pageCount>100000)throw Error('Quantidade de páginas inválida.');
  return result as Publication;
}
export async function localAudioFile(pub:Publication,track:Track){
  const resource=await pub.readResource(track.sampleWavPath);
  const ext=resource.mime==='audio/wav'?'wav':resource.mime==='audio/mpeg'?'mp3':null;
  if(!ext)throw Error('Formato de áudio não qualificado no leitor nativo.');
  const digest=track.sampleWavPath.slice(prefix.length);
  if(!/^[a-f0-9]{64}$/.test(digest)||await sha256(resource.bytes)!==digest)throw Error('Integridade de áudio inválida.');
  const file=new File(Paths.cache,'pdfanimado-'+digest+'.'+ext);
  // Re-write only a content-addressed private cache entry, never the source PDF.
  if(!file.exists)file.create();
  await file.write(resource.bytes);
  return file.uri;
}

export async function localMediaFile(pub:Publication,entry:PageMedia){
 const resource=await pub.readResource(entry.reference);
 if(!localMediaMime(entry.kind,resource.mime))throw Error('Tipo de mídia incompatível.');
 const digest=entry.reference.slice(prefix.length);
 if(!/^[a-f0-9]{64}$/.test(digest)||await sha256(resource.bytes)!==digest)throw Error('Integridade de mídia inválida.');
 const ext=resource.mime==='audio/wav'?'wav':resource.mime==='audio/mpeg'?'mp3':'mp4';
 const file=new File(Paths.cache,'pdfanimado-'+digest+'.'+ext);if(!file.exists)file.create();await file.write(resource.bytes);return file.uri;
}
