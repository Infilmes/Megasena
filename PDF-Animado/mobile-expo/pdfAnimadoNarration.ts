// Narração por página com as 42 vozes do Rápido (lógica pura, testável em Node).
// O motor é injetado: no app vem de vozesRapido.abrirRapido(); nos testes, um motor de mentira.
// O WAV gerado entra no PDF como áudio da página pelo mecanismo existente (nativePageMedia / audioTracks).
import {wav16} from './vozTexto.ts';
import {frases} from './rapidoTexto.ts';
import {falanteDaVoz,TOTAL_VOZES} from './vozesRapidoLogica.ts';
import type {StagedMedia} from './nativePageMedia.ts';
export const NARRATION_PREFIX='Narração · Voz ';
export const MAX_NARRATION_TEXT=4000;
export type NarrationEngine={taxa:number;frase:(texto:string,falante:number,opc?:{semente?:number;velocidade?:number})=>Promise<Float32Array>};
export function narrationText(raw:string){const t=raw.replace(/\s+/g,' ').trim();if(!t)throw Error('Escreva o texto da página para narrar.');if(t.length>MAX_NARRATION_TEXT)throw Error('Texto longo demais para uma página (máximo '+MAX_NARRATION_TEXT+' letras).');return t}
export const narrationTitle=(voice:number,pageIndex:number)=>NARRATION_PREFIX+voice+' · página '+(pageIndex+1);
export const isGeneratedNarration=(m:{kind:string;title:string})=>m.kind==='audio'&&m.title.startsWith(NARRATION_PREFIX);
export const validVoice=(v:number)=>Number.isInteger(v)&&v>=1&&v<=TOTAL_VOZES;
/** Junta os pedaços de fala com uma pausa curta entre frases. */
export function joinSpeech(parts:readonly Float32Array[],rate:number,gapMs=220){
 const gap=Math.max(0,Math.round(rate*gapMs/1000)),total=parts.reduce((s,p)=>s+p.length,0)+gap*Math.max(0,parts.length-1),out=new Float32Array(total);let o=0;
 parts.forEach((p,i)=>{out.set(p,o);o+=p.length+(i<parts.length-1?gap:0)});return out;
}
/** Gera o WAV (16 bits, mono) da página com a voz 1..42. Para se `ativo()` ficar falso. */
export async function synthesizeNarration(engine:NarrationEngine,text:string,voice:number,onProgress?:(i:number,total:number)=>void,ativo:()=>boolean=()=>true):Promise<Uint8Array>{
 const falante=falanteDaVoz(voice),lista=frases(narrationText(text)),parts:Float32Array[]=[];
 if(!lista.length)throw Error('Nada para narrar.');
 for(let i=0;i<lista.length;i++){if(!ativo())throw Error('Narração cancelada.');onProgress?.(i,lista.length);const a=await engine.frase(lista[i],falante,{semente:i});if(a.length)parts.push(a)}
 if(!parts.length)throw Error('A voz não produziu áudio.');
 if(!Number.isInteger(engine.taxa)||engine.taxa<8000||engine.taxa>192000)throw Error('Taxa de áudio inválida.');
 return wav16(joinSpeech(parts,engine.taxa),engine.taxa);
}
/** Lê um WAV PCM 16 bits (o que wav16 produz). */
export function parseWav16(bytes:Uint8Array){
 const at=(i:number,s:string)=>[...s].every((c,k)=>bytes[i+k]===c.charCodeAt(0));
 if(bytes.length<44||!at(0,'RIFF')||!at(8,'WAVE'))throw Error('WAV inválido.');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let pos=12,fmt:{channels:number;rate:number;bits:number}|null=null;
 while(pos+8<=bytes.length){const id=String.fromCharCode(...bytes.subarray(pos,pos+4)),size=v.getUint32(pos+4,true),body=pos+8;
  if(id==='fmt '){if(size<16||body+16>bytes.length)throw Error('WAV inválido.');if(v.getUint16(body,true)!==1)throw Error('WAV não é PCM.');fmt={channels:v.getUint16(body+2,true),rate:v.getUint32(body+4,true),bits:v.getUint16(body+14,true)}}
  else if(id==='data'){if(!fmt||fmt.bits!==16||fmt.channels<1)throw Error('WAV não é PCM 16 bits.');const len=Math.min(size,bytes.length-body)&~1,frames=Math.floor(len/2/fmt.channels);
   return {rate:fmt.rate,channels:fmt.channels,frames,durationMs:Math.round(frames*1000/fmt.rate),sample:(frame:number,ch=0)=>v.getInt16(body+(frame*fmt!.channels+ch)*2,true)/32768}}
  pos=body+size+(size&1)}
 throw Error('WAV sem áudio.');
}
/** Forma de onda simples: pico absoluto por faixa, 0..1. */
export function waveformPeaks(bytes:Uint8Array,bars=48):number[]{
 const w=parseWav16(bytes),n=Math.max(1,Math.floor(bars)),out=new Array<number>(n).fill(0);if(!w.frames)return out;
 for(let b=0;b<n;b++){const a=Math.floor(b*w.frames/n),z=Math.max(a+1,Math.floor((b+1)*w.frames/n));let peak=0;const step=Math.max(1,Math.floor((z-a)/512));for(let f=a;f<z&&f<w.frames;f+=step){const x=Math.abs(w.sample(f));if(x>peak)peak=x}out[b]=Math.min(1,peak)}
 return out;
}
/** Anexa (ou troca) a narração gerada da página na lista de mídias que vai para nativePageMedia. */
export function attachNarration(media:readonly StagedMedia[],pageIndex:number,voice:number,wav:Uint8Array):StagedMedia[]{
 if(!validVoice(voice))throw Error('Escolha uma voz de 1 a '+TOTAL_VOZES+'.');parseWav16(wav);
 return [...media.filter(m=>!(m.pageIndex===pageIndex&&isGeneratedNarration(m))),{kind:'audio',pageIndex,title:narrationTitle(voice,pageIndex),bytes:wav}];
}
