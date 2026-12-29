// Ponte com o reconhecimento de fala do iOS/Android (expo-speech-recognition 58.2.0, Expo SDK 58).
// Carregado sob demanda: num app montado sem o módulo nativo (ex.: build antigo) o Estúdio continua abrindo
// e o microfone só avisa que o ditado não está disponível.
import {avisarFalaBloqueada} from './permissaoFala';
import {localDaFala} from './idiomaTela';
import {juntarDitado,mensagemDitado,opcoesDitado} from './dictation';
type Modulo=typeof import('expo-speech-recognition');
let carregado:Modulo|null|undefined;
function modulo():Modulo|null{if(carregado!==undefined)return carregado;try{carregado=require('expo-speech-recognition') as Modulo}catch{carregado=null}return carregado}
export type Ditado={parar:()=>void};
/** Começa a ouvir. `aoTexto` recebe o campo inteiro já com o que foi falado (parcial e final). */
export async function comecarDitado(textoAtual:string,aoTexto:(t:string)=>void,aoEstado:(msg:string,fim:boolean)=>void):Promise<Ditado|null>{
 const m=modulo()?.ExpoSpeechRecognitionModule;
 if(!m){aoEstado('O ditado não está disponível nesta versão do app. É preciso instalar a versão nova.',true);return null}
 try{if(!m.isRecognitionAvailable()){aoEstado('O reconhecimento de fala não está disponível neste aparelho.',true);return null}}catch{/* segue e deixa o erro do start falar */}
 const perm=await m.requestPermissionsAsync();
 if(!perm.granted){avisarFalaBloqueada(perm);aoEstado(mensagemDitado('not-allowed'),true);return null}
 let noAparelho=false;try{noAparelho=m.supportsOnDeviceRecognition()}catch{noAparelho=false}
 let acabou=false,erro='';
 const subs=[
  m.addListener('result',ev=>{const t=ev.results?.[0]?.transcript??'';if(t)aoTexto(juntarDitado(textoAtual,t));if(ev.isFinal)aoEstado('Pronto. Toque em enviar ou no microfone para falar mais.',false)}),
  m.addListener('error',ev=>{erro=mensagemDitado(ev.error);fim()}),
  m.addListener('end',()=>{fim()}),
 ];
 function fim(){if(acabou)return;acabou=true;for(const s of subs)s.remove();aoEstado(erro,true)}
 aoEstado(noAparelho?'Ouvindo… (no próprio aparelho). Toque no microfone para parar.':'Ouvindo… Toque no microfone para parar.',false);
 try{m.start({...opcoesDitado(noAparelho),lang:localDaFala()})}catch(e){fim();aoEstado(e instanceof Error?e.message:mensagemDitado(null),true);return null}
 return {parar:()=>{try{m.stop()}catch{fim()}}};
}
