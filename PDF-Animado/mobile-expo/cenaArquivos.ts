// Parte do aparelho (Expo): escolher imagens, ler texturas embutidas e salvar capturas em Documentos.
import {File,Directory,Paths} from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Crypto from 'expo-crypto';
import {Asset} from 'expo-asset';
import {imageSize} from './cenaImagem';
const MAX_IMAGE=16*1024*1024;
const bundled:Record<string,number>={'bundle:capa':require('./assets/cena-capa.jpg'),'bundle:contracapa':require('./assets/cena-contracapa.jpg'),'bundle:logo':require('./assets/cena-logo.png')};
/** Bytes de uma textura: recurso embutido no app ou cópia local em Documentos. */
export async function textureBytes(uri:string):Promise<Uint8Array>{
 if(uri in bundled){const a=Asset.fromModule(bundled[uri]);await a.downloadAsync();if(!a.localUri)throw Error('Textura embutida indisponível.');return new File(a.localUri).bytes()}
 if(!uri.startsWith('file:///'))throw Error('Textura fora do aparelho recusada.');let f=new File(uri);
 // A pasta do app pode mudar de caminho após atualização (iOS): procura a cópia pelo nome em Documentos/cena-texturas.
 if(!f.exists){const name=uri.split('/').pop()??'';if(/^[a-zA-Z0-9-]+\.(png|jpe?g)$/i.test(name))f=new File(new Directory(Paths.document,'cena-texturas'),name)}
 if(!f.exists||f.size>MAX_IMAGE)throw Error('Textura ausente ou grande demais.');return f.bytes()}
/** Escolhe PNG/JPEG nos Arquivos do aparelho e guarda uma cópia permanente em Documentos/cena-texturas. */
export async function pickImage():Promise<{uri:string;name:string;aspect:number}|null>{
 const p=await DocumentPicker.getDocumentAsync({type:['image/png','image/jpeg'],copyToCacheDirectory:true});if(p.canceled)return null;const a=p.assets[0],src=new File(a.uri);
 if(!a.uri.startsWith('file:///')||!src.exists||src.size<=0||src.size>MAX_IMAGE)throw Error('Selecione uma imagem local de até 16 MB.');
 const bytes=await src.bytes(),info=imageSize(bytes),dir=new Directory(Paths.document,'cena-texturas');dir.create({idempotent:true,intermediates:true});
 const dest=new File(dir,Crypto.randomUUID()+(info.mime==='image/png'?'.png':'.jpg'));dest.create();await dest.write(bytes);if(dest.size!==bytes.length)throw Error('Cópia da imagem não confirmada.');
 return {uri:dest.uri,name:a.name.replace(/\.(png|jpe?g)$/i,'').slice(0,100)||'Imagem',aspect:info.width/info.height}}
/** Salva um PNG em Documentos (pasta opcional) e confere o tamanho gravado. */
export async function savePNG(bytes:Uint8Array,name:string,folder?:Directory){const dir=folder??new Directory(Paths.document);const f=new File(dir,name);if(f.exists)throw Error('Arquivo anterior preservado.');f.create();await f.write(bytes);if(f.size!==bytes.length)throw Error('PNG salvo não confirmado.');return f}
export function newFrameFolder(){const d=new Directory(Paths.document,'cena-orbita-'+new Date().toISOString().replace(/[:.]/g,'-'));d.create();return d}
