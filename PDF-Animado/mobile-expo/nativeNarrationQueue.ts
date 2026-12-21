export interface NarrationTrack {pageIndex:number;voiceId:string;voiceName:string;sampleWavPath:string}
// Retain the original voice, start at the chosen page and never skip an absent recording.
export function contiguousNarration<T extends NarrationTrack>(tracks:readonly T[],start:T):T[]{
 const byPage=new Map<number,T>();for(const t of tracks){if(t.voiceId!==start.voiceId||t.voiceName!==start.voiceName)continue;if(byPage.has(t.pageIndex))throw Error('Narração duplicada.');byPage.set(t.pageIndex,t)}
 if(!Number.isSafeInteger(start.pageIndex)||start.pageIndex<0||byPage.get(start.pageIndex)?.sampleWavPath!==start.sampleWavPath)throw Error('Trecho inicial inválido.');
 const result:T[]=[];for(let n=start.pageIndex;byPage.has(n);n++)result.push(byPage.get(n)!);return result;
}
export async function prepareNarration<T extends NarrationTrack>(tracks:readonly T[],resolve:(track:T)=>Promise<string>,current:()=>boolean):Promise<string[]|null>{
 const files:string[]=[];for(const track of tracks){if(!current())return null;const uri=await resolve(track);if(!current())return null;if(!uri.startsWith('file://'))throw Error('Narração deve permanecer local.');files.push(uri)}return current()?files:null;
}
