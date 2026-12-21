import {localPDFPath,verifyNativePage} from './nativeReaderIdentity.ts';
export type CreatorPreview={uri:string;page:number;count:number};
export function creatorPreview(uri:string,page:number,count:number):CreatorPreview{localPDFPath(uri);verifyNativePage(page-1,count);return {uri,page,count}}
export function previewStart(p:CreatorPreview,total:number){verifyNativePage(p.page-1,total,p.count);return p.page-1}
