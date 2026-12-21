// Gravação da própria voz (lógica pura, conferida por node --test em gravadorVoz.test.ts).
// Formato escolhido para servir nas 3 telas sem conversão:
//  - iPhone/iPad: WAV PCM 16 bits mono 44,1 kHz (AVAudioRecorder, extensão .wav).
//  - Android: AAC em ADTS mono 44,1 kHz 128 kbps (MediaRecorder AAC_ADTS, extensão .aac).
// Motivo: a mídia de página do Criar meu PDF Animado só aceita o que o leitor reconhece como
// audio/wav ou audio/mpeg (nativePageMedia.localMediaMime); um M4A seria lido como video/mp4 e recusado.
// O Animar aceita WAV, AAC, MP3 e M4A (animarAudio). A tela Narrar guarda e envia o mesmo arquivo.
import type {RecordingOptions} from 'expo-audio';
import {animarAudioDuration,type AnimarAudioFormat} from './animarAudio.ts';
import type {TimedAudio} from './timedAudio.ts';

/** Número da "voz" usado para a gravação da própria pessoa (as vozes do app vão de 1 a 42; 0 continua inválido). */
export const MINHA_VOZ=-1;
export const ROTULO_MINHA_VOZ='Minha voz';
export const LIMITE_GRAVACAO_BYTES=64*1024*1024;
export const LIMITE_GRAVACAO_MS=30*60*1000;
export const MAX_GRAVACOES=200;

export const PRESET_GRAVACAO:RecordingOptions={
 extension:'.wav',
 sampleRate:44100,
 numberOfChannels:1,
 bitRate:128000,
 isMeteringEnabled:true,
 directory:'cache',
 ios:{extension:'.wav',outputFormat:'lpcm',audioQuality:127,linearPCMBitDepth:16,linearPCMIsBigEndian:false,linearPCMIsFloat:false},
 android:{extension:'.aac',outputFormat:'aac_adts',audioEncoder:'aac',sampleRate:44100},
 web:{mimeType:'audio/webm',bitsPerSecond:128000},
};

// ---- Estados do gravador ----
export type FaseGravador='pronto'|'gravando'|'pausado'|'gravado'|'tocando';
export type AcaoGravador='gravar'|'pausar'|'continuar'|'parar'|'ouvir'|'pararOuvir'|'regravar'|'salvar';
const transicoes:Record<FaseGravador,Partial<Record<AcaoGravador,FaseGravador>>>={
 pronto:{gravar:'gravando'},
 gravando:{pausar:'pausado',parar:'gravado'},
 pausado:{continuar:'gravando',parar:'gravado',regravar:'pronto'},
 gravado:{ouvir:'tocando',regravar:'pronto',salvar:'pronto'},
 tocando:{pararOuvir:'gravado',regravar:'pronto',salvar:'pronto'},
};
export function podeFazer(fase:FaseGravador,acao:AcaoGravador){return transicoes[fase][acao]!==undefined}
export function proximaFase(fase:FaseGravador,acao:AcaoGravador):FaseGravador{
 const n=transicoes[fase]?.[acao];if(!n)throw Error('Ação "'+acao+'" não vale agora.');return n;
}
/** Texto curto que explica o que fazer em cada fase. */
export function dicaDaFase(f:FaseGravador){
 switch(f){
  case 'pronto':return 'Toque em Gravar e fale perto do microfone.';
  case 'gravando':return 'Gravando. Pause quando quiser ou toque em Parar.';
  case 'pausado':return 'Pausado. Toque em Continuar para gravar no mesmo arquivo.';
  case 'gravado':return 'Ouça a gravação. Se gostou, dê um nome e salve. Se não, regrave.';
  case 'tocando':return 'Tocando a gravação.';
 }
}

