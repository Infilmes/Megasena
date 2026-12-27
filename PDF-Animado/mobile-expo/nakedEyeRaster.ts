// Rasterizador de software SÓ para provas e testes (não entra no app): desenha no computador, pixel a pixel,
// o mesmo que a GPU desenha no aparelho, usando as mesmas funções de nakedEyeV2.ts (malha, projeção, fumaça,
// fundo e poeira). Também reproduz o NativeDepthOverlay anterior (malha 72x128 sem teste de profundidade,
// máscara 72x128) para comparar a nitidez lado a lado, e desenha a referência ideal de cenas em camadas.
import {depthAt,projectedScale,type DepthField} from '../packages/visual-engine/src/nakedEyeMath.ts';
import {vertexClip,smokeMask,smokeTail,dustAt,grainAlpha,fillOffset,tornKeep,pixelDepthRGBA,MIST_RGB,MASK_W,MASK_H,type Guide,type Motion,type PreparedV2} from './nakedEyeV2.ts';

export type Frame={width:number;height:number;rgb:Float32Array}; // 0..255

function bilinear(g:Guide,u:number,v:number,c:number){
 const x=Math.max(0,Math.min(g.width-1,u*g.width-.5)),y=Math.max(0,Math.min(g.height-1,v*g.height-.5)),x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(g.width-1,x0+1),y1=Math.min(g.height-1,y0+1),fx=x-x0,fy=y-y0,d=g.data,w=g.width;
 return (d[4*(y0*w+x0)+c]*(1-fx)+d[4*(y0*w+x1)+c]*fx)*(1-fy)+(d[4*(y1*w+x0)+c]*(1-fx)+d[4*(y1*w+x1)+c]*fx)*fy;
}
export function frameFrom(page:Guide|null,W:number,H:number):Frame{
 const rgb=new Float32Array(W*H*3);
 if(page)for(let y=0;y<H;y++)for(let x=0;x<W;x++)for(let c=0;c<3;c++)rgb[3*(y*W+x)+c]=bilinear(page,(x+.5)/W,(y+.5)/H,c);
 return {width:W,height:H,rgb};
}
const over=(f:Frame,i:number,r:number,g:number,b:number,a:number)=>{if(a<=0)return;const o=3*i;f.rgb[o]+= (r-f.rgb[o])*a;f.rgb[o+1]+=(g-f.rgb[o+1])*a;f.rgb[o+2]+=(b-f.rgb[o+2])*a};

type Vert={x:number;y:number;z:number;u:number;v:number};
/** Triângulo em pixels com interpolação afim (w=1, igual à GPU com a divisão já feita no vértice). */
function triangle(W:number,H:number,a:Vert,b:Vert,c:Vert,frag:(i:number,u:number,v:number,z:number)=>void){
 const P=(p:Vert)=>({X:(p.x+1)*W/2,Y:(1-p.y)*H/2});const A=P(a),B=P(b),C=P(c);
 const area=(B.X-A.X)*(C.Y-A.Y)-(C.X-A.X)*(B.Y-A.Y);if(Math.abs(area)<1e-12)return;
 const x0=Math.max(0,Math.floor(Math.min(A.X,B.X,C.X))),x1=Math.min(W-1,Math.ceil(Math.max(A.X,B.X,C.X))),y0=Math.max(0,Math.floor(Math.min(A.Y,B.Y,C.Y))),y1=Math.min(H-1,Math.ceil(Math.max(A.Y,B.Y,C.Y)));
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const px=x+.5,py=y+.5;
  const w0=((B.X-px)*(C.Y-py)-(C.X-px)*(B.Y-py))/area,w1=((C.X-px)*(A.Y-py)-(A.X-px)*(C.Y-py))/area,w2=1-w0-w1;
  if(w0<-1e-9||w1<-1e-9||w2<-1e-9)continue;
  frag(y*W+x,w0*a.u+w1*b.u+w2*c.u,w0*a.v+w1*b.v+w2*c.v,w0*a.z+w1*b.z+w2*c.z)}
}

