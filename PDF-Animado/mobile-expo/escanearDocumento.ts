// Escanear documento: abre o scanner do próprio sistema (VisionKit no iPhone/iPad, ML Kit no Android),
// que acha as bordas do papel, endireita e limpa a imagem; depois o PDF é montado no aparelho, sem internet.
import DocumentScanner from 'react-native-document-scanner-plugin';
import {Directory,File,Paths} from 'expo-file-system';
import {pdfDeImagens} from './documentoPdf';

const z=(n:number)=>String(n).padStart(2,'0');
export function nomeEscaneado(d=new Date()){return 'Documento escaneado '+z(d.getDate())+'-'+z(d.getMonth()+1)+'-'+d.getFullYear()+' '+z(d.getHours())+'h'+z(d.getMinutes())+'.pdf'}

/** Devolve o endereço do PDF criado, ou null se a pessoa cancelou. */
export async function escanearParaPdf():Promise<string|null>{
 const r=await DocumentScanner.scanDocument({croppedImageQuality:88});
 if(!r||r.status==='cancel'||!r.scannedImages?.length)return null;
 const imagens:Uint8Array[]=[];
 for(const caminho of r.scannedImages){const f=new File(caminho.startsWith('file:')?caminho:'file://'+caminho);if(!f.exists)throw Error('Uma página escaneada não foi gravada.');imagens.push(await f.bytes())}
 const nome=nomeEscaneado(),bytes=await pdfDeImagens(imagens,nome.replace(/\.pdf$/,''));
 const pasta=new Directory(Paths.document,'escaneados');pasta.create({idempotent:true,intermediates:true});
 const destino=new File(pasta,nome);if(destino.exists)destino.delete();destino.create();destino.writeSync(bytes);
 if(!destino.exists||destino.size!==bytes.length)throw Error('O PDF escaneado não foi salvo por inteiro.');
 return destino.uri;
}

/** Grava a versão assinada ao lado, sem tocar no original. */
export function gravarAssinado(nomeOriginal:string,bytes:Uint8Array):string{
 const base=nomeOriginal.replace(/\.pdf$/i,'').replace(/[^\p{L}\p{N} ._-]/gu,'').trim()||'Documento';
 const pasta=new Directory(Paths.document,'assinados');pasta.create({idempotent:true,intermediates:true});
 let f=new File(pasta,base+' assinado.pdf'),i=2;while(f.exists){f=new File(pasta,base+' assinado '+i+'.pdf');i++}
 f.create();f.writeSync(bytes);if(f.size!==bytes.length)throw Error('O PDF assinado não foi salvo por inteiro.');
 return f.uri;
}
