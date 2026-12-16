import { strFromU8 } from 'fflate';
import { validateDepth,type DepthField } from '../packages/visual-engine/src/nakedEyeMath.ts';
import type { Publication } from './nativePublication';
const prefix='pdfanimado-resource:',ref=/^pdfanimado-resource:[a-f0-9]{64}$/;
const model='fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d';
type Illustration={pageIndex:number;approvalStatus:string;localImagePath:string;depthMapPath:string};
export type NativeIllustration={photo:Uint8Array;depth:DepthField;page:number;pending:boolean};
export function selectIllustration(pub:Publication,page:number,pending=false){
 const eligible=(pub.manifest.illustrations??[]).filter((value):value is Illustration=>{
  if(!value||typeof value!=='object')return false;
  const v=value as Illustration;
  return v.pageIndex===page&&ref.test(v.localImagePath)&&ref.test(v.depthMapPath)&&(v.approvalStatus==='APPROVED'&&!pending||v.approvalStatus==='PENDING'&&pending&&pub.manifest.reviewOnly===true&&pub.manifest.releaseApproved===false)
 });
 return eligible.length===1?eligible[0]:null;
}
function decodeSamples(s:string){
 if(!/^[A-Za-z0-9+/]{12288}$/.test(s))throw Error('Amostras inválidas');
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',result=new Uint8Array(9216);
 for(let i=0,o=0;i<s.length;i+=4){const value=(alphabet.indexOf(s[i])<<18)|(alphabet.indexOf(s[i+1])<<12)|(alphabet.indexOf(s[i+2])<<6)|alphabet.indexOf(s[i+3]);result[o++]=(value>>>16)&255;result[o++]=(value>>>8)&255;result[o++]=value&255}
 return result;
}
export function validateBoundDepth(photo:Uint8Array,map:Uint8Array,imageRef:string,page=0,pending=true):NativeIllustration{
 if(!ref.test(imageRef)||map.length>65536||!Number.isSafeInteger(page)||page<0)throw Error('Recursos 3D inválidos');
 const at=(offset:number,s:string)=>Array.from(s).every((c,i)=>photo[offset+i]===c.charCodeAt(0));
 const imageOK=(photo.length>=8&&photo[0]===137&&at(1,'PNG\r\n\x1a\n'))||(photo.length>=3&&photo[0]===255&&photo[1]===216&&photo[2]===255)||(photo.length>=12&&at(0,'RIFF')&&at(8,'WEBP'));
 if(!imageOK)throw Error('Formato de imagem 3D inválido');
 const d=JSON.parse(strFromU8(map));
 if(!d||Object.keys(d).sort().join(',')!=='columns,imageSha256,modelSha256,origin,rows,samples'||d.origin!=='neural'||d.modelSha256!==model||d.imageSha256!==imageRef.slice(prefix.length)||d.columns!==72||d.rows!==128||typeof d.samples!=='string')throw Error('Profundidade não corresponde à imagem');
 return {photo,depth:validateDepth({width:72,height:128,data:decodeSamples(d.samples),origin:'neural'}),page,pending};
}
export async function loadIllustration(pub:Publication,page:number,pending=false):Promise<NativeIllustration|null>{
 const row=selectIllustration(pub,page,pending);if(!row)return null;
 const [image,raw]=await Promise.all([pub.readResource(row.localImagePath),pub.readResource(row.depthMapPath)]);
 if(!/^image\/(png|jpeg|webp)$/.test(image.mime)||raw.mime!=='application/vnd.pdfanimado.depth+json'||raw.bytes.length>65536)throw Error('Recursos 3D inválidos');
 return validateBoundDepth(image.bytes,raw.bytes,row.localImagePath,page,pending);
}
