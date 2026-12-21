// Liga a profundidade ao celular: baixa o modelo uma vez (com progresso), confere o SHA-256, abre a sessão do
// onnxruntime-react-native e calcula a profundidade de uma foto escolhida. Depois de instalado, funciona sem internet.
import {InferenceSession,Tensor} from 'onnxruntime-react-native';
import {Directory,File,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import {decodificarImagem,caber,type Imagem} from './profundidadeImagem.ts';
import {estimarProfundidade,depthJson,MODELO,URLS_MODELO,recorteSeguro,recortar,type Profundidade} from './profundidadeMotor.ts';
import {encodePNG} from './cenaPng.ts';
import {mapaEmCinza} from './olhoNu.ts';

const pasta=()=>new Directory(Paths.document,'modelos','profundidade');
const arquivoModelo=()=>new File(pasta(),'depth-anything-v2-small-int8.onnx');
const marca=()=>new File(pasta(),'instalado.json');
let sessao:InferenceSession|null=null;

export function modeloInstalado(){try{return marca().exists&&arquivoModelo().exists&&JSON.parse(marca().textSync()).sha256===MODELO.sha256&&arquivoModelo().size===MODELO.bytes}catch{return false}}

/** Baixa e confere o modelo (27 MB). `aoProgresso(fração 0..1, texto)`. */
export async function instalarModelo(aoProgresso?:(f:number,texto:string)=>void){
 if(modeloInstalado())return;
 const dir=pasta();if(!dir.exists)dir.create({intermediates:true,idempotent:true});
 const temp=new File(dir,'modelo.baixando');if(temp.exists)temp.delete();
 aoProgresso?.(0,'Baixando o modelo de profundidade (27 MB)…');
 let ultimo:unknown=null;
 for(const [i,url] of URLS_MODELO.entries()){
  try{
   if(temp.exists)temp.delete();
   await File.downloadFileAsync(url,temp,{idempotent:true,onProgress:({bytesWritten,totalBytes})=>{const t=totalBytes>0?totalBytes:MODELO.bytes;aoProgresso?.(Math.min(.97,bytesWritten/t),`Baixando o modelo de profundidade${i?' (endereço reserva)':''}: ${Math.round(bytesWritten/1048576)} de ${Math.round(t/1048576)} MB`)}});
   aoProgresso?.(.98,'Conferindo o arquivo (SHA-256)…');
   const soma=(await temp.digest('SHA-256')).toLowerCase();
   if(soma!==MODELO.sha256||temp.size!==MODELO.bytes)throw Error('O modelo chegou diferente do esperado (SHA-256).');
   ultimo=null;break;
  }catch(e){ultimo=e;if(temp.exists)temp.delete()}
 }
 if(ultimo)throw Error('Não foi possível baixar o modelo de profundidade: '+(ultimo instanceof Error?ultimo.message:String(ultimo))+' Confira a internet e tente de novo.');
 const final=arquivoModelo();if(final.exists)final.delete();temp.moveSync(final);
 if(marca().exists)marca().delete();marca().create();marca().writeSync(JSON.stringify({sha256:MODELO.sha256,revisao:MODELO.revisao,em:new Date().toISOString()}));
 aoProgresso?.(1,'Modelo de profundidade instalado.');
}

async function abrir(){if(sessao)return sessao;if(!modeloInstalado())throw Error('Instale o modelo de profundidade primeiro.');sessao=await InferenceSession.create(arquivoModelo().uri,{executionProviders:['cpu'],graphOptimizationLevel:'all'});return sessao}
export async function fecharModelo(){const s=sessao;sessao=null;await s?.release()}

const hex=async(b:Uint8Array)=>Array.from(new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256,Uint8Array.from(b))),x=>x.toString(16).padStart(2,'0')).join('');

export type ResultadoProfundidade={recortada:boolean;foto:Imagem;fotoSha256:string;profundidade:Profundidade;depthJsonUri:string;mapaPngUri:string;ms:number};

/** Calcula a profundidade de uma foto local (file://). Grava depth.json (formato do leitor) e o mapa em PNG ao lado. */
export async function calcularProfundidade(uri:string,aoProgresso?:(f:number,texto:string)=>void):Promise<ResultadoProfundidade>{
 if(!uri.startsWith('file:///'))throw Error('Selecione uma foto deste aparelho.');
 const arq=new File(uri);if(!arq.exists||arq.size<1||arq.size>64*1024*1024)throw Error('Foto fora do limite (até 64 MB).');
 await instalarModelo(aoProgresso);
 aoProgresso?.(0,'Lendo a foto…');
 const bytes=await arq.bytes(),fotoSha256=await hex(bytes);
 const inteira=decodificarImagem(bytes),corte=recorteSeguro(inteira),recortada=corte.width!==inteira.width||corte.height!==inteira.height,foto=caber(recortar(inteira,corte),1600);
 aoProgresso?.(.3,'Calculando a profundidade no aparelho…');
 const t0=Date.now(),s=await abrir(),profundidade=await estimarProfundidade(s as never,(d,dims)=>new Tensor('float32',d,dims),foto),ms=Date.now()-t0;
 const dir=new Directory(Paths.document,'profundidade-'+fotoSha256.slice(0,16));if(!dir.exists)dir.create({idempotent:true});
 const dj=new File(dir,'depth.json'),png=new File(dir,'mapa.png');
 for(const f of [dj,png])if(f.exists)f.delete();
 dj.create();dj.writeSync(depthJson(profundidade,fotoSha256));
 png.create();png.writeSync(encodePNG(profundidade.width,profundidade.height,mapaEmCinza({width:profundidade.width,height:profundidade.height,data:profundidade.normal})));
 aoProgresso?.(1,`Profundidade pronta em ${(ms/1000).toFixed(1)} s.`);
 return {recortada,foto,fotoSha256,profundidade,depthJsonUri:dj.uri,mapaPngUri:png.uri,ms};
}
