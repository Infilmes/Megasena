import {resourceReference,type Digest} from './nativePortableWriter.ts';
import {validateBoundDepth} from './nativeIllustration.ts';
export const illustrationStyles=['Realista','Cinemático','3D','Ilustração','Arte digital','Aquarela'] as const;
export const illustrationRatios=['9:16','16:9','1:1','4:5','3:4'] as const;
export type IllustrationStyle=typeof illustrationStyles[number];
export type IllustrationRatio=typeof illustrationRatios[number];
export function illustrationRequest(prompt:string,style:IllustrationStyle,ratio:IllustrationRatio){
 const text=prompt.trim();if(!text||text.length>12000||!illustrationStyles.includes(style)||!illustrationRatios.includes(ratio))throw Error('Descrição, estilo ou proporção inválidos.');
 return {version:1,language:'pt-BR',prompt:text,style,ratio,status:'NOT_GENERATED'} as const;
}
export function imageExtension(bytes:Uint8Array){const match=(i:number,s:string)=>Array.from(s).every((c,n)=>bytes[i+n]===c.charCodeAt(0));if(bytes.length>=8&&bytes[0]===137&&match(1,'PNG\r\n\x1a\n'))return 'png';if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'jpg';if(bytes.length>=12&&match(0,'RIFF')&&match(8,'WEBP'))return 'webp';throw Error('Selecione PNG, JPEG ou WebP.')}
export type IllustrationArchiveStore={write:(name:string,bytes:Uint8Array)=>Promise<void>;read:(name:string)=>Promise<Uint8Array>};
export async function saveIllustrationImage(store:IllustrationArchiveStore,image:Uint8Array,digest:Digest){if(!image.length||image.length>64*1024*1024)throw Error('Imagem fora do limite.');const name='image.'+imageExtension(image),hash=await resourceReference(image,digest);await store.write(name,image);if(await resourceReference(await store.read(name),digest)!==hash)throw Error('Cópia da imagem não confirmada.');return {name,hash}}
export async function archiveIllustrationPair(store:IllustrationArchiveStore,image:Uint8Array,depth:Uint8Array,digest:Digest){
 if(!image.length||image.length>64*1024*1024||!depth.length||depth.length>65536)throw Error('Recursos fora do limite.');
 const imageRef=await resourceReference(image,digest),depthRef=await resourceReference(depth,digest);validateBoundDepth(image,depth,imageRef);
 const saved=await saveIllustrationImage(store,image,digest);await store.write('depth.json',depth);if(await resourceReference(await store.read('depth.json'),digest)!==depthRef)throw Error('Cópia da profundidade não confirmada.');
 return {imageName:saved.name,depthName:'depth.json',imageRef,depthRef,approvalStatus:'PENDING'} as const;
}

export type NeuralResultInput={name:string;bytes:Uint8Array};
export async function identifyNeuralResult(inputs:readonly NeuralResultInput[],digest:Digest){
 if(inputs.length!==2)throw Error('Selecione uma imagem e seu mapa de profundidade neural.');
 const maps=inputs.filter(item=>/\.json$/i.test(item.name)),photos=inputs.filter(item=>! /\.json$/i.test(item.name));
 if(maps.length!==1||photos.length!==1)throw Error('Selecione exatamente uma imagem e um mapa JSON.');
 const image=photos[0].bytes,depth=maps[0].bytes;
 if(!image.length||image.length>64*1024*1024||!depth.length||depth.length>65536)throw Error('Recursos fora do limite.');
 imageExtension(image);validateBoundDepth(image,depth,await resourceReference(image,digest));
 return {image,depth};
}
export function recentNeuralArchives<T extends {name:string;modificationTime?:number|null}>(directories:readonly T[]){
 return directories.filter(d=>/^illustration-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(d.name)).sort((a,b)=>(b.modificationTime??0)-(a.modificationTime??0)||a.name.localeCompare(b.name));
}
