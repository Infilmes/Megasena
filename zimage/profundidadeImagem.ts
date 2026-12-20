// Imagem em pixels para a profundidade no aparelho: lê JPEG (jpeg-js, JavaScript puro) e PNG (fflate),
// aplica a orientação EXIF da foto do celular e redimensiona com o mesmo bicúbico do Pillow
// (coeficientes em ponto fixo de 22 bits, passada horizontal e depois vertical), para que a entrada
// do modelo no celular seja a mesma da referência em Python (integrations/invokeai/depth_local.py).
import {unzlibSync} from 'fflate';
import * as jpeg from 'jpeg-js';

export type Imagem={width:number;height:number;data:Uint8Array}; // RGBA 8 bits, linhas de cima para baixo
export const LADO_MAXIMO=8192;

const isPNG=(b:Uint8Array)=>b.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v);
const isJPEG=(b:Uint8Array)=>b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255;

/** Orientação EXIF (1..8) de um JPEG; 1 quando não houver. */
export function orientacaoExif(b:Uint8Array):number{
 if(!isJPEG(b))return 1;let p=2;
 while(p+4<b.length){
  if(b[p]!==255){p++;continue}const m=b[p+1];if(m===0xd8||m===1||(m>=0xd0&&m<=0xd7)){p+=2;continue}if(m===0xda||m===0xd9)break;
  const len=(b[p+2]<<8)|b[p+3];if(len<2)break;
  if(m===0xe1&&len>=16&&String.fromCharCode(b[p+4],b[p+5],b[p+6],b[p+7])==='Exif'){
   const t=p+10,le=b[t]===0x49;const u16=(o:number)=>le?b[t+o]|(b[t+o+1]<<8):(b[t+o]<<8)|b[t+o+1];const u32=(o:number)=>le?(b[t+o]|(b[t+o+1]<<8)|(b[t+o+2]<<16))+b[t+o+3]*16777216:b[t+o]*16777216+((b[t+o+1]<<16)|(b[t+o+2]<<8)|b[t+o+3]);
   if(t+8>b.length)return 1;const ifd=u32(4);if(t+ifd+2>b.length)return 1;const n=u16(ifd);
   for(let i=0;i<n;i++){const e=ifd+2+i*12;if(t+e+12>b.length)break;if(u16(e)===0x0112){const v=u16(e+8);return v>=1&&v<=8?v:1}}
   return 1;
  }
  p+=2+len;
 }
 return 1;
}

/** Gira/espelha conforme a orientação EXIF, para a foto ficar de pé como aparece na galeria. */
export function aplicarOrientacao(img:Imagem,o:number):Imagem{
 if(o===1)return img;const {width:w,height:h,data:src}=img,troca=o>=5,W=troca?h:w,H=troca?w:h,out=new Uint8Array(W*H*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let X:number,Y:number;
  switch(o){case 2:X=w-1-x;Y=y;break;case 3:X=w-1-x;Y=h-1-y;break;case 4:X=x;Y=h-1-y;break;case 5:X=y;Y=x;break;case 6:X=h-1-y;Y=x;break;case 7:X=h-1-y;Y=w-1-x;break;default:X=y;Y=w-1-x}
  const s=(y*w+x)*4,d=(Y*W+X)*4;out[d]=src[s];out[d+1]=src[s+1];out[d+2]=src[s+2];out[d+3]=src[s+3]}
 return {width:W,height:H,data:out};
}

