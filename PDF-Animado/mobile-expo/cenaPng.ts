import {zlibSync} from 'fflate';
import type {SceneDraft} from './sceneModel.ts';
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
export function crc32(bytes:Uint8Array,start=0,end=bytes.length){let c=0xffffffff;for(let i=start;i<end;i++)c=CRC[(c^bytes[i])&255]^(c>>>8);return (c^0xffffffff)>>>0}
/** Limites de captura: evita estourar memória do aparelho. */
export const MAX_CAPTURE_SIDE=4096;
/**
 * Codifica RGBA 8 bits (linhas de cima para baixo, sem preenchimento) em PNG.
 * bgra=true troca os canais quando a GPU entregar BGRA. opaque=true grava RGB (sem transparência).
 */
export function encodePNG(width:number,height:number,pixels:Uint8Array,{bgra=false,opaque=true,nivel=6}:{bgra?:boolean;opaque?:boolean;nivel?:0|1|2|3|4|5|6|7|8|9}={}):Uint8Array{
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width>MAX_CAPTURE_SIDE||height>MAX_CAPTURE_SIDE)throw Error('Tamanho de captura inválido.');
 if(pixels.length!==width*height*4)throw Error('Quadro capturado incompleto.');
 const ch=opaque?3:4,row=width*ch+1,raw=new Uint8Array(row*height);
 for(let y=0;y<height;y++){const o=y*row;raw[o]=0;for(let x=0;x<width;x++){const i=(y*width+x)*4,p=o+1+x*ch;raw[p]=pixels[i+(bgra?2:0)];raw[p+1]=pixels[i+1];raw[p+2]=pixels[i+(bgra?0:2)];if(!opaque)raw[p+3]=pixels[i+3]}}
 const idat=zlibSync(raw,{level:nivel}),chunks:Uint8Array[]=[];
 const chunk=(type:string,data:Uint8Array)=>{const c=new Uint8Array(12+data.length),v=new DataView(c.buffer);v.setUint32(0,data.length);for(let i=0;i<4;i++)c[4+i]=type.charCodeAt(i);c.set(data,8);v.setUint32(8+data.length,crc32(c,4,8+data.length));chunks.push(c)};
 const ihdr=new Uint8Array(13),hv=new DataView(ihdr.buffer);hv.setUint32(0,width);hv.setUint32(4,height);ihdr[8]=8;ihdr[9]=opaque?2:6;ihdr[10]=0;ihdr[11]=0;ihdr[12]=0;
 chunk('IHDR',ihdr);chunk('IDAT',idat);chunk('IEND',new Uint8Array(0));
 const sig=[137,80,78,71,13,10,26,10],total=8+chunks.reduce((n,c)=>n+c.length,0),out=new Uint8Array(total);out.set(sig,0);let p=8;for(const c of chunks){out.set(c,p);p+=c.length}return out}
/** Tamanho da captura na proporção do viewport, com o lado maior igual a `longSide`. */
export function captureSize(viewW:number,viewH:number,longSide:number){if(!(viewW>0&&viewH>0)||!(longSide>=16&&longSide<=MAX_CAPTURE_SIDE))throw Error('Área de captura inválida.');const a=viewW/viewH;return a>=1?{width:Math.round(longSide),height:Math.max(1,Math.round(longSide/a))}:{width:Math.max(1,Math.round(longSide*a)),height:Math.round(longSide)}}
/** Câmeras de uma volta completa de 360° em `count` quadros iguais (o último não repete o primeiro). */
export function orbitFrames(v:SceneDraft['camera'],count:number):SceneDraft['camera'][]{if(!Number.isSafeInteger(count)||count<2||count>360)throw Error('Quantidade de quadros inválida.');return Array.from({length:count},(_,i)=>{let a=v.azimuth+i*360/count;a=((a+180)%360+360)%360-180;return {...v,azimuth:a}})}
export const frameName=(i:number)=>'quadro-'+String(i+1).padStart(3,'0')+'.png';
/** Média de blocos 2×2 (suavização por supersampling): a captura é renderizada no dobro e reduzida. */
export function downsample2x(width:number,height:number,px:Uint8Array){if(width%2||height%2||px.length!==width*height*4)throw Error('Quadro para redução inválido.');const w=width/2,h=height/2,out=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<4;c++){const a=((2*y)*width+2*x)*4+c,b=a+width*4;out[(y*w+x)*4+c]=(px[a]+px[a+4]+px[b]+px[b+4]+2)>>2}return out}
