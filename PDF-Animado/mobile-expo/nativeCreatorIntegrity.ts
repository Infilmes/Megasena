import {PDFDocument} from 'pdf-lib';
import {resourceReference,type Digest} from './nativePortableWriter.ts';
import {loadIllustration,validateBoundDepth} from './nativeIllustration.ts';
import type {StagedIllustration} from './nativeIllustrationBatch.ts';
import type {Publication} from './nativePublication';
export type SourceIdentity={sha256:string;pageCount:number;size:number};
export async function identifySource(bytes:Uint8Array,digest:Digest):Promise<SourceIdentity>{
 const pdf=await PDFDocument.load(bytes),pageCount=pdf.getPageCount();
 if(!Number.isSafeInteger(pageCount)||pageCount<1||pageCount>100000)throw Error('Quantidade de páginas inválida.');
 return {sha256:await digest(bytes),pageCount,size:bytes.length};
}
export async function verifySource(bytes:Uint8Array,expected:SourceIdentity,digest:Digest){
 const actual=await identifySource(bytes,digest);
 if(actual.sha256!==expected.sha256||actual.pageCount!==expected.pageCount||actual.size!==expected.size)throw Error('O PDF original mudou desde a seleção. Importe novamente para preservar a associação das páginas.');
 return actual;
}
const equals=(a:Uint8Array,b:Uint8Array)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
export async function verifyReviewExport(pub:Publication,source:SourceIdentity,entries:readonly StagedIllustration[],digest:Digest){
 if(pub.manifest.pageCount!==source.pageCount||pub.manifest.reviewOnly!==true||pub.manifest.releaseApproved!==false||pub.manifest.illustrations?.length!==entries.length)throw Error('Manifesto de revisão não corresponde à exportação.');
 for(const e of entries){
  const imageRef=await resourceReference(e.image,digest),depthRef=await resourceReference(e.depth,digest);
  const expected=validateBoundDepth(e.image,e.depth,imageRef,e.pageIndex,true);
  const actual=await loadIllustration(pub,e.pageIndex,true);
  if(!actual||!equals(actual.photo,e.image)||!equals(actual.depth.data,expected.depth.data)||actual.pending!==true)throw Error('Ilustração não restaurada na página '+(e.pageIndex+1));
  if(!equals((await pub.readResource(depthRef)).bytes,e.depth)||await loadIllustration(pub,e.pageIndex,false)!==null)throw Error('Profundidade ou aprovação inválida na página '+(e.pageIndex+1));
 }
}