function decodificarPNG(b:Uint8Array):Imagem{
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength);let p=8,w=0,h=0,bits=0,tipo=0,entrelacado=0,paleta:Uint8Array|null=null,trns:Uint8Array|null=null;const partes:Uint8Array[]=[];
 while(p+12<=b.length){const len=v.getUint32(p),nome=String.fromCharCode(b[p+4],b[p+5],b[p+6],b[p+7]),dados=b.subarray(p+8,p+8+len);if(p+12+len>b.length)throw Error('PNG incompleto.');
  if(nome==='IHDR'){w=v.getUint32(p+8);h=v.getUint32(p+12);bits=b[p+16];tipo=b[p+17];entrelacado=b[p+20]}else if(nome==='PLTE')paleta=dados;else if(nome==='tRNS')trns=dados;else if(nome==='IDAT')partes.push(dados);else if(nome==='IEND')break;
  p+=12+len}
 if(!(w>0&&h>0&&w<=LADO_MAXIMO&&h<=LADO_MAXIMO))throw Error('PNG com tamanho inválido.');
 if(entrelacado)throw Error('PNG entrelaçado: salve a imagem de novo como PNG comum ou JPEG.');
 const canais={0:1,2:3,3:1,4:2,6:4}[tipo as 0|2|3|4|6];if(!canais||![1,2,4,8,16].includes(bits)||(tipo===3&&!paleta))throw Error('Tipo de PNG não suportado.');
 const total=partes.reduce((n,x)=>n+x.length,0),z=new Uint8Array(total);let o=0;for(const x of partes){z.set(x,o);o+=x.length}
 const raw=unzlibSync(z),bpp=Math.max(1,canais*bits/8),linha=Math.ceil(w*canais*bits/8);if(raw.length<h*(linha+1))throw Error('PNG incompleto.');
 const cur=new Uint8Array(linha),ant=new Uint8Array(linha),out=new Uint8Array(w*h*4);
 for(let y=0;y<h;y++){const f=raw[y*(linha+1)],r=raw.subarray(y*(linha+1)+1,(y+1)*(linha+1));
  for(let i=0;i<linha;i++){const a=i>=bpp?cur[i-bpp]:0,c=i>=bpp?ant[i-bpp]:0,u=ant[i];let x=r[i];
   if(f===1)x+=a;else if(f===2)x+=u;else if(f===3)x+=(a+u)>>1;else if(f===4){const pp=a+u-c,pa=Math.abs(pp-a),pb=Math.abs(pp-u),pc=Math.abs(pp-c);x+=pa<=pb&&pa<=pc?a:pb<=pc?u:c}else if(f!==0)throw Error('PNG com filtro inválido.');
   cur[i]=x&255}
  const amostra=(i:number)=>{if(bits===8)return cur[i];if(bits===16)return cur[2*i];const porByte=8/bits,byte=cur[Math.floor(i/porByte)],shift=8-bits*(i%porByte+1);return (byte>>shift)&((1<<bits)-1)};
  const escala=bits<8&&tipo!==3?255/((1<<bits)-1):1;
  for(let x=0;x<w;x++){const d=(y*w+x)*4;
   if(tipo===3){const k=amostra(x);out[d]=paleta![3*k];out[d+1]=paleta![3*k+1];out[d+2]=paleta![3*k+2];out[d+3]=trns&&k<trns.length?trns[k]:255}
   else if(tipo===0||tipo===4){const g=Math.round(amostra(x*canais)*escala);out[d]=out[d+1]=out[d+2]=g;out[d+3]=tipo===4?amostra(x*2+1):255}
   else{out[d]=amostra(x*canais);out[d+1]=amostra(x*canais+1);out[d+2]=amostra(x*canais+2);out[d+3]=tipo===6?amostra(x*4+3):255}}
  ant.set(cur)}
 return {width:w,height:h,data:out};
}

/** Lê PNG ou JPEG em RGBA, já de pé (EXIF). HEIC e outros formatos recebem mensagem clara. */
export function decodificarImagem(b:Uint8Array):Imagem{
 if(isPNG(b))return decodificarPNG(b);
 if(isJPEG(b)){const r=jpeg.decode(b,{useTArray:true,formatAsRGBA:true,maxResolutionInMP:64,maxMemoryUsageInMB:900});
  if(!(r.width>0&&r.height>0&&r.width<=LADO_MAXIMO&&r.height<=LADO_MAXIMO))throw Error('JPEG com tamanho inválido.');
  return aplicarOrientacao({width:r.width,height:r.height,data:r.data as Uint8Array},orientacaoExif(b))}
 throw Error('Use uma foto JPEG ou PNG (fotos HEIC do iPhone: escolha "Mais compatível" ou exporte como JPEG).');
}

