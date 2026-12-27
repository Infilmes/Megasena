// Naked Eye 3D v2 — núcleo de cálculo (sem three, sem React): o mesmo código monta a malha no aparelho
// (NativeDepthOverlay) e desenha os quadros de prova no computador (nakedEyeRaster.ts).
//
// Trazido do motor do ChatGPT/Floot (historico/floot/snapshot-2026-12-02/helpers/nakedEyeEngine.tsx,
// smokeDissolve.tsx e packages/visual-engine/src/NakedEyeScene.ts):
//  - malha densa 144x256 (antes 72x128 no aparelho);
//  - curva de profundidade smoothstep(.1,.96) e projeção anamórfica por vértice q=(p*1.035+shift*d)/(1-d*avanço)
//    (fórmula corrigida de 04/12, packages/visual-engine/src/NakedEyeScene.ts; o Floot usava .12/.94, 1.045 e shift*2.5);
//  - teste de profundidade (o que está perto cobre o que está longe, em vez de depender da ordem dos triângulos);
//  - fundo atrás da malha para não abrir buracos;
//  - fumaça procedural (frente de nuvem com névoa clara) e poeira com as cores da própria imagem.
// Acrescentado aqui (técnicas de "3D photo"/DIBR usadas em fotos 3D): profundidade refinada pela própria foto
// (upsampling bilateral conjunto, Kopf et al. 2007) para a borda do objeto seguir a borda da imagem, e malha
// rasgada nas descontinuidades (em vez de esticar a foto entre a frente e o fundo, que é o "borrão" na borda);
// o fundo revelado vem da foto original nítida e, onde a frente sai do lugar, da própria foto espelhada pela borda.
import {depthAt,type DepthField} from '../packages/visual-engine/src/nakedEyeMath.ts';
import {fieldAt,type MotionRig} from './nakedEyeRig.ts';

export const MESH_COLS=144,MESH_ROWS=256;
export const DUST_COLS=72,DUST_ROWS=128;
/** Diferença de profundidade (já na curva) acima da qual a malha é rasgada entre dois vértices vizinhos. */
export const TEAR=.3;
export const MIST_RGB=[.87,.9,.92] as const;

export type Guide={width:number;height:number;data:Uint8Array}; // RGBA, linhas de cima para baixo
export type Motion={advance:number;x:number;y:number};

const clamp01=(x:number)=>x<0?0:x>1?1:x;
export const smoothstep=(a:number,b:number,x:number)=>{const t=clamp01((x-a)/(b-a));return t*t*(3-2*t)};
/** Curva de profundidade do motor corrigido de 04/12 (NakedEyeScene): fundo fica plano, frente avança. */
export const shapeDepth=(d:number)=>smoothstep(.1,.96,d);

/** Cor (0..1) da guia em (u,v) com interpolação bilinear. */
export function sampleRGB(g:Guide,u:number,v:number,out:number[]|Float32Array){
 const x=clamp01(u)*(g.width-1),y=clamp01(v)*(g.height-1),x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(g.width-1,x0+1),y1=Math.min(g.height-1,y0+1),fx=x-x0,fy=y-y0,d=g.data;
 for(let c=0;c<3;c++){const a=d[4*(y0*g.width+x0)+c]*(1-fx)+d[4*(y0*g.width+x1)+c]*fx,b=d[4*(y1*g.width+x0)+c]*(1-fx)+d[4*(y1*g.width+x1)+c]*fx;out[c]=(a*(1-fy)+b*fy)/255}
 return out;
}

/** Reduz uma imagem RGBA por média de caixa (guia pequena para o refinamento e para o fundo). */
export function downsampleGuide(img:Guide,W:number,H:number):Guide{
 if(W<2||H<2)throw Error('Guia inválida.');
 const out=new Uint8Array(W*H*4),sx=img.width/W,sy=img.height/H;
 for(let y=0;y<H;y++){const y0=Math.floor(y*sy),y1=Math.max(y0+1,Math.floor((y+1)*sy));
  for(let x=0;x<W;x++){const x0=Math.floor(x*sx),x1=Math.max(x0+1,Math.floor((x+1)*sx));let r=0,g=0,b=0,n=0;
   for(let j=y0;j<y1&&j<img.height;j++)for(let i=x0;i<x1&&i<img.width;i++){const k=4*(j*img.width+i);r+=img.data[k];g+=img.data[k+1];b+=img.data[k+2];n++}
   const o=4*(y*W+x);out[o]=Math.round(r/n);out[o+1]=Math.round(g/n);out[o+2]=Math.round(b/n);out[o+3]=255}}
 return {width:W,height:H,data:out};
}

