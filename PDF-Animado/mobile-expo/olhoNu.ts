// "3D a olho nu" (foto que se mexe em profundidade): a foto vira camadas por faixa de profundidade
// (imagem de profundidade em camadas). Cada camada guarda só a sua faixa e as mais próximas; o que fica
// atrás de um objeto próximo é preenchido (push-pull) a partir dos pixels mais distantes, para não
// aparecer "fantasma" quando a camada da frente se desloca. O movimento é paralaxe + avanço em direção
// a quem olha, controlado pelo giroscópio, pelo dedo ou pela animação automática.
// Tudo aqui é cálculo puro: o mesmo código monta as camadas no celular, desenha os quadros de amostra e
// decide a pose de cada tempo na camada do Animar e no leitor do PDF (mesmo tempo = mesmo quadro).
import {redimensionarBicubico,redimensionarCampo,type Imagem} from './profundidadeImagem.ts';

import {depthMotions} from './timelineModel.ts';
export const MOVIMENTOS=depthMotions;
export type Movimento=typeof MOVIMENTOS[number];
export const nomeMovimento:Record<Movimento,string>={orbita:'Órbita',balanco:'Balanço',aproximar:'Aproximar'};
export type Camada={rgba:Uint8Array;z:number}; // z: profundidade representativa (0 longe .. 1 perto)
export type Cena={width:number;height:number;camadas:Camada[]};
export type Entrada={x:number;y:number}; // -1..1 (inclinação do aparelho, dedo ou animação)
export type Pose={dx:number;dy:number;escala:number}; // dx/dy em fração da largura/altura

const suave=(a:number,b:number,x:number)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};

/** Suaviza o mapa (caixa 2r+1) para as bordas das camadas não ficarem serrilhadas. */
function borrar(v:Float32Array,w:number,h:number,r:number){
 const a=new Float32Array(v.length),b=new Float32Array(v.length);
 for(let y=0;y<h;y++){let s=0;for(let x=-r;x<=r;x++)s+=v[y*w+Math.min(w-1,Math.max(0,x))];for(let x=0;x<w;x++){a[y*w+x]=s/(2*r+1);s+=v[y*w+Math.min(w-1,x+r+1)]-v[y*w+Math.max(0,x-r)]}}
 for(let x=0;x<w;x++){let s=0;for(let y=-r;y<=r;y++)s+=a[Math.min(h-1,Math.max(0,y))*w+x];for(let y=0;y<h;y++){b[y*w+x]=s/(2*r+1);s+=a[Math.min(h-1,y+r+1)*w+x]-a[Math.max(0,y-r)*w+x]}}
 return b;
}

/** Preenche pixels desconhecidos (peso 0) com a média dos conhecidos em pirâmide (push-pull). */
export function preencher(rgb:Float32Array,peso:Float32Array,w:number,h:number){
 const niveis:{c:Float32Array;p:Float32Array;w:number;h:number}[]=[{c:rgb,p:peso,w,h}];
 while(niveis[niveis.length-1].w>1||niveis[niveis.length-1].h>1){const f=niveis[niveis.length-1],W=Math.ceil(f.w/2),H=Math.ceil(f.h/2),c=new Float32Array(W*H*3),p=new Float32Array(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){let s=0,r=0,g=0,b=0;for(let j=0;j<2;j++)for(let i=0;i<2;i++){const X=2*x+i,Y=2*y+j;if(X>=f.w||Y>=f.h)continue;const k=Y*f.w+X,q=f.p[k];s+=q;r+=f.c[3*k]*q;g+=f.c[3*k+1]*q;b+=f.c[3*k+2]*q}const o=y*W+x;if(s>0){c[3*o]=r/s;c[3*o+1]=g/s;c[3*o+2]=b/s}p[o]=Math.min(1,s)}
  niveis.push({c,p,w:W,h:H})}
 for(let n=niveis.length-2;n>=0;n--){const f=niveis[n],g=niveis[n+1];
  for(let y=0;y<f.h;y++)for(let x=0;x<f.w;x++){const k=y*f.w+x,q=f.p[k];if(q>=1)continue;
   const gx=Math.min(g.w-1,Math.max(0,(x+.5)/2-.5)),gy=Math.min(g.h-1,Math.max(0,(y+.5)/2-.5)),x0=Math.floor(gx),y0=Math.floor(gy),x1=Math.min(g.w-1,x0+1),y1=Math.min(g.h-1,y0+1),fx=gx-x0,fy=gy-y0;
   for(let c=0;c<3;c++){const v=(g.c[3*(y0*g.w+x0)+c]*(1-fx)+g.c[3*(y0*g.w+x1)+c]*fx)*(1-fy)+(g.c[3*(y1*g.w+x0)+c]*(1-fx)+g.c[3*(y1*g.w+x1)+c]*fx)*fy;f.c[3*k+c]=q*f.c[3*k+c]+(1-q)*v}
   f.p[k]=1}}
}

