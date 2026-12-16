import {resourceReference,type Digest} from './nativePortableWriter.ts';
import {validateBoundDepth} from './nativeIllustration.ts';
export type StagedIllustration={pageIndex:number;image:Uint8Array;depth:Uint8Array};
export async function buildIllustrationBatch(pageCount:number,entries:readonly StagedIllustration[],digest:Digest){
 if(!Number.isSafeInteger(pageCount)||pageCount<1||pageCount>100000||entries.length<1||entries.length>2048)throw Error('Quantidade de páginas ou ilustrações inválida.');
 const seen=new Set<number>(),resources=new Map<string,Uint8Array>();let total=0;
 const illustrations=[];
 for(const e of [...entries].sort((a,b)=>a.pageIndex-b.pageIndex)){
  if(!Number.isSafeInteger(e.pageIndex)||e.pageIndex<0||e.pageIndex>=pageCount||seen.has(e.pageIndex))throw Error('Página inválida ou duplicada.');
  seen.add(e.pageIndex);
  if(e.image.length<1||e.image.length>64*1024*1024||e.depth.length>65536)throw Error('Recurso fora do limite seguro.');
  const localImagePath=await resourceReference(e.image,digest),depthMapPath=await resourceReference(e.depth,digest);
  validateBoundDepth(e.image,e.depth,localImagePath,e.pageIndex,true);
  for(const [ref,bytes] of [[localImagePath,e.image],[depthMapPath,e.depth]] as const){if(!resources.has(ref)){total+=bytes.length;if(total>128*1024*1024)throw Error('Limite de recursos excedido.');resources.set(ref,bytes)}}
  illustrations.push({pageIndex:e.pageIndex,approvalStatus:'PENDING',localImagePath,depthMapPath,presentationMs:4000,closeOnTap:true,autoReopen:false});
 }
 return {illustrations,assets:[...resources.values()]};
}