/**
 * Profundidade (0..1, sem curva) em cada vértice da malha (cols+1)x(rows+1), linha 0 em cima.
 * Com guia: upsampling bilateral conjunto — cada vértice pondera as amostras 3x3 do mapa pela distância e pela
 * semelhança de cor com a foto no próprio vértice, então a borda da profundidade cai na borda da imagem.
 * Sem guia: bilinear (o comportamento anterior).
 */
export function vertexDepths(depth:DepthField,guide:Guide|null,cols=MESH_COLS,rows=MESH_ROWS,sigmaColor=.1):Float32Array{
 const out=new Float32Array((cols+1)*(rows+1));
 if(!guide){for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++)out[r*(cols+1)+c]=depthAt(depth,c/cols,r/rows);return out}
 const dw=depth.width,dh=depth.height,cache=new Float32Array(dw*dh*3),tmp=[0,0,0];
 for(let j=0;j<dh;j++)for(let i=0;i<dw;i++){sampleRGB(guide,i/(dw-1),j/(dh-1),tmp);cache.set(tmp,3*(j*dw+i))}
 const inv=1/(2*sigmaColor*sigmaColor),c0=[0,0,0];
 for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){
  const u=c/cols,v=r/rows,gx=u*(dw-1),gy=v*(dh-1),bx=Math.round(gx),by=Math.round(gy);sampleRGB(guide,u,v,c0);
  let s=0,w=0;
  for(let j=by-1;j<=by+1;j++){if(j<0||j>=dh)continue;for(let i=bx-1;i<=bx+1;i++){if(i<0||i>=dw)continue;
   const k=j*dw+i,dx=i-gx,dy=j-gy,er=cache[3*k]-c0[0],eg=cache[3*k+1]-c0[1],eb=cache[3*k+2]-c0[2];
   const q=expNeg((dx*dx+dy*dy)*.5+(er*er+eg*eg+eb*eb)*inv)+1e-9;s+=q*depth.data[k]/255;w+=q}}
  out[r*(cols+1)+c]=s/w}
 return out;
}

const EXP_STEP=1/64,EXP_LUT=Float32Array.from({length:20*64+2},(_,i)=>Math.exp(-i*EXP_STEP));
/** exp(-t) por tabela (t>=0), com interpolação linear; 0 depois de t=20. */
export function expNeg(t:number){if(t>=20)return 0;const x=t*64,i=x|0,f=x-i;return EXP_LUT[i]+(EXP_LUT[i+1]-EXP_LUT[i])*f}

/** Aplica a curva de profundidade do motor a cada vértice. */
export function shapeAll(raw:Float32Array){const o=new Float32Array(raw.length);for(let i=0;i<raw.length;i++)o[i]=shapeDepth(raw[i]);return o}

/**
 * Índices dos triângulos na mesma ordem do PlaneGeometry do three (a,b,d)(b,c,d), sem os quadrados que cruzam
 * uma descontinuidade de profundidade (rasgo). `torn[q]=1` marca o quadrado rasgado.
 */
export function meshIndices(shaped:Float32Array,cols=MESH_COLS,rows=MESH_ROWS,tear=TEAR){
 const torn=new Uint8Array(cols*rows),idx:number[]=[],W=cols+1;
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
  const a=c+W*r,b=c+W*(r+1),cc=c+1+W*(r+1),d=c+1+W*r,v=[shaped[a],shaped[b],shaped[cc],shaped[d]];
  if(tear>0&&Math.max(...v)-Math.min(...v)>tear){torn[r*cols+c]=1;continue}
  idx.push(a,b,d,b,cc,d)}
 return {indices:Uint32Array.from(idx),torn};
}

