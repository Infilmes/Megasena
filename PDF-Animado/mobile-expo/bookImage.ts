import {coverMime,type CoverDesign} from './bookCover.ts';
import {identifyNeuralResult} from './localIllustration.ts';
import type {Digest} from './nativePortableWriter.ts';
export type BookImage={uri:string;mime:CoverDesign['mime'];sha256:string;caption:string;widthPercent:number};
export function validateBookImage(raw:unknown):BookImage{const v=raw as BookImage;if(!v||typeof v.uri!=='string'||!v.uri.startsWith('file:///')||v.uri.length>2048||!['image/png','image/jpeg'].includes(v.mime)||!(/^[a-f0-9]{64}$/).test(v.sha256)||typeof v.caption!=='string'||v.caption.length>500||!Number.isFinite(v.widthPercent)||v.widthPercent<25||v.widthPercent>100)throw Error('Imagem interna inválida.');return v}
export async function readBookImage(v:BookImage,read:(uri:string)=>Promise<Uint8Array>,digest:Digest){validateBookImage(v);const bytes=await read(v.uri);if(coverMime(bytes)!==v.mime||await digest(bytes)!==v.sha256)throw Error('Imagem interna alterada.');return bytes}
export async function bookImageFromNeuralArchive(uri:string, photo:Uint8Array, depth:Uint8Array, digest:Digest):Promise<BookImage> {
  if (photo.length > 16 * 1024 * 1024) throw Error('Imagem interna fora do limite.');
  const mime = coverMime(photo);
  await identifyNeuralResult([{name:'image',bytes:photo},{name:'depth.json',bytes:depth}],digest);
  return validateBookImage({uri,mime,sha256:await digest(photo),caption:'',widthPercent:100});
}
export function bookImageSize(width:number,height:number,usable:number,maxHeight:number,percent:number){if([width,height,usable,maxHeight].some(v=>!Number.isFinite(v)||v<=0)||!Number.isFinite(percent)||percent<25||percent>100||width*height>24000000)throw Error('Dimensões de imagem inválidas.');const scale=Math.min(usable*percent/100/width,maxHeight/height);return {width:width*scale,height:height*scale}}
