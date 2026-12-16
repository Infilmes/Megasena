// Duração local de áudio comprimido para a tela Animar (MP3, AAC/ADTS, M4A).
// Só lê cabeçalhos do arquivo: não usa rede, não decodifica amostras e não inventa duração.
// A reprodução usa o player nativo do expo-audio (AVPlayer no iPhone, ExoPlayer no Android).
import {wavDuration} from './timedAudio.ts';

export type AnimarAudioFormat='wav'|'mp3'|'aac'|'m4a';
export const ANIMAR_AUDIO_MAX=64*1024*1024;
export const animarAudioMimes=['audio/wav','audio/x-wav','audio/wave','audio/mpeg','audio/mp3','audio/aac','audio/x-aac','audio/aacp','audio/mp4','audio/x-m4a','audio/m4a'];
export const animarAudioExt:Record<AnimarAudioFormat,string>={wav:'.wav',mp3:'.mp3',aac:'.aac',m4a:'.m4a'};

const ascii=(b:Uint8Array,at:number,s:string)=>at>=0&&at+s.length<=b.length&&Array.from(s).every((c,i)=>b[at+i]===c.charCodeAt(0));
const limitMs=(ms:number)=>{const n=Math.floor(ms);if(!Number.isSafeInteger(n)||n<1||n>3600000)throw Error('Duração do áudio fora do limite.');return n};

/** Tamanho da etiqueta ID3v2 no início (0 se não houver). */
export function id3Size(b:Uint8Array){
 if(!ascii(b,0,'ID3')||b.length<10)return 0;
 if([6,7,8,9].some(i=>b[i]&0x80))throw Error('Etiqueta ID3 inválida.');
 const size=(b[6]<<21)|(b[7]<<14)|(b[8]<<7)|b[9],footer=(b[5]&0x10)?10:0,total=10+size+footer;
 if(total>b.length)throw Error('Etiqueta ID3 truncada.');return total;
}

