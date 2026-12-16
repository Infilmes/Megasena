// Exportação do "Criar meu PDF Animado": versão de REVISÃO (como antes) ou versão FINAL.
// A final usa o mesmo escritor (nativePortableWriter: bytes originais intactos, recursos por SHA-256,
// contentSha256 do manifesto) e a mesma revisão incremental (publicationRevision); muda apenas
// reviewOnly/releaseApproved e só é liberada quando nada pendente de aprovação iria junto.
import {prepareRevision,type RevisionSource} from './publicationRevision.ts';
import type {Digest} from './nativePortableWriter.ts';
export type ExportMode='review'|'final';
export const exportFlags=(mode:ExportMode)=>mode==='final'?{reviewOnly:false,releaseApproved:true} as const:{reviewOnly:true,releaseApproved:false} as const;
export const exportFileName=(mode:ExportMode,now:number)=>(mode==='final'?'pdfanimado-final-':'pdfanimado-revisao-')+now+'.pdf';
export const exportLabel=(mode:ExportMode)=>mode==='final'?'Exportar PDF Animado final':'Exportar PDF de revisão offline';

type Row=Record<string,unknown>;
const rows=(v:unknown):Row[]=>Array.isArray(v)?v.filter((x):x is Row=>!!x&&typeof x==='object'&&!Array.isArray(x)):[];
export type FinalCheck={
 protectedWork:boolean;           // obra protegida (livro com narração aprovada de Frederico)
 stagedIllustrations:number;      // ilustrações novas: sempre PENDING
 approvedNarration:boolean;       // gravação aprovada vinculada nesta sessão
 manifest:{pageCount:number;illustrations?:unknown;narrations?:unknown}; // manifesto que iria para o arquivo (já combinado com o anterior)
};
/** Motivos (em português simples) que impedem a versão final. Lista vazia = pode exportar final. */
export function finalExportBlockers(c:FinalCheck):string[]{
 const out:string[]=[];
 if(c.protectedWork)out.push('Este livro só pode ter versão final com a obra inteira validada pela autora. Exporte a versão de revisão.');
 if(c.stagedIllustrations>0)out.push('Há ilustrações novas aguardando aprovação. Remova-as ou exporte a versão de revisão.');
 if(rows(c.manifest.illustrations).some(r=>r.approvalStatus!=='APPROVED'))out.push('O PDF tem ilustrações ainda não aprovadas.');
 if(c.approvedNarration)out.push('A gravação de Frederico vinculada aqui é de revisão.');
 const narr=rows(c.manifest.narrations);
 if(narr.length){const byVoice=new Map<string,Set<number>>();for(const r of narr){const id=String(r.voiceId);const set=byVoice.get(id)??new Set<number>();set.add(Number(r.pageIndex));byVoice.set(id,set)}
  if([...byVoice.values()].some(set=>set.size!==c.manifest.pageCount))out.push('O PDF tem narração de revisão que não cobre todas as páginas.')}
 return out;
}
/** Manifesto novo (sem revisão anterior) com as marcas do modo escolhido. */
export function withExportMode<T extends Row>(manifest:T,mode:ExportMode):T&ReturnType<typeof exportFlags>{return {...manifest,...exportFlags(mode)}}
/** Revisão incremental: mesma preservação de recursos de prepareRevision; na final troca só as marcas. */
export async function prepareModeRevision(previous:RevisionSource,patch:Row,assets:readonly Uint8Array[],mode:ExportMode,digest:Digest){
 const revision=await prepareRevision(previous,patch,assets,digest);
 return mode==='final'?{...revision,manifest:{...revision.manifest,...exportFlags('final')}}:revision;
}
/** Confere, depois de reabrir o arquivo, que as marcas gravadas são as do modo pedido. */
export function verifyExportMode(manifest:{reviewOnly?:unknown;releaseApproved?:unknown},mode:ExportMode){
 const f=exportFlags(mode);if(manifest.reviewOnly!==f.reviewOnly||manifest.releaseApproved!==f.releaseApproved)throw Error(mode==='final'?'O arquivo final não ficou marcado como final.':'O arquivo de revisão não ficou marcado como revisão.');
}
/** Na final nada pendente pode ter entrado no arquivo. */
export function verifyFinalContent(manifest:{pageCount:number;illustrations?:unknown;narrations?:unknown}){
 const b=finalExportBlockers({protectedWork:false,stagedIllustrations:0,approvedNarration:false,manifest});
 if(b.length)throw Error(b[0]);
}