// ---- Nome, relógio e medidor ----
export function nomeGravacao(agora:Date,titulo=''){
 const d=(n:number)=>String(n).padStart(2,'0'),t=titulo.replace(/\s+/g,' ').trim().slice(0,60);
 return (t||ROTULO_MINHA_VOZ)+' '+d(agora.getDate())+'-'+d(agora.getMonth()+1)+'-'+agora.getFullYear()+' '+d(agora.getHours())+'h'+d(agora.getMinutes());
}
/** Nome que a pessoa digitou, limpo (até 80 letras). Vazio vira o nome sugerido. */
export function limparNome(nome:string,sugerido:string){const n=nome.replace(/[\u0000-\u001f]/g,'').replace(/\s+/g,' ').trim().slice(0,80);return n||sugerido}
/** Nome de arquivo sem acentos nem caracteres problemáticos. */
export function arquivoDaGravacao(nome:string,id:string,formato:AnimarAudioFormat){
 if(!/^[a-z0-9-]{6,64}$/i.test(id))throw Error('Identificador de gravação inválido.');
 const base=nome.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9 ._-]+/g,'').replace(/\s+/g,' ').trim().slice(0,60)||'Gravacao';
 return base+' '+id.slice(0,8)+'.'+formato;
}
export function relogio(ms:number){const s=Math.max(0,Math.floor((Number.isFinite(ms)?ms:0)/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
/** Medidor do expo-audio (dBFS, cerca de -160 a 0) para 0..1. */
export function nivelDoMedidor(db:number|undefined){if(db===undefined||!Number.isFinite(db))return 0;return Math.min(1,Math.max(0,(db+60)/60))}

// ---- Arquivo gravado ----
/** Confere o arquivo gravado pelo conteúdo e mede a duração pelo cabeçalho (não pelo relógio). */
export function conferirGravacao(bytes:Uint8Array):{formato:AnimarAudioFormat;duracaoMs:number;bytes:number}{
 if(!(bytes instanceof Uint8Array)||bytes.length<44)throw Error('A gravação ficou vazia. Grave de novo.');
 if(bytes.length>LIMITE_GRAVACAO_BYTES)throw Error('Gravação grande demais (máximo 64 MB).');
 let info:{format:AnimarAudioFormat;ms:number};
 try{info=animarAudioDuration(bytes)}catch(e){throw Error('O arquivo gravado não pôde ser lido: '+(e instanceof Error?e.message:String(e)))}
 if(info.ms<300)throw Error('Gravação curta demais. Grave pelo menos meio segundo.');
 if(info.ms>LIMITE_GRAVACAO_MS)throw Error('Gravação longa demais (máximo 30 minutos).');
 return {formato:info.format,duracaoMs:info.ms,bytes:bytes.length};
}

// ---- Lista de gravações salvas (indice.json) ----
export type Gravacao={id:string;nome:string;arquivo:string;formato:AnimarAudioFormat;duracaoMs:number;bytes:number;criadoEm:number};
const FORMATOS:readonly AnimarAudioFormat[]=['wav','aac','m4a','mp3'];
export function gravacaoValida(x:unknown):x is Gravacao{
 const g=x as Gravacao;
 return !!g&&typeof g==='object'&&typeof g.id==='string'&&/^[a-z0-9-]{6,64}$/i.test(g.id)&&typeof g.nome==='string'&&g.nome.trim().length>0&&g.nome.length<=80
  &&typeof g.arquivo==='string'&&/^[A-Za-z0-9 ._-]{1,120}$/.test(g.arquivo)&&!g.arquivo.includes('..')&&FORMATOS.includes(g.formato)&&g.arquivo.endsWith('.'+g.formato)
  &&Number.isSafeInteger(g.duracaoMs)&&g.duracaoMs>0&&g.duracaoMs<=LIMITE_GRAVACAO_MS&&Number.isSafeInteger(g.bytes)&&g.bytes>=44&&g.bytes<=LIMITE_GRAVACAO_BYTES&&Number.isSafeInteger(g.criadoEm)&&g.criadoEm>=0;
}
/** Lê o índice; entradas estragadas são descartadas, nunca derrubam a lista. Mais recentes primeiro. */
export function lerIndice(texto:string|null|undefined):Gravacao[]{
 if(!texto)return [];let bruto:unknown;try{bruto=JSON.parse(texto)}catch{return []}
 const lista=Array.isArray(bruto)?bruto:(bruto&&typeof bruto==='object'&&Array.isArray((bruto as {gravacoes?:unknown}).gravacoes)?(bruto as {gravacoes:unknown[]}).gravacoes:[]);
 const vistos=new Set<string>();
 return lista.filter(gravacaoValida).filter(g=>!vistos.has(g.id)&&!!vistos.add(g.id)).sort((a,b)=>b.criadoEm-a.criadoEm).slice(0,MAX_GRAVACOES);
}
export const escreverIndice=(lista:readonly Gravacao[])=>JSON.stringify({versao:1,gravacoes:lista});
export function acrescentarGravacao(lista:readonly Gravacao[],g:Gravacao):Gravacao[]{
 if(!gravacaoValida(g))throw Error('Gravação inválida.');
 if(lista.some(x=>x.id===g.id))throw Error('Gravação repetida.');
 if(lista.length>=MAX_GRAVACOES)throw Error('Limite de '+MAX_GRAVACOES+' gravações. Apague alguma antes.');
 return [g,...lista];
}
export const removerGravacao=(lista:readonly Gravacao[],id:string)=>lista.filter(g=>g.id!==id);
export function renomearGravacao(lista:readonly Gravacao[],id:string,nome:string){return lista.map(g=>g.id===id?{...g,nome:limparNome(nome,g.nome)}:g)}

// ---- Uso nas telas ----
export const descricaoGravacao=(g:Pick<Gravacao,'duracaoMs'|'bytes'|'formato'>)=>relogio(g.duracaoMs)+' · '+g.formato.toUpperCase()+' · '+(g.bytes/1048576).toFixed(1)+' MB';
/** Faixa de narração da linha do tempo do Animar a partir da gravação já copiada para o projeto. */
export function clipeAnimar(g:Pick<Gravacao,'nome'|'duracaoMs'|'formato'>,id:string,localPath:string,inicioMs:number):TimedAudio{
 if(!localPath.startsWith('file:///'))throw Error('A gravação precisa estar no aparelho.');
 if(!localPath.toLowerCase().endsWith('.'+g.formato))throw Error('Extensão do arquivo não corresponde ao formato.');
 if(!Number.isSafeInteger(g.duracaoMs)||g.duracaoMs<1)throw Error('Duração inválida.');
 const inicio=Math.max(0,Math.round(Number.isFinite(inicioMs)?inicioMs:0));
 return {id,title:(ROTULO_MINHA_VOZ+' · '+g.nome).slice(0,240),kind:'NARRATION',localPath,startMs:inicio,sourceDurationMs:g.duracaoMs,sourceInMs:0,sourceOutMs:g.duracaoMs,volume:1,muted:false};
}