/**
 * Monta as camadas da cena a partir da foto (RGBA de pé) e do mapa de profundidade (0..255, 255 = perto)
 * de qualquer resolução. `lado` limita o tamanho das camadas (memória do aparelho).
 */
export function montarCena(foto:Imagem,mapa:{width:number;height:number;data:Uint8Array},{camadas=6,lado=900}:{camadas?:number;lado?:number}={}):Cena{
 if(!Number.isSafeInteger(camadas)||camadas<2||camadas>12)throw Error('Número de camadas inválido.');
 if(mapa.data.length!==mapa.width*mapa.height)throw Error('Mapa de profundidade inválido.');
 const m=Math.max(foto.width,foto.height),s=Math.min(1,lado/m),w=Math.max(2,Math.round(foto.width*s)),h=Math.max(2,Math.round(foto.height*s));
 const img=w===foto.width&&h===foto.height?foto:redimensionarBicubico(foto,w,h);
 const bruto=new Float32Array(mapa.data.length);for(let i=0;i<bruto.length;i++)bruto[i]=mapa.data[i]/255;
 const d=borrar(redimensionarCampo(bruto,mapa.width,mapa.height,w,h),w,h,Math.max(1,Math.round(Math.max(w,h)/300)));
 let lo=1,hi=0;for(const v of d){if(v<lo)lo=v;if(v>hi)hi=v}if(hi-lo<.03)throw Error('A foto quase não tem diferença de profundidade.');
 for(let i=0;i<d.length;i++)d[i]=(d[i]-lo)/(hi-lo);
 const n=camadas,borda=.35/n,out:Camada[]=[];
 for(let k=0;k<n;k++){const t0=k/n,t1=(k+1)/n,rgb=new Float32Array(w*h*3),peso=new Float32Array(w*h),rgba=new Uint8Array(w*h*4);
  // pixels conhecidos desta camada: a própria faixa e as mais distantes (o que fica atrás do que está mais perto)
  for(let i=0;i<w*h;i++){const conhecido=k===n-1?1:1-suave(t1-borda,t1+borda,d[i]);peso[i]=conhecido>.98?1:0;rgb[3*i]=img.data[4*i];rgb[3*i+1]=img.data[4*i+1];rgb[3*i+2]=img.data[4*i+2]}
  if(k<n-1)preencher(rgb,peso,w,h);
  for(let i=0;i<w*h;i++){const a=k===0?1:suave(t0-borda,t0+borda,d[i]);const orig=k===n-1?1:1-suave(t1-borda,t1+borda,d[i]);
   for(let c=0;c<3;c++)rgba[4*i+c]=Math.round(orig*img.data[4*i+c]+(1-orig)*rgb[3*i+c]);rgba[4*i+3]=Math.round(255*a)}
  out.push({rgba,z:k===0?0:(t0+t1)/2})}
 return {width:w,height:h,camadas:out};
}