/** Posição de recorte (x,y em -1..1, z maior = mais perto): q=(p*1.035+shift*d)/(1-d*avanço), do NakedEyeScene de 04/12 (mesma ideia do Floot, que usava 1.045 e shift*2.5). */
export function vertexClip(u:number,v:number,d:number,m:Motion,out:Float32Array|number[],cover:readonly [number,number]=[1,1],rig?:{face:readonly [number,number,number];body:readonly [number,number];clock:number;movement:number}){
 let px=(2*u-1),py=(1-2*v);
 if(rig){const blink=Math.pow(Math.max(0,Math.sin(rig.clock*1.47)),50),ex=.5+.5*Math.sin(rig.clock*2.15),br=Math.sin(rig.clock*2)+.18*Math.sin(rig.clock*9);
  px+=(rig.face[1]*ex+rig.body[0]*br)*2*rig.movement;py+=(rig.face[0]*blink*.82-rig.face[2]*ex-rig.body[1]*br)*2*rig.movement}
 const z=Math.min(.65,Math.max(0,d*m.advance)),k=1/(1-z);
 out[0]=(px*cover[0]*1.035+m.x*d)*k;out[1]=(py*cover[1]*1.035+m.y*d)*k;out[2]=d*.5;
 return out;
}

/** Campos do rig (rosto e corpo) por vértice; vazio quando não houver rig. */
export function rigAttributes(rig:MotionRig|undefined,cols=MESH_COLS,rows=MESH_ROWS){
 const n=(cols+1)*(rows+1),face=new Float32Array(n*3),body=new Float32Array(n*2);
 if(rig&&rig.regions.length)for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){const i=r*(cols+1)+c,a=fieldAt(rig,c/cols,r/rows);face[3*i]=a.blink;face[3*i+1]=a.ex;face[3*i+2]=a.ey;body[2*i]=a.bx;body[2*i+1]=a.by}
 return {face,body,active:!!rig?.regions.length};
}

// ---------- fumaça (porta em JS do smokeReveal do Floot, no espaço da imagem: v=0 em cima) ----------
const fract=(x:number)=>x-Math.floor(x);
const hashExact=(x:number,y:number)=>fract(Math.sin(x*127.1+y*311.7)*43758.5453);
// mesma função do shader nos pontos inteiros da grade, guardada em tabela (o ruído só a consulta em inteiros)
const HASH=Float32Array.from({length:256*256},(_,k)=>hashExact((k&255)-64,(k>>8)-64));
const hash21=(x:number,y:number)=>{const i=x+64,j=y+64;return i>=0&&i<256&&j>=0&&j<256?HASH[(j<<8)|i]:hashExact(x,y)};
function valueNoise(x:number,y:number){const ix=Math.floor(x),iy=Math.floor(y);let fx=x-ix,fy=y-iy;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);
 const a=hash21(ix,iy),b=hash21(ix+1,iy),c=hash21(ix,iy+1),d=hash21(ix+1,iy+1);return (a+(b-a)*fx)+((c+(d-c)*fx)-(a+(b-a)*fx))*fy}
const turbulence=(x:number,y:number)=>.58*valueNoise(x,y)+.27*valueNoise(x*2.07+9.1,y*2.07+9.1)+.15*valueNoise(x*4.17-5.3,y*4.17-5.3);

/** Quanto do pixel fica (keep) e quanto vira névoa (mist) no progresso `dissolve` (0..1). */
export function smokeAt(u:number,v:number,dissolve:number,reduced:boolean){
 if(dissolve<=0)return {keep:1,mist:0};
 if(dissolve>=1)return {keep:0,mist:0};
 if(reduced)return {keep:1-smoothstep(0,1,dissolve),mist:0};
 const px=u*5.5,py=v*8,n=turbulence(px+Math.sin(v*9+dissolve*4)*.8,py-dissolve*2.1),curls=turbulence(px*1.8+n*2,py*1.8-dissolve*3);
 const edge=v+(n-.5)*.34+(curls-.5)*.13,front=-.33+1.66*dissolve;
 return {keep:smoothstep(front-.07,front+.17,edge),mist:(1-smoothstep(.01,.24,Math.abs(edge-front)))*smoothstep(.3,.7,curls)};
}
/** Cauda da névoa: some antes do fim (no fim nada fica visível). */
export const smokeTail=(dissolve:number)=>1-smoothstep(.65,1,dissolve);
/** Opacidade final de um pixel da ilustração (igual ao shader). */
export const smokeAlpha=(s:{keep:number;mist:number},dissolve:number)=>dissolve>=1?0:Math.max(s.keep,s.mist*.38*smokeTail(dissolve));

