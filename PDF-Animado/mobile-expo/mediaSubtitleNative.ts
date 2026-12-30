// Ponte do Reprodutor para gerar legenda pela fala, tudo no aparelho:
// 1) o módulo local modules/pdfanimado-audio extrai o som do vídeo para WAV PCM 16 kHz mono
//    (AVAssetReader no iOS, MediaExtractor + MediaCodec no Android);
// 2) o reconhecedor da própria PMI (legendaPropria.ts) lê esse WAV sem internet, em qualquer versão do sistema;
//    só em aparelho com pouca memória fica o caminho antigo: o reconhecimento de fala do sistema (expo-speech-recognition 58.2.0) lê esse WAV, sem microfone,
//    no próprio aparelho quando disponível; senão pela internet, com aviso.
// A montagem da legenda fica em mediaSubtitleGen.ts (lógica pura).
import {avisarFalaBloqueada} from './permissaoFala';
import {localDaFala} from './idiomaTela';
import {Platform} from 'react-native';
import {requireOptionalNativeModule} from 'expo';
import {File,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import {mensagemDitado} from './dictation';
import {cancelarFala,falaInstalada,instalarFala,legendaPropriaServe,perguntarDownload,reconhecerWav} from './legendaPropria';
import {bloqueioLegendaGerada,modoReconhecimento,type SpeechSegment} from './mediaSubtitleGen';
type Modulo=typeof import('expo-speech-recognition');
let carregado:Modulo|null|undefined;
function modulo():Modulo|null{if(carregado!==undefined)return carregado;try{carregado=require('expo-speech-recognition') as Modulo}catch{carregado=null}return carregado}
type AudioNativo={extractSpeechWav(entrada:string,saida:string):Promise<{uri:string;bytes:number;duracaoMs:number}>;cancel():void};
const audioNativo=requireOptionalNativeModule<AudioNativo>('PdfAnimadoAudio');
export type Transcricao={segments:SpeechSegment[];text:string};
export type TrabalhoLegenda={resultado:Promise<Transcricao>;cancelar:()=>void};
const GOOGLE='com.google.android.as';

const CANCELADA='Geração da legenda cancelada.';
async function transcreverNaPmi(nativo:AudioNativo,uri:string,aoEstado:(msg:string)=>void):Promise<TrabalhoLegenda>{
 if(!falaInstalada()&&!await perguntarDownload())throw Error(CANCELADA);
 let cancelado=false;
 const wav=new File(Paths.cache,'pdfanimado-legenda-'+Crypto.randomUUID()+'.wav');
 const parar=()=>{if(cancelado)throw Error(CANCELADA)};
 const cancelar=()=>{cancelado=true;try{nativo.cancel()}catch{/* já terminou */}cancelarFala()};
 const resultado=(async():Promise<Transcricao>=>{
  try{
   if(!falaInstalada())await instalarFala(aoEstado,()=>cancelado);
   parar();aoEstado('Separando o som do vídeo…');
   await nativo.extractSpeechWav(uri,wav.uri);
   parar();aoEstado('Reconhecendo a fala no próprio aparelho…');
   const r=await reconhecerWav(wav,aoEstado);
   parar();if(!r.text)throw Error('Nenhuma fala reconhecida no som deste arquivo.');
   return r;
  }catch(e){throw cancelado?Error(CANCELADA):e}
  finally{try{if(wav.exists)wav.delete()}catch{/* o sistema limpa o cache depois */}}
 })();
 return {resultado,cancelar};
}

/** Começa a gerar. `aoEstado` recebe avisos em português (internet, etapa atual). */
export async function transcreverArquivo(uri:string,aoEstado:(msg:string)=>void):Promise<TrabalhoLegenda>{
 if(audioNativo&&legendaPropriaServe())return transcreverNaPmi(audioNativo,uri,aoEstado);
 const bloqueio=bloqueioLegendaGerada(Platform.OS,Platform.Version);
 if(bloqueio)throw Error(bloqueio);
 const m=modulo()?.ExpoSpeechRecognitionModule;
 const nativo=audioNativo;
 if(!m||!nativo)throw Error('Gerar legenda precisa da versão nova do app instalada (montagem iOS/Android). No Expo Go esse recurso não existe.');
 try{if(!m.isRecognitionAvailable())throw Error('O reconhecimento de fala não está disponível neste aparelho.')}catch(e){if(e instanceof Error&&e.message.startsWith('O reconhecimento'))throw e}
 // Lendo arquivo não usa o microfone: no iOS basta a permissão do reconhecimento de fala.
 const perm=Platform.OS==='ios'?await m.requestSpeechRecognizerPermissionsAsync():await m.requestPermissionsAsync();
 if(!perm.granted){avisarFalaBloqueada(perm);throw Error(mensagemDitado('not-allowed'))}
 let suporta=false;try{suporta=m.supportsOnDeviceRecognition()}catch{suporta=false}
 let servico:string|undefined;
 if(Platform.OS==='android'){try{if(m.getSpeechRecognitionServices().includes(GOOGLE))servico=GOOGLE}catch{servico=undefined}}
 let instalados:string[]|null=null;
 if(suporta){try{instalados=(await m.getSupportedLocales({androidRecognitionServicePackage:servico})).installedLocales;if(Platform.OS==='ios'&&!instalados.length)instalados=null}catch{instalados=null}}
 const modo=modoReconhecimento(suporta,instalados);
 const avisar=(etapa:string)=>aoEstado((modo.aviso?modo.aviso+' ':'')+etapa);

 let cancelado=false,iniciado=false;
 const wav=new File(Paths.cache,'pdfanimado-legenda-'+Crypto.randomUUID()+'.wav');
 const apagarWav=()=>{try{if(wav.exists)wav.delete()}catch{/* o sistema limpa o cache depois */}};
 const cancelar=()=>{cancelado=true;try{nativo.cancel()}catch{/* já terminou */}if(iniciado){try{m.abort()}catch{/* já terminou */}}};
 const resultado=(async():Promise<Transcricao>=>{
  try{
   avisar('Separando o som do vídeo…');
   await nativo.extractSpeechWav(uri,wav.uri);
   if(cancelado)throw Error('Geração da legenda cancelada.');
   avisar('Reconhecendo a fala'+(modo.noAparelho?' no próprio aparelho':' pela internet')+'… Pode levar o tempo do vídeo.');
   return await reconhecer(m,wav.uri,modo.noAparelho,servico,()=>{iniciado=true},()=>cancelado);
  }finally{apagarWav()}
 })();
 return {resultado,cancelar};
}

function reconhecer(m:Modulo['ExpoSpeechRecognitionModule'],wavUri:string,noAparelho:boolean,servico:string|undefined,aoIniciar:()=>void,cancelado:()=>boolean):Promise<Transcricao>{
 const segments:SpeechSegment[]=[],textos:string[]=[];let erro='';
 return new Promise<Transcricao>((resolve,reject)=>{
  let feito=false;
  const subs=[
   m.addListener('result',ev=>{if(!ev.isFinal)return;const r=ev.results?.[0];if(!r)return;if(r.transcript)textos.push(r.transcript);for(const s of r.segments??[])segments.push({startTimeMillis:s.startTimeMillis,endTimeMillis:s.endTimeMillis,segment:s.segment})}),
   m.addListener('error',ev=>{if(ev.error==='no-speech'||ev.error==='speech-timeout')return;erro=ev.error==='aborted'?'Geração da legenda cancelada.':mensagemDitado(ev.error)}),
   m.addListener('end',()=>concluir()),
  ];
  function concluir(){if(feito)return;feito=true;for(const s of subs)s.remove();
   if(cancelado())reject(Error('Geração da legenda cancelada.'));
   else if(erro&&!textos.length)reject(Error(erro));
   else if(!textos.length)reject(Error('Nenhuma fala reconhecida no som deste vídeo.'));
   else resolve({segments,text:textos.join(' ')})}
  try{
   aoIniciar();
   m.start({lang:localDaFala(),interimResults:false,continuous:true,requiresOnDeviceRecognition:noAparelho,addsPunctuation:true,
    androidRecognitionServicePackage:servico,
    audioSource:{uri:wavUri,audioChannels:1,audioEncoding:2/* ENCODING_PCM_16BIT */,sampleRate:16000}});
  }catch(e){erro=e instanceof Error?e.message:'Não foi possível ler o som deste arquivo.';concluir()}
 });
}
