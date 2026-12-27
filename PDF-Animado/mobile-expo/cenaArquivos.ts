// Parte do aparelho (Expo): escolher imagens, ler texturas embutidas e salvar capturas em Documentos.
import {File,Directory,Paths} from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Crypto from 'expo-crypto';
import {Asset} from 'expo-asset';
import {copyAsync} from 'expo-file-system/legacy';
import {imageSize} from './cenaImagem';
import {escolherImagem,type Origem} from './galeria';
import {pacoteOBJ,abrirPacoteOBJ} from './cenaPacote';
import {lerProfundidade} from './relevo3D';
import type {SceneDraft} from './sceneModel';
const MAX_IMAGE=16*1024*1024;
const bundled:Record<string,number>={'bundle:capa':require('./assets/cena-capa.jpg'),'bundle:contracapa':require('./assets/cena-contracapa.jpg'),'bundle:logo':require('./assets/cena-logo.png')};
/** Bytes de uma textura: recurso embutido no app ou cópia local em Documentos. */
export async function textureBytes(uri:string):Promise<Uint8Array>{
 if(uri in bundled){const a=Asset.fromModule(bundled[uri]);await a.downloadAsync();const local=a.localUri??a.uri;if(!local)throw Error('Textura embutida indisponível.');
  if(local.startsWith('file://'))return new File(local).bytes();
  // Android (APK de release): a textura embutida é um recurso do APK sem "file://" e o File novo recusa
  // ("URI is not absolute", run 52113553381, Criar em 3D). copyAsync do legado aceita recurso sem esquema: copia para o cache e lê.
  const copia=new File(Paths.cache,'textura-'+uri.replace(/[^a-z]/gi,'')+'.'+(a.type||'bin'));if(!copia.exists)await copyAsync({from:local,to:copia.uri});return copia.bytes()}
 if(!uri.startsWith('file:///'))throw Error('Textura fora do aparelho recusada.');let f=new File(uri);
 // A pasta do app pode mudar de caminho após atualização (iOS): procura a cópia pelo nome em Documentos/cena-texturas.
 if(!f.exists){const name=uri.split('/').pop()??'';if(/^[a-zA-Z0-9-]+\.(png|jpe?g)$/i.test(name))f=new File(new Directory(Paths.document,'cena-texturas'),name)}
 if(!f.exists||f.size>MAX_IMAGE)throw Error('Textura ausente ou grande demais.');return f.bytes()}
/** Escolhe PNG/JPEG na galeria de Fotos ou nos Arquivos do aparelho e guarda uma cópia permanente em Documentos/cena-texturas. */
export async function pickImage(origem?:Origem):Promise<{uri:string;name:string;aspect:number;sha256:string}|null>{
 const p=await escolherImagem({type:['image/png','image/jpeg'],copyToCacheDirectory:true},origem);if(p.canceled)return null;const a=p.assets[0],src=new File(a.uri);
 if(!a.uri.startsWith('file:///')||!src.exists||src.size<=0||src.size>MAX_IMAGE)throw Error('Selecione uma imagem local de até 16 MB.');
 const bytes=await src.bytes(),info=imageSize(bytes),dir=new Directory(Paths.document,'cena-texturas');dir.create({idempotent:true,intermediates:true});
 const dest=new File(dir,Crypto.randomUUID()+(info.mime==='image/png'?'.png':'.jpg'));dest.create();await dest.write(bytes);if(dest.size!==bytes.length)throw Error('Cópia da imagem não confirmada.');
 const sha256=Array.from(new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256,Uint8Array.from(bytes))),b=>b.toString(16).padStart(2,'0')).join('');
 return {uri:dest.uri,name:a.name.replace(/\.(png|jpe?g)$/i,'').slice(0,100)||'Imagem',aspect:info.width/info.height,sha256}}
/** Salva um PNG em Documentos (pasta opcional) e confere o tamanho gravado. */
export async function savePNG(bytes:Uint8Array,name:string,folder?:Directory){const dir=folder??new Directory(Paths.document);const f=new File(dir,name);if(f.exists)throw Error('Arquivo anterior preservado.');f.create();await f.write(bytes);if(f.size!==bytes.length)throw Error('PNG salvo não confirmado.');return f}
export function newFrameFolder(){const d=new Directory(Paths.document,'cena-orbita-'+new Date().toISOString().replace(/[:.]/g,'-'));d.create();return d}
/** Mapa de profundidade neural (JSON) da foto, escolhido nos Arquivos. Confere que é desta foto quando o mapa traz o hash. */
export async function pickDepth(fotoSha256:string){
 const p=await DocumentPicker.getDocumentAsync({type:['application/json','text/plain','application/octet-stream'],copyToCacheDirectory:true});if(p.canceled)return null;const f=new File(p.assets[0].uri);
 if(!f.uri.startsWith('file:///')||!f.exists||f.size<=0||f.size>400000)throw Error('Selecione o mapa de profundidade (JSON) salvo no aparelho.');
 return lerProfundidade(f.textSync(),fotoSha256)}
/** Exporta a cena como .zip (OBJ + MTL + imagens das texturas) em Documentos e confere abrindo o pacote de volta. */
export async function salvarPacoteOBJ(cena:SceneDraft){
 const base='cena-'+new Date().toISOString().replace(/[:.]/g,'-').replace(/[^a-zA-Z0-9-]/g,'');
 const {zip,arquivos,texturas}=await pacoteOBJ(cena,base,textureBytes);
 const f=new File(Paths.document,base+'.zip');if(f.exists)throw Error('Arquivo anterior preservado.');f.create();await f.write(zip);
 if(f.size!==zip.length)throw Error('Pacote salvo não confirmado.');abrirPacoteOBJ(await f.bytes());
 return {file:f,arquivos,texturas}}