/** Máscara RGBA para a GPU: R = fica, G = névoa. Linha 0 em cima (flipY=false na textura). */
export function smokeMask(w:number,h:number,dissolve:number,reduced:boolean,out=new Uint8Array(w*h*4)){
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const s=smokeAt(x/(w-1),y/(h-1),dissolve,reduced),o=4*(y*w+x);out[o]=Math.round(255*s.keep);out[o+1]=Math.round(255*s.mist);out[o+2]=0;out[o+3]=255}
 return out;
}

// ---------- fundo (o que aparece quando a frente sai do lugar) ----------
/** Mínimo móvel de raio R em O(n) (van Herk/Gil-Werman) ao longo de `len` amostras de passo `step`, para `lines` linhas de passo `lineStep`. */
export function minFilter1D(src:Float32Array,dst:Float32Array,len:number,lines:number,step:number,lineStep:number,R:number){
 const K=2*R+1,g=new Float32Array(len+K),hh=new Float32Array(len+K);
 for(let l=0;l<lines;l++){const o=l*lineStep,at=(i:number)=>i<R||i>=len+R?1:src[o+(i-R)*step],N=len+2*R;
  for(let i=0;i<N;i++)g[i]=i%K===0?at(i):Math.min(g[i-1],at(i));
  for(let i=N-1;i>=0;i--)hh[i]=(i%K===K-1||i===N-1)?at(i):Math.min(hh[i+1],at(i));
  for(let i=0;i<len;i++)dst[o+i*step]=Math.min(hh[i],g[i+2*R])}
}
export const FILL_REACH=.05;
/**
 * Fundo revelado, na resolução da profundidade por pixel: A = 255 nos pixels "de dentro do objeto da frente"
 * que só aparecem quando ele se mexe; R,G = deslocamento (u,v) até um ponto do fundo de verdade, espelhado
 * pela borda do objeto (o ponto conhecido mais próximo p e o pixel x dão p+(p-x)). O aparelho lê a FOTO
 * NÍTIDA nesse ponto (só pontos que ficam atrás de uma borda servem de origem), em vez de um borrão (push-pull) — a textura do fundo continua com os detalhes.
 * Deslocamento codificado: 128 + 127*d/(2*reach).
 */
export function backgroundFill(pix:Float32Array,w:number,h:number,reach=FILL_REACH,tear=TEAR):Guide{
 const n=w*h,R=Math.max(1,Math.round(reach*w)),lo=new Float32Array(n),lo2=new Float32Array(n);
 minFilter1D(pix,lo,w,h,1,w,R);minFilter1D(lo,lo2,h,w,w,1,R);
 const hidden=new Uint8Array(n);for(let i=0;i<n;i++)hidden[i]=pix[i]-lo2[i]>tear?1:0;
 // sementes = fundo de verdade: pixels que têm algo bem mais perto na vizinhança (lado de trás de uma borda)
 const inv=new Float32Array(n),hi=new Float32Array(n),hi2=new Float32Array(n);for(let i=0;i<n;i++)inv[i]=1-pix[i];
 minFilter1D(inv,hi,w,h,1,w,R);minFilter1D(hi,hi2,h,w,w,1,R);
 // ponto de fundo mais próximo (propagação em duas passadas, vizinhança 8)
 const BIG=1e9,nx=new Int32Array(n).fill(-1),ny=new Int32Array(n).fill(-1),dist=new Float64Array(n).fill(BIG);
 for(let i=0;i<n;i++)if(!hidden[i]&&pix[i]<(1-hi2[i])-tear){nx[i]=i%w;ny[i]=Math.floor(i/w);dist[i]=0}
 const relax=(x:number,y:number,X:number,Y:number)=>{if(X<0||Y<0||X>=w||Y>=h)return;const j=Y*w+X;if(nx[j]<0)return;const i=y*w+x,d=(nx[j]-x)**2+(ny[j]-y)**2;if(d<dist[i]){dist[i]=d;nx[i]=nx[j];ny[i]=ny[j]}};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){relax(x,y,x-1,y);relax(x,y,x,y-1);relax(x,y,x-1,y-1);relax(x,y,x+1,y-1)}
 for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){relax(x,y,x+1,y);relax(x,y,x,y+1);relax(x,y,x+1,y+1);relax(x,y,x-1,y+1)}
 const out=new Uint8Array(n*4),k=127/(2*reach);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,o=4*i;out[o]=out[o+1]=128;out[o+3]=0;if(!hidden[i]||nx[i]<0)continue;
  // espelho pela borda: p + (p - x), limitado à imagem
  const mx=Math.max(0,Math.min(w-1,2*nx[i]-x)),my=Math.max(0,Math.min(h-1,2*ny[i]-y)),du=(mx-x)/(w-1),dv=(my-y)/(h-1);
  out[o]=Math.max(0,Math.min(255,Math.round(128+du*k)));out[o+1]=Math.max(0,Math.min(255,Math.round(128+dv*k)));out[o+3]=255}
 return {width:w,height:h,data:out};
}
/** Desfaz a codificação do deslocamento do fundo. */
export const fillOffset=(byte:number,reach=FILL_REACH)=>(byte-128)*2*reach/127;

