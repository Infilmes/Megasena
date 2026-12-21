import {legalData,legalDigest} from './creatorLegalData.ts';
export type Consent={version:string;documentSHA256:string;acceptedAt:string;accepted:true};
export function validConsent(input:unknown):input is Consent{
 if(!input||typeof input!=='object')return false;const c=input as Partial<Consent>;
 return c.accepted===true&&c.version===legalData.version&&c.documentSHA256===legalDigest&&typeof c.acceptedAt==='string'&&Number.isFinite(Date.parse(c.acceptedAt));
}
export function acceptCreatorTerms(checked:boolean,now=new Date()):Consent{if(!checked||!Number.isFinite(now.getTime()))throw Error('É necessário aceitar expressamente os documentos vigentes.');return {version:legalData.version,documentSHA256:legalDigest,acceptedAt:now.toISOString(),accepted:true};}