export type FrameState={motion:Motion;dissolve:number;reduced?:boolean;logicalWidth?:number};
/** Quadro do motor v2: fundo, malha com teste de profundidade, fumaça e poeira — mesma ordem do aparelho. */
export function renderV2(photo:Guide,prep:PreparedV2,page:Guide|null,W:number,H:number,s:FrameState):Frame{
 const f=frameFrom(page,W,H),zbuf=new Float32Array(W*H).fill(-1e9),reduced=!!s.reduced,m=reduced?{advance:0,x:0,y:0}:s.motion;
 const mask:Guide={width:MASK_W,height:MASK_H,data:smokeMask(MASK_W,MASK_H,s.dissolve,reduced)},tail=smokeTail(s.dissolve);
 const depthTex:Guide={width:prep.pixel.width,height:prep.pixel.height,data:pixelDepthRGBA(prep.pixel)};
 const shade=(i:number,u:number,v:number,fill:boolean,cover=1)=>{
  let su=u,sv=v;
  if(fill&&prep.fill){const a=bilinear(prep.fill,u,v,3)/255;if(a>0){su=u+fillOffset(bilinear(prep.fill,u,v,0))*a;sv=v+fillOffset(bilinear(prep.fill,u,v,1))*a}}
  let r=bilinear(photo,su,sv,0),g=bilinear(photo,su,sv,1),b=bilinear(photo,su,sv,2);
  const keep=bilinear(mask,u,v,0)/255,mist=bilinear(mask,u,v,1)/255,k=mist*.68;
  r+=(MIST_RGB[0]*255-r)*k;g+=(MIST_RGB[1]*255-g)*k;b+=(MIST_RGB[2]*255-b)*k;
  over(f,i,r,g,b,cover*(s.dissolve>=1?0:Math.max(keep,mist*.38*tail)));
 };
 // fundo fixo (profundidade 0), atrás de tudo
 const corners:Vert[]=[[0,0],[1,0],[0,1],[1,1]].map(([u,v])=>({x:(2*u-1)*1.035,y:(1-2*v)*1.035,z:-.2,u,v}));
 for(const [a,b,c] of [[0,2,1],[2,3,1]])triangle(W,H,corners[a],corners[b],corners[c],(i,u,v,z)=>{zbuf[i]=z;shade(i,u,v,true)});
 // malha (quadrados inteiros) e as duas cópias de cada quadrado rasgado
 const {cols,rows,shaped,indices,copies}=prep,verts:Vert[]=[],tmp=[0,0,0];
 for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){const u=c/cols,v=r/rows;vertexClip(u,v,shaped[r*(cols+1)+c],m,tmp);verts.push({x:tmp[0],y:tmp[1],z:tmp[2],u,v})}
 for(let t=0;t<indices.length;t+=3)triangle(W,H,verts[indices[t]],verts[indices[t+1]],verts[indices[t+2]],(i,u,v,z)=>{if(z<zbuf[i])return;zbuf[i]=z;shade(i,u,v,false)});
 const cv:Vert[]=[];for(let k=0;k<copies.count;k++){vertexClip(copies.u[k],copies.v[k],copies.d[k],m,tmp);cv.push({x:tmp[0],y:tmp[1],z:tmp[2],u:copies.u[k],v:copies.v[k]})}
 for(let t=0;t<copies.indices.length;t+=3){const k=copies.indices[t],side=copies.side[k],cut=copies.cut[k];
  triangle(W,H,cv[k],cv[copies.indices[t+1]],cv[copies.indices[t+2]],(i,u,v,z)=>{const keep=tornKeep(side,cut,bilinear(depthTex,u,v,0)/255);if(keep<=0||z<zbuf[i])return;if(keep>.5)zbuf[i]=z;shade(i,u,v,false,keep)})}
 // poeira com as cores da foto
 if(prep.dust){const p=prep.dust,o={x:0,y:0,alpha:0,size:0},L=s.logicalWidth??390;
  for(let k=0;k<p.count;k++){dustAt(p,k,s.dissolve,m,reduced,o);if(o.alpha<=0)continue;
   const half=o.size/L,hw=half*W/2,cx=(o.x+1)*W/2,cy=(1-o.y)*H/2,r0=p.rgb[3*k],g0=p.rgb[3*k+1],b0=p.rgb[3*k+2];
   for(let y=Math.max(0,Math.floor(cy-hw));y<=Math.min(H-1,Math.ceil(cy+hw));y++)for(let x=Math.max(0,Math.floor(cx-hw));x<=Math.min(W-1,Math.ceil(cx+hw));x++){
    const rr=Math.hypot((x+.5-cx)/(2*hw),(y+.5-cy)/(2*hw));if(rr>.71)continue;over(f,y*W+x,r0,g0,b0,o.alpha*grainAlpha(rr))}}}
 return f;
}

