export type TimedAudio={id:string;title:string;kind:'SOUNDTRACK'|'EFFECT'|'NARRATION'|'VIDEO';localPath:string;startMs:number;sourceDurationMs:number;sourceInMs:number;sourceOutMs:number;volume:number;muted:boolean};
const ref=/^pdfanimado-resource:[a-f0-9]{64}$/;
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v);
export function wavDuration(bytes:Uint8Array){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),tag=(i:number,s:string)=>i>=0&&i+s.length<=bytes.length&&Array.from(s).every((c,n)=>bytes[i+n]===c.charCodeAt(0));
 if(bytes.length<44||!tag(0,'RIFF')||!tag(8,'WAVE')||v.getUint32(4,true)+8!==bytes.length)throw Error('Selecione WAV PCM local válido.');
 let rate=0,align=0,data=-1;
 for(let i=12;i+8<=bytes.length;){const n=v.getUint32(i+4,true),start=i+8,end=start+n;if(end>bytes.length||end+(n%2)>bytes.length)throw Error('WAV truncado.');
  if(tag(i,'fmt ')){if(rate||n<16||v.getUint16(start,true)!==1)throw Error('Formato WAV PCM inválido.');const channels=v.getUint16(start+2,true),sample=v.getUint32(start+4,true),bits=v.getUint16(start+14,true);align=v.getUint16(start+12,true);rate=v.getUint32(start+8,true);if(channels<1||channels>8||sample<8000||sample>192000||![8,16,24,32].includes(bits)||align!==channels*bits/8||rate!==sample*align)throw Error('Metadados WAV inválidos.')}
  if(tag(i,'data')){if(data!==-1)throw Error('Dados WAV duplicados.');data=n}i=end+(n%2);
 }
 if(!rate||data<=0||data%align)throw Error('WAV sem amostras completas.');const ms=Math.floor(data*1000/rate);if(!int(ms)||ms<1||ms>3600000)throw Error('Duração WAV fora do limite.');return ms
}
export function validateTimedAudio(duration:number,clips:unknown,portable=false):TimedAudio[]{
 if(!Array.isArray(clips)||clips.length>12)throw Error('Limite de faixas de áudio.');const seen=new Set<string>();
 for(const raw of clips){const c=raw as TimedAudio;if(!c||typeof c.id!=='string'||!c.id.trim()||c.id.length>120||seen.has(c.id)||typeof c.title!=='string'||!c.title.trim()||c.title.length>240||!['SOUNDTRACK','EFFECT','NARRATION','VIDEO'].includes(c.kind)||typeof c.localPath!=='string'||!(portable?ref.test(c.localPath):c.localPath.startsWith('file:///'))||!int(c.startMs)||!int(c.sourceDurationMs)||!int(c.sourceInMs)||!int(c.sourceOutMs)||c.sourceDurationMs<1||c.sourceDurationMs>3600000||c.startMs<0||c.sourceInMs<0||c.sourceOutMs<=c.sourceInMs||c.sourceOutMs>c.sourceDurationMs||c.startMs+c.sourceOutMs-c.sourceInMs>duration||!Number.isFinite(c.volume)||c.volume<0||c.volume>1||typeof c.muted!=='boolean')throw Error('Faixa temporal inválida.');seen.add(c.id)}
 return clips as TimedAudio[];
}
export function audioFrame(clip:TimedAudio,timeMs:number,playing:boolean){const active=playing&&Number.isFinite(timeMs)&&timeMs>=clip.startMs&&timeMs<clip.startMs+clip.sourceOutMs-clip.sourceInMs;return {active,positionMs:active?clip.sourceInMs+timeMs-clip.startMs:clip.sourceInMs,volume:clip.muted?0:clip.volume}}
export function resizeTimedAudio(clips:TimedAudio[],duration:number){return validateTimedAudio(duration,clips)}

export function foregroundVideo(clips:TimedAudio[],timeMs:number){return [...clips].reverse().find(c=>c.kind==='VIDEO'&&audioFrame(c,timeMs,true).active)??null}