// ---------- poeira com as cores da própria imagem ----------
export type Dust={count:number;u:Float32Array;v:Float32Array;d:Float32Array;rgb:Uint8Array;delay:Float32Array};
/** Uma partícula por célula da grade, com a cor da foto e a profundidade do lugar; parte quando a fumaça passa. */
export function buildDust(guide:Guide,shapedAt:(u:number,v:number)=>number,cols=DUST_COLS,rows=DUST_ROWS):Dust{
 const count=cols*rows,u=new Float32Array(count),v=new Float32Array(count),d=new Float32Array(count),rgb=new Uint8Array(count*3),delay=new Float32Array(count),c=[0,0,0];
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const k=j*cols+i,x=(i+.5)/cols,y=(j+.5)/rows;
  // pequeno deslocamento determinístico para não formar grade
  const jx=x+(hash21(i,j)-.5)/cols,jy=y+(hash21(j+7,i+3)-.5)/rows;u[k]=clamp01(jx);v[k]=clamp01(jy);d[k]=shapedAt(u[k],v[k]);
  sampleRGB(guide,u[k],v[k],c);rgb[3*k]=Math.round(c[0]*255);rgb[3*k+1]=Math.round(c[1]*255);rgb[3*k+2]=Math.round(c[2]*255);
  // momento em que a frente de fumaça passa por esta partícula (mesma nuvem de smokeAt no meio do caminho)
  const px=u[k]*5.5,py=v[k]*8,n=turbulence(px+Math.sin(v[k]*9+2)*.8,py-1.05),curls=turbulence(px*1.8+n*2,py*1.8-1.5),edge=v[k]+(n-.5)*.34+(curls-.5)*.13;
  delay[k]=Math.max(.02,Math.min(.9,(edge+.33)/1.66))}
 return {count,u,v,d,rgb,delay};
}

/** Estado de uma partícula: posição de recorte, alfa e tamanho relativo. Sem partícula no fim nem com movimento reduzido. */
export function dustAt(p:Dust,k:number,dissolve:number,m:Motion,reduced:boolean,out:{x:number;y:number;alpha:number;size:number}){
 out.alpha=0;out.size=0;
 if(reduced||dissolve<=0||dissolve>=1)return out;
 const delay=p.delay[k],t=clamp01((dissolve-delay)/.3);
 const band=smoothstep(delay-.03,delay+.02,dissolve)*(1-smoothstep(delay+.04,delay+.3,dissolve));
 if(band<=0)return out;
 const d=p.d[k],z=Math.min(.65,Math.max(0,d*m.advance)),q=1/(1-z),x=(2*p.u[k]-1)*1.035,y=(1-2*p.v[k])*1.035;
 out.x=(x+m.x*d)*q+Math.sin(p.u[k]*23+t*5)*.05*t;out.y=(y+m.y*d)*q+t*.32+t*t*.12;
 out.alpha=band*(1-dissolve)*.95;out.size=(1.4+2.6*d)*(1-.5*t);
 return out;
}

/** Alfa do grão de poeira (redondo e macio) a r = distância ao centro em 0..~0.7 (mesma curva do Floot). */
export const grainAlpha=(r:number)=>1-smoothstep(.1,.5,r);
/** Textura RGBA do grão (branca; a cor vem de cada partícula). */
export function grainTexture(n=16){const o=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const r=Math.hypot((x+.5)/n-.5,(y+.5)/n-.5),k=4*(y*n+x);o[k]=o[k+1]=o[k+2]=255;o[k+3]=Math.round(255*grainAlpha(r))}return o}

