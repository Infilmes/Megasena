// Ditado no campo de texto do Estúdio — lógica pura (junção de texto e mensagens em português).
export function juntarDitado(antes:string,falado:string,max=12000):string{
 const a=antes.replace(/\s+$/,''),f=falado.trim();if(!f)return antes;
 const junto=a?a+' '+f:f.charAt(0).toUpperCase()+f.slice(1);return junto.slice(0,max);
}
const MENSAGENS:Record<string,string>={
 'not-allowed':'O app não tem permissão para usar o microfone ou o reconhecimento de fala. Libere nos Ajustes do aparelho.',
 'service-not-allowed':'O reconhecimento de fala está desligado neste aparelho.',
 'language-not-supported':'O reconhecimento de fala em português não está disponível neste aparelho.',
 'no-speech':'Não ouvi nada. Toque no microfone e fale de novo.',
 'speech-timeout':'Não ouvi nada. Toque no microfone e fale de novo.',
 'audio-capture':'Não foi possível usar o microfone.',
 'network':'O reconhecimento de fala precisa de internet neste aparelho.',
 'busy':'O reconhecimento de fala está ocupado. Tente de novo.',
 'aborted':'Ditado cancelado.',
};
export function mensagemDitado(codigo:string|undefined|null):string{return (codigo&&MENSAGENS[codigo])||'O ditado parou por um erro. Tente de novo.'}
/** Opções de início: português do Brasil, texto parcial na tela, no próprio aparelho quando der. */
export function opcoesDitado(noAparelho:boolean){return {lang:'pt-BR',interimResults:true,continuous:false,requiresOnDeviceRecognition:noAparelho,addsPunctuation:true}}
