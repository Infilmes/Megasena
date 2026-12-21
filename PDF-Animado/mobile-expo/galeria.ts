// "Escolher foto da galeria" para qualquer tela que pede imagem: pergunta a origem (Fotos ou Arquivos)
// e devolve o mesmo formato do seletor de Arquivos, para a tela seguir com as mesmas conferências.
// expo-image-picker 58.0.10 é a versão do Expo SDK 58 (bundledNativeModules); no iPhone abre o seletor
// do sistema (PHPicker), que não pede permissão para só escolher; no Android, o seletor de fotos do sistema.
import {Alert,Platform} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import {deGaleria,type Escolha} from './galeriaLogica';
export type {Escolha,ItemEscolhido} from './galeriaLogica';
export type Origem='galeria'|'arquivos';
/** Pergunta de onde vem a imagem. null = cancelou. */
export function perguntarOrigem(titulo='Escolher imagem'):Promise<Origem|null>{
 return new Promise(resolve=>{let feito=false;const fim=(v:Origem|null)=>{if(!feito){feito=true;resolve(v)}};
  Alert.alert(titulo,'De onde vem a imagem?',[{text:Platform.OS==='ios'?'Fotos':'Galeria',onPress:()=>fim('galeria')},{text:'Arquivos',onPress:()=>fim('arquivos')},{text:'Cancelar',style:'cancel',onPress:()=>fim(null)}],{cancelable:true,onDismiss:()=>fim(null)})})}
/** Abre a galeria de fotos do aparelho. JPEG/PNG compatíveis (no iPhone, HEIC vira JPEG pelo próprio sistema). */
export async function escolherDaGaleria(tipo?:string|string[]):Promise<Escolha>{
 const r=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsMultipleSelection:false,quality:.92,exif:false,base64:false,
  preferredAssetRepresentationMode:ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible});
 return deGaleria(r,tipo)}
/**
 * Substitui DocumentPicker.getDocumentAsync nas telas que pedem imagem: pergunta Fotos/Galeria ou Arquivos.
 * `origem` força uma das duas sem perguntar.
 */
export async function escolherImagem(opcoes:{type?:string|string[];copyToCacheDirectory?:boolean;multiple?:boolean}={},origem?:Origem):Promise<Escolha>{
 const de=origem??await perguntarOrigem();if(!de)return {canceled:true,assets:null};
 if(de==='galeria')return escolherDaGaleria(opcoes.type??'image/*');
 const p=await DocumentPicker.getDocumentAsync({type:opcoes.type??'image/*',copyToCacheDirectory:opcoes.copyToCacheDirectory??true,multiple:opcoes.multiple});
 return p.canceled?{canceled:true,assets:null}:{canceled:false,assets:p.assets.map(a=>({uri:a.uri,name:a.name,mimeType:a.mimeType,size:a.size}))}}
