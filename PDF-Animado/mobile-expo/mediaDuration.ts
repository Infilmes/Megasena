import {wavDuration} from './timedAudio.ts';import {mp4Duration} from './timedVideo.ts';import type {LibraryItem} from './mediaLibrary.ts';
export const MAX_DURATION_BYTES=64*1024*1024;
export function supportsLocalDuration(item:LibraryItem){return item.kind==='audio'&&item.file.endsWith('.wav')||item.kind==='video'&&item.file.endsWith('.mp4')}
export function measureLibraryItem(item:LibraryItem,bytes:Uint8Array):LibraryItem{if(!supportsLocalDuration(item)||bytes.length>MAX_DURATION_BYTES)return item;try{const durationMs=item.kind==='audio'?wavDuration(bytes):mp4Duration(bytes);return {...item,durationMs}}catch{return item}}
import {duracaoMs as duracaoDoArquivo,capaEmbutida,formatoPorNome,type Leitor,type Capa} from './midiaFormatos.ts';
/** Formatos medidos no próprio arquivo: WAV, MP3, AAC, M4A, MP4, M4V, MOV, 3GP (qualquer tamanho, leitura por partes). */
export function suportaDuracao(item:LibraryItem){return formatoPorNome(item.file)!==null}
export function medirItem(item:LibraryItem,leitor:Leitor):{item:LibraryItem;capa:Capa|null}{const f=formatoPorNome(item.file);if(!f)return {item,capa:null};let medido=item;try{medido={...item,durationMs:duracaoDoArquivo(leitor,f)}}catch{/* sem duração inventada */}return {item:medido,capa:item.kind==='audio'?capaEmbutida(leitor,f):null}}
