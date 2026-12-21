import type {SceneDraft} from './sceneModel.ts';
export const pdfTabs=['Páginas','Efeitos','Transições','Áudio/Voz','Configurações'] as const;
export type PDFTab=typeof pdfTabs[number];
export const sceneTabs=['Modelagem','Cena','Texturas','Animação'] as const;
export type SceneTab=typeof sceneTabs[number];
export function pagePreviewWindow(count:number,start:number,end:number,active:number|null){if(!Number.isSafeInteger(count)||count<1||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<1||end<start||end>count)throw Error('Páginas inválidas.');const center=active!==null&&active>=start&&active<=end?active:start;const first=Math.max(start,Math.min(end-4,center-2)),last=Math.min(end,first+4);return Array.from({length:last-first+1},(_,i)=>first+i)}
export function sceneHistoryPush(history:SceneDraft[],draft:SceneDraft){return [...history.slice(-49),draft]}
export type ReferenceImage={uri:string;hash:string};
export function illustrationDraft<T extends {status:'NOT_GENERATED'}>(request:T,reference:ReferenceImage|null){if(reference&&(!reference.uri.startsWith('file:///')||!/^pdfanimado-resource:[a-f0-9]{64}$/.test(reference.hash)))throw Error('Referência local inválida.');return {...request,...(reference?{reference:{...reference}}:{})}}

export function restoreIllustrationDraft(text:string,documentUri:string,allowedStyles:readonly string[],allowedRatios:readonly string[]){
 if(text.length>100000)throw Error('Rascunho maior que o limite.');
 const data=JSON.parse(text);
 if(!data||data.version!==1||data.language!=='pt-BR'||data.status!=='NOT_GENERATED'||typeof data.prompt!=='string'||!data.prompt.trim()||data.prompt.length>12000||!allowedStyles.includes(data.style)||!allowedRatios.includes(data.ratio))throw Error('Rascunho de ilustração inválido.');
 const base=documentUri.replace(/\/$/,'');
 if(!base.startsWith('file:///'))throw Error('Pasta de documentos inválida.');
 let reference:ReferenceImage|null=null;
 if(data.reference!==undefined){
  const {uri,hash}=data.reference??{};
  const relative=typeof uri==='string'&&uri.startsWith('file:///')?uri.match(/\/(illustration-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/image\.(?:png|jpg|webp))$/i)?.[1]:null;
  if(!relative||typeof hash!=='string'||!/^pdfanimado-resource:[a-f0-9]{64}$/.test(hash))throw Error('Referência do rascunho inválida.');
  reference={uri:base+'/'+relative,hash};
 }
 return {prompt:data.prompt.trim(),style:data.style as string,ratio:data.ratio as string,reference};
}
export function selectLatestIllustrationDraft<T extends {name:string;modificationTime?:number|null}>(files:readonly T[]):T|undefined{
 return files.filter(file=>/^illustration-request-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.json$/i.test(file.name)).sort((a,b)=>(b.modificationTime??0)-(a.modificationTime??0)||a.name.localeCompare(b.name))[0];
}
