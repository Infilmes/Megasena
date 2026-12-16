import {resourceReference,type Digest} from './nativePortableWriter.ts';
type Manifest=Record<string,unknown>;
export type RevisionSource={version:number;resourceHashes:readonly string[];manifest:{pageCount:number};readResource:(ref:string)=>Promise<{bytes:Uint8Array;mime:string|null}>};
const prefix='pdfanimado-resource:',hash=/^[a-f0-9]{64}$/;
const array=(v:unknown)=>{if(v===undefined||v===null)return [];if(!Array.isArray(v))throw Error('Coleção anterior inválida.');return v};
const json=(m:unknown)=>JSON.stringify(m);
export function withoutManifestDigest(m:object):Manifest{const result={...m} as Manifest;delete result.contentSha256;return result}
function combine(old:unknown,next:unknown,key:(row:Record<string,unknown>)=>string){const rows=[...array(old)],seen=new Set<string>();for(const row of rows){if(!row||typeof row!=='object'||Array.isArray(row))throw Error('Recurso anterior inválido.');const id=key(row);if(seen.has(id))throw Error('Recursos anteriores ambíguos.');seen.add(id)}for(const row of array(next)){if(!row||typeof row!=='object'||Array.isArray(row))throw Error('Recurso novo inválido.');const id=key(row);if(seen.has(id))throw Error('Recurso existente protegido: não sobrescreva.');seen.add(id);rows.push(row)}return rows}
export async function prepareRevision(previous:RevisionSource,patch:Manifest,assets:readonly Uint8Array[],digest:Digest){
 if(previous.version!==2||previous.manifest.pageCount!==patch.pageCount||!Array.isArray(previous.resourceHashes)||previous.resourceHashes.length>4096)throw Error('Publicação anterior incompatível.');
 const base=withoutManifestDigest(previous.manifest),next:Manifest={...base,...patch,reviewOnly:true,releaseApproved:false};
 // Preserve old assets and approvals, append new ones; never silently replace protected data.
 for(const [field,ref] of [['illustrations',''],['audioTracks','localAudioPath'],['videoClips','localVideoPath'],['narrations','voiceId']] as const){
  if(base[field]!==undefined||patch[field]!==undefined)next[field]=combine(base[field],patch[field],row=>{if(!Number.isSafeInteger(row.pageIndex)||Number(row.pageIndex)<0||Number(row.pageIndex)>=previous.manifest.pageCount)throw Error('Página anterior inválida.');return String(row.pageIndex)+':'+(ref?String(row[ref]):'')});
 }
 if(base.timeline!==undefined){if(patch.timeline!==undefined)throw Error('A animação anterior está preservada; não é permitido substituí-la nesta revisão.');next.timeline=base.timeline}
 const resources=new Map<string,Uint8Array>();let total=0;
 async function add(bytes:Uint8Array,expected?:string){if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>64*1024*1024)throw Error('Recurso inválido.');const id=await resourceReference(bytes,digest);if(expected&&id!==expected)throw Error('Recurso anterior não corresponde ao hash.');if(!resources.has(id)){total+=bytes.length;if(total>128*1024*1024||resources.size>=4096)throw Error('Limite de recursos excedido.');resources.set(id,Uint8Array.from(bytes))}}
 const seen=new Set<string>();for(const h of previous.resourceHashes){if(!hash.test(h)||seen.has(h))throw Error('Tabela anterior inválida.');seen.add(h);const ref=prefix+h,res=await previous.readResource(ref);await add(res.bytes,ref)}
 for(const bytes of assets)await add(bytes);
 return {manifest:next,assets:[...resources.values()],references:[...resources.keys()]};
}
export async function verifyRevision(actual:RevisionSource,expected:Awaited<ReturnType<typeof prepareRevision>>,digest:Digest){
 if(actual.version!==2||json(withoutManifestDigest(actual.manifest))!==json(expected.manifest))throw Error('Manifesto revisado divergente.');
 const actualRefs=actual.resourceHashes.map(h=>prefix+h).sort();if(json(actualRefs)!==json([...expected.references].sort()))throw Error('Tabela revisada divergente.');
 for(let i=0;i<expected.references.length;i++){const ref=expected.references[i],res=await actual.readResource(ref),bytes=expected.assets[i];if(await resourceReference(res.bytes,digest)!==ref||res.bytes.length!==bytes.length||res.bytes.some((v,j)=>v!==bytes[j]))throw Error('Recurso da revisão não recuperado.')}
}
