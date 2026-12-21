/** Local-only source and exact page identity shared by UI and tests. */
export function localPDFPath(uri:string):string{
 if(typeof uri!=='string'||!uri.startsWith('file:///'))throw Error('Somente arquivo PDF local é permitido.');
 const path=decodeURIComponent(uri.slice(7));
 if(!path.startsWith('/')||path.includes('\0')||path.split('/').includes('..'))throw Error('Caminho local inválido.');
 return path;
}
export function verifyNativePage(page:number,total:number,manifestTotal?:number){
 if(!Number.isSafeInteger(page)||!Number.isSafeInteger(total)||total<=0||total>100000||page<0||page>=total)throw Error('Página nativa inválida.');
 if(manifestTotal!==undefined&&manifestTotal!==total)throw Error('Quantidade de páginas não corresponde ao manifesto. Mídia bloqueada.');
 return {page,total};
}

/** Keep document identity independent of narration cancellation. */
export async function prepareLocalDocument<T>(uri:string,load:(uri:string)=>Promise<T>,current:()=>boolean):Promise<{path:string;publication:T}|null>{
 const path=localPDFPath(uri);if(!current())return null;const publication=await load(uri);return current()?{path,publication}:null;
}