// ---- Redimensionamento igual ao Pillow (Resample.c) ----
const bicubico=(x:number)=>{const a=-.5;x=Math.abs(x);return x<1?((a+2)*x-(a+3))*x*x+1:x<2?(((x-5)*x+8)*x-4)*a:0};
const bilinear=(x:number)=>{x=Math.abs(x);return x<1?1-x:0};
type Coef={inicio:Int32Array;tam:Int32Array;k:Float64Array;n:number};
function coeficientes(entrada:number,saida:number,filtro:(x:number)=>number,suporteBase:number):Coef{
 const escala=entrada/saida,fe=Math.max(1,escala),suporte=suporteBase*fe,n=Math.ceil(suporte)*2+1,k=new Float64Array(saida*n),inicio=new Int32Array(saida),tam=new Int32Array(saida);
 for(let x=0;x<saida;x++){const centro=(x+.5)*escala,ss=1/fe;let xmin=Math.trunc(centro-suporte+.5);if(xmin<0)xmin=0;let xmax=Math.trunc(centro+suporte+.5);if(xmax>entrada)xmax=entrada;xmax-=xmin;let soma=0;
  for(let i=0;i<xmax;i++){const w=filtro((i+xmin-centro+.5)*ss);k[x*n+i]=w;soma+=w}
  for(let i=0;i<xmax;i++)if(soma!==0)k[x*n+i]/=soma;inicio[x]=xmin;tam[x]=xmax}
 return {inicio,tam,k,n};
}
const PREC=22,UM=1<<PREC,METADE=1<<(PREC-1);
function fixo(c:Coef){const r=new Float64Array(c.k.length);for(let i=0;i<c.k.length;i++){const v=c.k[i]*UM;r[i]=v<0?Math.trunc(-.5+v):Math.trunc(.5+v)}return r}
const clip8=(s:number)=>{const v=Math.floor(s/UM);return v<0?0:v>255?255:v};

/** Bicúbico do Pillow para RGB(A) 8 bits (canal alfa também é reamostrado). */
export function redimensionarBicubico(img:Imagem,W:number,H:number):Imagem{
 if(!(Number.isSafeInteger(W)&&Number.isSafeInteger(H)&&W>0&&H>0))throw Error('Tamanho de destino inválido.');
 const {width:w,height:h,data}=img;
 let meio=data,mw=w;
 if(W!==w){const c=coeficientes(w,W,bicubico,2),kk=fixo(c);meio=new Uint8Array(W*h*4);mw=W;
  for(let y=0;y<h;y++)for(let x=0;x<W;x++){const b=c.inicio[x],t=c.tam[x],o=x*c.n;let s0=METADE,s1=METADE,s2=METADE,s3=METADE;for(let i=0;i<t;i++){const p=(y*w+b+i)*4,k=kk[o+i];s0+=data[p]*k;s1+=data[p+1]*k;s2+=data[p+2]*k;s3+=data[p+3]*k}const d=(y*W+x)*4;meio[d]=clip8(s0);meio[d+1]=clip8(s1);meio[d+2]=clip8(s2);meio[d+3]=clip8(s3)}}
 if(H===h)return {width:mw,height:h,data:meio};
 const c=coeficientes(h,H,bicubico,2),kk=fixo(c),out=new Uint8Array(mw*H*4);
 for(let y=0;y<H;y++){const b=c.inicio[y],t=c.tam[y],o=y*c.n;for(let x=0;x<mw;x++){let s0=METADE,s1=METADE,s2=METADE,s3=METADE;for(let i=0;i<t;i++){const p=((b+i)*mw+x)*4,k=kk[o+i];s0+=meio[p]*k;s1+=meio[p+1]*k;s2+=meio[p+2]*k;s3+=meio[p+3]*k}const d=(y*mw+x)*4;out[d]=clip8(s0);out[d+1]=clip8(s1);out[d+2]=clip8(s2);out[d+3]=clip8(s3)}}
 return {width:mw,height:H,data:out};
}

/** Reamostragem bilinear do Pillow para um campo float (modo "F"), com antisserrilhado na redução. */
export function redimensionarCampo(v:Float32Array,w:number,h:number,W:number,H:number):Float32Array{
 if(v.length!==w*h)throw Error('Campo inválido.');let meio=v;
 if(W!==w){const c=coeficientes(w,W,bilinear,1);meio=new Float32Array(W*h);for(let y=0;y<h;y++)for(let x=0;x<W;x++){let s=0;for(let i=0;i<c.tam[x];i++)s+=v[y*w+c.inicio[x]+i]*c.k[x*c.n+i];meio[y*W+x]=s}}
 if(H===h)return meio;const c=coeficientes(h,H,bilinear,1),out=new Float32Array(W*H);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let s=0;for(let i=0;i<c.tam[y];i++)s+=meio[(c.inicio[y]+i)*W+x]*c.k[y*c.n+i];out[y*W+x]=s}
 return out;
}

/** Reduz para caber em `lado` (lado maior), mantendo a proporção. Imagens menores ficam iguais. */
export function caber(img:Imagem,lado:number):Imagem{const m=Math.max(img.width,img.height);if(m<=lado)return img;const s=lado/m;return redimensionarBicubico(img,Math.max(1,Math.round(img.width*s)),Math.max(1,Math.round(img.height*s)))}
