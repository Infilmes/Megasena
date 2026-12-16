export type VoiceReference={number:number;label:string;file:string;sha256:string;newTextReady:false};
export const FREDERICO_SHA='a5d6b1a9b71d24cd6adc80282b422aebbd656927a54d81b24e8b5707a2f10ca4';
export function validateVoiceReferences(input:unknown):VoiceReference[]{
 if(!Array.isArray(input)||input.length!==16)throw Error('Catálogo original incompleto.');
 const ids=new Set<number>();const rows:VoiceReference[]=[];
 for(const r of input){if(!r||!Number.isSafeInteger(r.number)||ids.has(r.number)||typeof r.label!=='string'||!r.label.trim()||r.file!=='voz-'+r.number+'.mp3'||!(/^[a-f0-9]{64}$/.test(r.sha256))||r.newTextReady!==false)throw Error('Referência vocal inválida.');ids.add(r.number);rows.push(r);}
 if(rows.map(x=>x.number).join(',')!=='1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,19'||new Set(rows.map(x=>x.sha256)).size!==15||rows[11].sha256!==rows[12].sha256||rows[14].label!=='Frederico'||rows[14].sha256!==FREDERICO_SHA)throw Error('Identidade das vozes originais não corresponde ao catálogo.');
 return rows;
}