/** Posição da animação automática no tempo (ms), para cada movimento. Determinística e cíclica (período em ms). */
export function entradaAutomatica(movimento:Movimento,ms:number,periodo=6000):Entrada&{avanco:number}{
 const f=((ms%periodo)+periodo)%periodo/periodo,a=2*Math.PI*f;
 if(movimento==='balanco')return {x:Math.sin(a),y:0,avanco:.15*(1-Math.cos(a))};
 if(movimento==='aproximar')return {x:.25*Math.sin(a),y:.15*Math.sin(2*a),avanco:.5*(1-Math.cos(a))};
 return {x:Math.sin(a),y:.6*Math.cos(a),avanco:.25*(1-Math.cos(a))};
}

/** Pose de uma camada: paralaxe em torno do plano de foco e avanço (as camadas próximas crescem mais). */
export function poseCamada(z:number,e:Entrada&{avanco?:number},forca=1):Pose{
 const k=Math.max(0,Math.min(1.5,forca)),foco=.35,x=Math.max(-1,Math.min(1,e.x)),y=Math.max(-1,Math.min(1,e.y)),av=Math.max(0,Math.min(1,e.avanco??0));
 return {dx:(z-foco)*.05*k*x,dy:(z-foco)*.035*k*y,escala:1.06+(z-foco)*.03*k*Math.abs(x)+z*.1*k*av};
}

/** Converte inclinação do aparelho (radianos, DeviceMotion: beta frente/trás, gamma lados) em entrada -1..1. */
export function entradaGiroscopio(beta:number,gamma:number,repouso=0.6):Entrada{
 const lim=.45;return {x:Math.max(-1,Math.min(1,(gamma||0)/lim)),y:Math.max(-1,Math.min(1,((beta||0)-repouso)/lim))};
}

/** Desenha um quadro (RGBA) compondo as camadas com a pose de cada uma (amostragem bilinear). */
export function desenharQuadro(c:Cena,e:Entrada&{avanco?:number},forca=1,W=c.width,H=c.height):Uint8Array{
 const out=new Float32Array(W*H*3);
 for(const cam of c.camadas){const p=poseCamada(cam.z,e,forca),cx=c.width/2,cy=c.height/2,sx=c.width/W,sy=c.height/H;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const X=((x+.5)*sx-cx-p.dx*c.width)/p.escala+cx-.5,Y=((y+.5)*sy-cy-p.dy*c.height)/p.escala+cy-.5;
   if(X<0||Y<0||X>c.width-1||Y>c.height-1)continue;
   const x0=Math.floor(X),y0=Math.floor(Y),x1=Math.min(c.width-1,x0+1),y1=Math.min(c.height-1,y0+1),fx=X-x0,fy=Y-y0,r=cam.rgba;
   const at=(i:number,k:number)=>(r[4*(y0*c.width+x0)+k]*(1-fx)+r[4*(y0*c.width+x1)+k]*fx)*(1-fy)+(r[4*(y1*c.width+x0)+k]*(1-fx)+r[4*(y1*c.width+x1)+k]*fx)*fy;
   const a=at(0,3)/255;if(a<=0)continue;const o=3*(y*W+x);
   for(let k=0;k<3;k++)out[o+k]=at(0,k)*a+out[o+k]*(1-a)}}
 const px=new Uint8Array(W*H*4);for(let i=0;i<W*H;i++){px[4*i]=Math.round(out[3*i]);px[4*i+1]=Math.round(out[3*i+1]);px[4*i+2]=Math.round(out[3*i+2]);px[4*i+3]=255}
 return px;
}

/** Mapa de profundidade em tons de cinza (RGBA) para salvar como PNG e mostrar. */
export function mapaEmCinza(m:{width:number;height:number;data:Uint8Array}){const px=new Uint8Array(m.width*m.height*4);for(let i=0;i<m.data.length;i++){px[4*i]=px[4*i+1]=px[4*i+2]=m.data[i];px[4*i+3]=255}return px}
