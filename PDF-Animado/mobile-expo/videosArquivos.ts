// Vídeos da própria pessoa guardados no aparelho: Documentos/meus-videos, com indice.json
// (nome, recipiente, duração medida no arquivo, tamanho, se tem som e data). Lógica pura em gravadorVideo.ts.
// expo-file-system 58: copy/move/write são assíncronos; aqui só se usa copySync/moveSync/writeSync.
import {Directory,File,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import {acrescentarVideo,arquivoDoVideo,conferirVideo,escreverIndiceVideos,lerIndiceVideos,limparNomeVideo,removerVideo,type VideoGravado,type InfoVideo} from './gravadorVideo';

const pasta=()=>{const d=new Directory(Paths.document,'meus-videos');if(!d.exists)d.create({intermediates:true,idempotent:true});return d};
const indice=()=>new File(pasta(),'indice.json');

function gravarIndice(lista:readonly VideoGravado[]){
 const tmp=new File(pasta(),'indice.tmp.json');if(tmp.exists)tmp.delete();tmp.create();tmp.writeSync(escreverIndiceVideos(lista));
 const atual=indice();if(atual.exists)atual.delete();tmp.moveSync(atual);
}
export function listarVideos():VideoGravado[]{
 try{const f=indice();if(!f.exists)return [];return lerIndiceVideos(f.textSync()).filter(g=>new File(pasta(),g.arquivo).exists)}catch{return []}
}
export const arquivoDoVideoSalvo=(g:VideoGravado)=>new File(pasta(),g.arquivo);
export const uriDoVideo=(g:VideoGravado)=>arquivoDoVideoSalvo(g).uri;
export async function bytesDoVideo(g:VideoGravado){const f=arquivoDoVideoSalvo(g);if(!f.exists)throw Error('O arquivo do vídeo não está mais no aparelho.');return f.bytes()}
/** Confere a tomada recém-gravada (cache da câmera). */
export async function conferirTomada(uri:string):Promise<InfoVideo>{
 if(!uri||!uri.startsWith('file://'))throw Error('Não encontrei o vídeo gravado.');
 const f=new File(uri);if(!f.exists)throw Error('Não encontrei o vídeo gravado.');
 return conferirVideo(await f.bytes());
}
/** Copia a tomada para Documentos/meus-videos e registra no índice. */
export async function salvarVideo(uriTemporaria:string,nome:string,sugerido:string):Promise<VideoGravado>{
 const info=await conferirTomada(uriTemporaria),origem=new File(uriTemporaria);
 const id=Crypto.randomUUID(),nomeFinal=limparNomeVideo(nome,sugerido),arquivo=arquivoDoVideo(nomeFinal,id,info.recipiente),destino=new File(pasta(),arquivo);
 if(destino.exists)throw Error('Já existe um arquivo com esse nome.');
 origem.copySync(destino);if(destino.size!==info.bytes){try{destino.delete()}catch{}throw Error('Cópia do vídeo incompleta.')}
 const g:VideoGravado={id,nome:nomeFinal,arquivo,recipiente:info.recipiente,duracaoMs:info.duracaoMs,bytes:info.bytes,temSom:info.temSom,criadoEm:Date.now()};
 try{gravarIndice(acrescentarVideo(listarVideos(),g))}catch(e){try{destino.delete()}catch{}throw e}
 try{origem.delete()}catch{/* o cache se limpa sozinho */}
 return g;
}
export function apagarVideo(g:VideoGravado){gravarIndice(removerVideo(listarVideos(),g.id));try{const f=arquivoDoVideoSalvo(g);if(f.exists)f.delete()}catch{/* já apagado */}}
export function descartarTomada(uri:string|null|undefined){if(!uri)return;try{const f=new File(uri);if(f.exists)f.delete()}catch{/* nada a apagar */}}