/** Lê a curva de profundidade da malha em (u,v) (bilinear nos vértices). */
export function gridSampler(shaped:Float32Array,cols=MESH_COLS,rows=MESH_ROWS){
 return (u:number,v:number)=>{const x=clamp01(u)*cols,y=clamp01(v)*rows,x0=Math.min(cols-1,Math.floor(x)),y0=Math.min(rows-1,Math.floor(y)),fx=x-x0,fy=y-y0,W=cols+1;
  return (shaped[y0*W+x0]*(1-fx)+shaped[y0*W+x0+1]*fx)*(1-fy)+(shaped[(y0+1)*W+x0]*(1-fx)+shaped[(y0+1)*W+x0+1]*fx)*fy};
}

/**
 * Normalização robusta do mapa (percentis 2% e 98%): o Depth Anything às vezes deixa um pontinho muito claro na
 * borda de baixo; com mínimo/máximo puros ele vira o "mais perto" e achata o resto da cena (a pessoa ficava em ~0,1
 * e não saía da tela). Mapas já guardados no PDF continuam valendo: a correção é feita aqui, na leitura.
 */
export function robustRange(d:DepthField,lowPct=.02,highPct=.98){
 const h=new Uint32Array(256);for(const v of d.data)h[v]++;const n=d.data.length,pick=(q:number)=>{let s=0;for(let i=0;i<256;i++){s+=h[i];if(s>=q*n)return i}return 255};
 const lo=pick(lowPct),hi=pick(highPct);return hi-lo<8?{lo:0,hi:255}:{lo,hi};
}
/** Profundidade 0..1 depois da normalização robusta (para referências e testes). */
export const robustValue=(raw:number,r:{lo:number;hi:number})=>Math.max(0,Math.min(1,(raw*255-r.lo)/(r.hi-r.lo)));
export function robustDepth(d:DepthField,lowPct=.02,highPct=.98):DepthField{
 const {lo,hi}=robustRange(d,lowPct,highPct),n=d.data.length;if(lo===0&&hi===255)return d;
 const out=new Uint8Array(n);for(let i=0;i<n;i++)out[i]=Math.max(0,Math.min(255,Math.round((d.data[i]-lo)*255/(hi-lo))));
 return {...d,data:out};
}

export const GUIDE_W=288,GUIDE_H=512,MASK_W=64,MASK_H=114;
/** Quadrados rasgados viram duas cópias: a da frente (side=1) e a do fundo (side=-1), cada uma inteira na sua
 * profundidade, e o pixel decide de que lado está pela profundidade por pixel (cut = meio do salto). */
export type TornCopies={count:number;u:Float32Array;v:Float32Array;d:Float32Array;side:Float32Array;cut:Float32Array;indices:Uint32Array};
export function tornCopies(shaped:Float32Array,torn:Uint8Array,cols=MESH_COLS,rows=MESH_ROWS):TornCopies{
 const quads:number[]=[];for(let q=0;q<torn.length;q++)if(torn[q])quads.push(q);
 const n=quads.length*8,u=new Float32Array(n),v=new Float32Array(n),d=new Float32Array(n),side=new Float32Array(n),cut=new Float32Array(n),idx=new Uint32Array(quads.length*12),W=cols+1;
 quads.forEach((q,k)=>{const r=Math.floor(q/cols),c=q%cols,vs=[[c,r],[c,r+1],[c+1,r+1],[c+1,r]],ds=vs.map(([x,y])=>shaped[y*W+x]),hi=Math.max(...ds),lo=Math.min(...ds),mid=(hi+lo)/2;
  for(let s=0;s<2;s++){const base=k*8+s*4;vs.forEach(([x,y],j)=>{u[base+j]=x/cols;v[base+j]=y/rows;d[base+j]=s===0?hi:lo;side[base+j]=s===0?1:-1;cut[base+j]=mid});
   idx.set([base,base+1,base+3,base+1,base+2,base+3],k*12+s*6)}});
 return {count:n,u,v,d,side,cut,indices:idx};
}
/** Quanto um pixel de uma cópia rasgada fica, pela profundidade por pixel `dp` (borda macia de ±0,02). */
export const tornKeep=(side:number,cut:number,dp:number)=>side===0?1:side>0?smoothstep(cut-.06,cut+.06,dp):1-smoothstep(cut-.06,cut+.06,dp);