/** Reprodução fiel do NativeDepthOverlay anterior (para comparação): 72x128, sem teste de profundidade. */
export function renderLegacy(photo:Guide,depth:DepthField,page:Guide|null,W:number,H:number,s:FrameState):Frame{
 const f=frameFrom(page,W,H),reduced=!!s.reduced,m=reduced?{advance:0,x:0,y:0}:s.motion,p=s.dissolve,GX=72,GY=128;
 const mask=new Uint8Array(GX*GY*4);
 for(let y=0;y<GY;y++)for(let x=0;x<GX;x++){const v=y/127,cloud=.18*Math.sin(x*.21+v*9+p*4)+.1*Math.sin(x*.53-v*18-p*3),edge=v+cloud,keep=reduced?1-p:Math.max(0,Math.min(1,(edge-(-.35+1.7*p)+.06)/.22)),val=p===0?255:Math.round(255*keep),i=(y*GX+x)*4;mask[i]=mask[i+1]=mask[i+2]=mask[i+3]=val}
 const mg:Guide={width:GX,height:GY,data:mask},verts:Vert[]=[];
 for(let iy=0;iy<=GY;iy++)for(let ix=0;ix<=GX;ix++){const u=ix/GX,v=iy/GY,d=depthAt(depth,u,v),k=projectedScale(d,m.advance),bx=2*u-1,by=1-2*v;verts.push({x:(bx*1.035+m.x*d)*k,y:(by*1.035+m.y*d)*k,z:d*.4,u,v})}
 for(let iy=0;iy<GY;iy++)for(let ix=0;ix<GX;ix++){const a=ix+(GX+1)*iy,b=ix+(GX+1)*(iy+1),c=ix+1+(GX+1)*(iy+1),d=ix+1+(GX+1)*iy;
  for(const [A,B,C] of [[a,b,d],[b,c,d]])triangle(W,H,verts[A],verts[B],verts[C],(i,u,v)=>over(f,i,bilinear(photo,u,v,0),bilinear(photo,u,v,1),bilinear(photo,u,v,2),bilinear(mg,u,v,1)/255))}
 return f;
}

/** Referência ideal de uma cena feita de camadas planas (profundidade constante por camada), sem dissolução.
 * `map` aplica ao v2 a mesma normalização robusta que o motor faz no mapa (robustValue). */
export function renderIdeal(layers:{img:Guide;depth:number}[],W:number,H:number,m:Motion,model:'v2'|'legacy',map:(d:number)=>number=d=>d):{frame:Frame;id:Int16Array}{
 const f=frameFrom(null,W,H),id=new Int16Array(W*H).fill(-1);
 layers.forEach((L,k)=>{const d=model==='v2'?((t:number)=>{const x=Math.max(0,Math.min(1,(t-.1)/.86));return x*x*(3-2*x)})(map(L.depth)):L.depth;
  const q=model==='v2'?1/(1-Math.min(.65,Math.max(0,d*m.advance))):projectedScale(d,m.advance),sx=m.x*d,sy=m.y*d,sc=1.035;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const cx=(x+.5)/W*2-1,cy=1-(y+.5)/H*2,u=((cx/q-sx)/sc+1)/2,v=(1-(cy/q-sy)/sc)/2;if(u<0||u>1||v<0||v>1)continue;
   const a=bilinear(L.img,u,v,3)/255;if(a<=0)continue;over(f,y*W+x,bilinear(L.img,u,v,0),bilinear(L.img,u,v,1),bilinear(L.img,u,v,2),a);if(a>.5)id[y*W+x]=k}});
 return {frame:f,id};
}

/** Erro médio absoluto (0..255) entre dois quadros, opcionalmente só nos pixels marcados. */
export function mae(a:Frame,b:Frame,only?:Uint8Array){let s=0,n=0;for(let i=0;i<a.width*a.height;i++){if(only&&!only[i])continue;for(let c=0;c<3;c++)s+=Math.abs(a.rgb[3*i+c]-b.rgb[3*i+c]);n+=3}return n?s/n:0}
/** Nitidez Tenengrad (média do quadrado do gradiente Sobel da luminância) nos pixels marcados. */
export function tenengrad(f:Frame,only?:Uint8Array){const W=f.width,H=f.height,L=new Float32Array(W*H);for(let i=0;i<W*H;i++)L[i]=.299*f.rgb[3*i]+.587*f.rgb[3*i+1]+.114*f.rgb[3*i+2];
 let s=0,n=0;for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(only&&!only[i])continue;const gx=L[i-W+1]+2*L[i+1]+L[i+W+1]-L[i-W-1]-2*L[i-1]-L[i+W-1],gy=L[i+W-1]+2*L[i+W]+L[i+W+1]-L[i-W-1]-2*L[i-W]-L[i-W+1];s+=gx*gx+gy*gy;n++}return n?s/n:0}
/** Faixa de borda (raio r) entre camadas diferentes e miolo de cada camada longe da borda. */
export function regions(id:Int16Array,W:number,H:number,r=4){const edge=new Uint8Array(W*H),core=new Uint8Array(W*H);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;let diff=false;for(let j=-r;j<=r&&!diff;j++)for(let k=-r;k<=r;k++){const X=x+k,Y=y+j;if(X<0||Y<0||X>=W||Y>=H)continue;if(id[Y*W+X]!==id[i]){diff=true;break}}edge[i]=diff?1:0;core[i]=diff?0:1}
 return {edge,core};
}
export function toRGBA(f:Frame){const o=new Uint8Array(f.width*f.height*4);for(let i=0;i<f.width*f.height;i++){o[4*i]=Math.round(Math.max(0,Math.min(255,f.rgb[3*i])));o[4*i+1]=Math.round(Math.max(0,Math.min(255,f.rgb[3*i+1])));o[4*i+2]=Math.round(Math.max(0,Math.min(255,f.rgb[3*i+2])));o[4*i+3]=255}return o}