type MpegFrame={size:number;samples:number;rate:number;mpeg1:boolean;mono:boolean;layer:number};
const BITRATES:Record<string,number[]>={
 '1-1':[0,32,64,96,128,160,192,224,256,288,320,352,384,416,448],
 '1-2':[0,32,48,56,64,80,96,112,128,160,192,224,256,320,384],
 '1-3':[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320],
 '2-1':[0,32,48,56,64,80,96,112,128,144,160,176,192,224,256],
 '2-2':[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160],
};
/** Lê um cabeçalho de quadro MPEG de áudio; null se não for quadro válido. */
export function mpegFrame(b:Uint8Array,at:number):MpegFrame|null{
 if(at+4>b.length||b[at]!==0xff||(b[at+1]&0xe0)!==0xe0)return null;
 const ver=(b[at+1]>>3)&3,layerBits=(b[at+1]>>1)&3,bri=(b[at+2]>>4)&15,sri=(b[at+2]>>2)&3,pad=(b[at+2]>>1)&1,mode=(b[at+3]>>6)&3;
 if(ver===1||layerBits===0||bri===0||bri===15||sri===3)return null;
 const layer=4-layerBits,mpeg1=ver===3,rate=[44100,48000,32000][sri]/(ver===3?1:ver===2?2:4);
 const kbps=BITRATES[(mpeg1?'1-':'2-')+(mpeg1?layer:layer===1?1:2)][bri]*1000;
 const samples=layer===1?384:layer===2||mpeg1?1152:576;
 const size=layer===1?(Math.floor(12*kbps/rate)+pad)*4:Math.floor(samples/8*kbps/rate)+pad;
 if(size<4)return null;return {size,samples,rate,mpeg1,mono:mode===3,layer};
}
/** Duração de MP3 (CBR, VBR com Xing/Info ou VBRI, ou varredura completa de quadros). */
export function mp3Duration(b:Uint8Array){
 if(!(b instanceof Uint8Array)||b.length<4||b.length>ANIMAR_AUDIO_MAX)throw Error('MP3 fora do limite.');
 let at=id3Size(b),first:MpegFrame|null=null;
 // Aceita lixo curto antes do primeiro quadro, mas exige dois quadros seguidos para evitar falso positivo.
 for(const end=Math.min(b.length,at+65536);at<end;at++){const f=mpegFrame(b,at);if(f&&(at+f.size===b.length||mpegFrame(b,at+f.size))){first=f;break}}
 if(!first)throw Error('MP3 sem quadros de áudio válidos.');
 if(first.layer===3){
  const side=first.mpeg1?(first.mono?17:32):(first.mono?9:17),x=at+4+side;
  if((ascii(b,x,'Xing')||ascii(b,x,'Info'))&&x+12<=b.length&&(b[x+7]&1)){const frames=new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(x+8);if(frames>0)return limitMs(frames*first.samples*1000/first.rate)}
  const v=at+36;if(ascii(b,v,'VBRI')&&v+18<=b.length){const frames=new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(v+14);if(frames>0)return limitMs(frames*first.samples*1000/first.rate)}
 }
 let samples=0,frames=0;
 while(at<b.length){const f=mpegFrame(b,at);if(!f){if(ascii(b,at,'TAG')||ascii(b,at,'APETAGEX')||ascii(b,at,'LYRICS'))break;if(frames>=2&&b.length-at<4096)break;throw Error('MP3 corrompido.')}if(f.rate!==first.rate)throw Error('MP3 com taxa de amostragem variável não suportado.');samples+=f.samples;frames++;at+=f.size;if(frames>2000000)throw Error('MP3 longo demais.')}
 if(frames<1)throw Error('MP3 sem quadros completos.');return limitMs(samples*1000/first.rate);
}
const ADTS_RATES=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000,7350];
/** Duração de AAC cru (ADTS), quadro a quadro. */
export function adtsDuration(b:Uint8Array){
 if(!(b instanceof Uint8Array)||b.length<7||b.length>ANIMAR_AUDIO_MAX)throw Error('AAC fora do limite.');
 let at=id3Size(b),samples=0,frames=0,rate=0;
 while(at+7<=b.length){
  if(b[at]!==0xff||(b[at+1]&0xf6)!==0xf0){if(frames>=2&&(ascii(b,at,'TAG')||ascii(b,at,'APETAGEX')))break;if(frames>=2&&b.length-at<7)break;throw Error('AAC (ADTS) corrompido.')}
  const sri=(b[at+2]>>2)&15,len=((b[at+3]&3)<<11)|(b[at+4]<<3)|(b[at+5]>>5),blocks=(b[at+6]&3)+1,header=(b[at+1]&1)?7:9;
  if(sri>=ADTS_RATES.length||len<header)throw Error('Quadro AAC inválido.');
  if(rate&&ADTS_RATES[sri]!==rate)throw Error('AAC com taxa variável não suportado.');rate=ADTS_RATES[sri];
  if(at+len>b.length){if(frames>=1)break;throw Error('AAC truncado.')}
  samples+=1024*blocks;frames++;at+=len;if(frames>4000000)throw Error('AAC longo demais.');
 }
 if(!frames)throw Error('AAC sem quadros.');return limitMs(samples*1000/rate);
}
type Box={type:string;start:number;end:number};
function boxes(v:DataView,b:Uint8Array,start:number,end:number,budget:{n:number}){const out:Box[]=[];for(let at=start;at<end;){if(--budget.n<0||end-at<8)throw Error('Caixa M4A inválida.');let size=v.getUint32(at),header=8;const type=String.fromCharCode(...b.subarray(at+4,at+8));if(size===1){if(end-at<16)throw Error('Caixa M4A truncada.');const n=v.getBigUint64(at+8);if(n>BigInt(end-at))throw Error('Caixa M4A fora do limite.');size=Number(n);header=16}else if(size===0)size=end-at;if(size<header||size>end-at)throw Error('Caixa M4A truncada.');out.push({type,start:at+header,end:at+size});at+=size}return out}
function timeBox(v:DataView,b:Uint8Array,box:Box){const ver=b[box.start];if(ver===0&&box.end-box.start>=20){const scale=v.getUint32(box.start+12),d=v.getUint32(box.start+16);if(d===0xffffffff)return null;return {scale,d}}if(ver===1&&box.end-box.start>=32){const scale=v.getUint32(box.start+20),n=v.getBigUint64(box.start+24);if(n>BigInt(Number.MAX_SAFE_INTEGER))return null;return {scale,d:Number(n)}}throw Error('Cabeçalho de tempo M4A inválido.')}
/** Lista de edição (edts/elst): duração apresentada, que desconta o atraso inicial do codificador AAC. */
function editListMs(v:DataView,b:Uint8Array,trak:Box[],budget:{n:number},movieScale:number){const edts=trak.find(x=>x.type==='edts');if(!edts)return null;const elst=boxes(v,b,edts.start,edts.end,budget).find(x=>x.type==='elst');if(!elst||elst.end-elst.start<8)return null;const ver=b[elst.start],n=v.getUint32(elst.start+4),step=ver===1?20:12;if(n<1||n>1000||elst.start+8+n*step>elst.end)return null;let total=0;for(let i=0,at=elst.start+8;i<n;i++,at+=step){const dur=ver===1?Number(v.getBigUint64(at)):v.getUint32(at),media=ver===1?Number(v.getBigInt64(at+8)):v.getInt32(at+4);if(media!==-1)total+=dur}return total>0?total*1000/movieScale:null}
/** Duração de M4A/MP4 só de áudio, pela faixa de som (mdhd). */
export function m4aDuration(b:Uint8Array){
 if(!(b instanceof Uint8Array)||b.length<32||b.length>ANIMAR_AUDIO_MAX)throw Error('M4A fora do limite.');
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),budget={n:100000},top=boxes(v,b,0,b.length,budget);
 if(top[0]?.type!=='ftyp')throw Error('M4A sem cabeçalho ftyp.');if(top.some(x=>x.type==='moof'))throw Error('M4A fragmentado não suportado.');
 if(!top.some(x=>x.type==='mdat'&&x.end>x.start))throw Error('M4A sem dados de áudio.');
 const moov=top.filter(x=>x.type==='moov');if(moov.length!==1)throw Error('M4A sem moov.');
 const mkids=boxes(v,b,moov[0].start,moov[0].end,budget),mvhd=mkids.find(x=>x.type==='mvhd'),movie=mvhd?timeBox(v,b,mvhd):null;
 let best=0;for(const trak of mkids.filter(x=>x.type==='trak')){const tk=boxes(v,b,trak.start,trak.end,budget),mdia=tk.find(x=>x.type==='mdia'),edited=movie&&movie.scale>0?editListMs(v,b,tk,budget,movie.scale):null;if(!mdia)continue;const kids=boxes(v,b,mdia.start,mdia.end,budget),hdlr=kids.find(x=>x.type==='hdlr'),mdhd=kids.find(x=>x.type==='mdhd');if(!hdlr||!mdhd||hdlr.end-hdlr.start<12)continue;const handler=String.fromCharCode(...b.subarray(hdlr.start+8,hdlr.start+12));if(handler==='vide')throw Error('Arquivo tem vídeo: use Importar vídeo MP4.');if(handler!=='soun')continue;if(edited){best=Math.max(best,edited);continue}const t=timeBox(v,b,mdhd);if(t&&t.scale>0)best=Math.max(best,t.d*1000/t.scale)}
 if(!best)throw Error('M4A sem faixa de áudio com duração.');return limitMs(best);
}
/** Reconhece o formato pelo conteúdo (não pela extensão). */
export function detectAudio(b:Uint8Array):AnimarAudioFormat{
 if(ascii(b,0,'RIFF')&&ascii(b,8,'WAVE'))return 'wav';
 if(ascii(b,4,'ftyp'))return 'm4a';
 const at=id3Size(b);
 if(b[at]===0xff&&(b[at+1]&0xf6)===0xf0)return 'aac';
 for(let i=at,end=Math.min(b.length,at+65536);i<end;i++)if(mpegFrame(b,i))return 'mp3';
 throw Error('Formato de áudio não reconhecido. Use WAV, MP3, AAC ou M4A.');
}
export function animarAudioDuration(b:Uint8Array):{format:AnimarAudioFormat;ms:number}{
 const format=detectAudio(b);
 return {format,ms:format==='wav'?wavDuration(b):format==='mp3'?mp3Duration(b):format==='aac'?adtsDuration(b):m4aDuration(b)};
}
/** Formato da faixa pela extensão do arquivo copiado para o projeto. */
export function animarAudioFormatOf(path:string):AnimarAudioFormat|null{const m=/\.(wav|mp3|aac|m4a)$/i.exec(path);return m?m[1].toLowerCase() as AnimarAudioFormat:null}