export type PreparedV2={cols:number;rows:number;shaped:Float32Array;indices:Uint32Array;torn:Uint8Array;copies:TornCopies;pixel:{width:number;height:number;data:Float32Array};fill:Guide|null;dust:Dust|null;guided:boolean};
/** Máximo móvel (para o fechamento morfológico). */
function maxFilter2D(f:Float32Array,w:number,h:number,R:number){const n=w*h,a=new Float32Array(n),b=new Float32Array(n),o=new Float32Array(n);for(let i=0;i<n;i++)a[i]=1-f[i];minFilter1D(a,b,w,h,1,w,R);minFilter1D(b,a,h,w,w,1,R);for(let i=0;i<n;i++)o[i]=1-a[i];return o}
function minFilter2D(f:Float32Array,w:number,h:number,R:number){const n=w*h,a=new Float32Array(n),o=new Float32Array(n);minFilter1D(f,a,w,h,1,w,R);minFilter1D(a,o,h,w,w,1,R);return o}
/**
 * Limpa buracos e pontinhos do mapa neural (fechamento e abertura morfológicos de raio R): um buraco pequeno no
 * mapa viraria um rasgo e um pedaço da foto fora do lugar. Bordas grandes (silhuetas) continuam no lugar.
 */
export function cleanDepth(f:Float32Array,w:number,h:number,R:number){if(R<1)return f;const closed=minFilter2D(maxFilter2D(f,w,h,R),w,h,R);return maxFilter2D(minFilter2D(closed,w,h,R),w,h,R)}
/** Metade da resolução (média 2x2) de um campo de profundidade: o fundo revelado não precisa de mais. */
export function halfField(f:Float32Array,w:number,h:number):[Float32Array,number,number]{const W=Math.max(2,w>>1),H=Math.max(2,h>>1),o=new Float32Array(W*H);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const X=Math.min(w-2,2*x),Y=Math.min(h-2,2*y);o[y*W+x]=(f[Y*w+X]+f[Y*w+X+1]+f[(Y+1)*w+X]+f[(Y+1)*w+X+1])/4}
 return [o,W,H];
}
/** Profundidade por pixel (curva aplicada) em RGBA para a GPU (R). */
export function pixelDepthRGBA(p:PreparedV2['pixel']){const o=new Uint8Array(p.width*p.height*4);for(let i=0;i<p.data.length;i++){o[4*i]=o[4*i+1]=o[4*i+2]=Math.round(255*p.data[i]);o[4*i+3]=255}return o}
/**
 * Tudo o que é calculado uma vez por ilustração: profundidade por pixel refinada pela foto, malha 144x256
 * rasgada nas bordas (com as duas cópias), fundo revelado e poeira. `photo` nulo = sem pixels (malha simples).
 */
export function prepareV2(photo:Guide|null,original:DepthField,{cols=MESH_COLS,rows=MESH_ROWS,guided=true,tear=TEAR}:{cols?:number;rows?:number;guided?:boolean;tear?:number}={}):PreparedV2{
 const depth=robustDepth(original),guide=photo?downsampleGuide(photo,Math.min(GUIDE_W,photo.width),Math.min(GUIDE_H,photo.height)):null;
 const pw=guide?guide.width:GUIDE_W,ph=guide?guide.height:GUIDE_H,pix=cleanDepth(shapeAll(vertexDepths(depth,guided?guide:null,pw-1,ph-1)),pw,ph,Math.round(1.5*pw/depth.width)),at=gridSampler(pix,pw-1,ph-1);
 const shaped=new Float32Array((cols+1)*(rows+1));for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++)shaped[r*(cols+1)+c]=at(c/cols,r/rows);
 const t=photo?tear:0,{indices,torn}=meshIndices(shaped,cols,rows,t);
 return {cols,rows,shaped,indices,torn,copies:tornCopies(shaped,torn,cols,rows),pixel:{width:pw,height:ph,data:pix},fill:photo&&t>0?backgroundFill(...halfField(pix,pw,ph),FILL_REACH,t):null,dust:guide?buildDust(guide,at):null,guided:!!guide&&guided};
}
