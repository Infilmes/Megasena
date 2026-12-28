// Digitalizar e restaurar: recorte, perspectiva, restauração do papel e contraste, em JavaScript puro, no aparelho.
import type {Imagem} from './profundidadeImagem.ts';
export type P2={x:number;y:number}; // 0..1 na imagem
export type Cantos=[P2,P2,P2,P2]; // superior esquerdo, superior direito, inferior direito, inferior esquerdo
export const CANTOS_INICIAIS:Cantos=[{x:.06,y:.06},{x:.94,y:.06},{x:.94,y:.94},{x:.06,y:.94}];
const lim=(v:number)=>Math.min(1,Math.max(0,v));
/** Move um canto. No recorte os vizinhos acompanham (retângulo); na perspectiva só ele se move. */
export function moverCanto(c:Cantos,i:number,p:P2,retangulo:boolean):Cantos{
 const q={x:lim(p.x),y:lim(p.y)},n=c.map(v=>({...v})) as Cantos;
 if(retangulo){const o=n[(i+2)%4],esq=i===0||i===3,cima=i<2;q.x=esq?Math.min(q.x,o.x-.05):Math.max(q.x,o.x+.05);q.y=cima?Math.min(q.y,o.y-.05):Math.max(q.y,o.y+.05);
  n[i]=q;const h=esq?(i===0?3:0):(i===1?2:1),v=cima?(i===0?1:0):(i===2?3:2);n[h].x=q.x;n[v].y=q.y;return n}
 n[i]=q;return convexo(n)?n:c}
export function convexo(c:Cantos){let s=0;for(let i=0;i<4;i++){const a=c[i],b=c[(i+1)%4],d=c[(i+2)%4],z=(b.x-a.x)*(d.y-b.y)-(b.y-a.y)*(d.x-b.x);if(Math.abs(z)<1e-4)return false;if(s&&Math.sign(z)!==s)return false;s=Math.sign(z)}return true}
export function recortar(img:Imagem,c:Cantos):Imagem{
 const x0=Math.round(Math.min(c[0].x,c[2].x)*img.width),y0=Math.round(Math.min(c[0].y,c[2].y)*img.height),x1=Math.round(Math.max(c[0].x,c[2].x)*img.width),y1=Math.round(Math.max(c[0].y,c[2].y)*img.height);
 const w=x1-x0,h=y1-y0;if(w<8||h<8)throw Error('O recorte ficou pequeno demais.');const out=new Uint8Array(w*h*4);
 for(let y=0;y<h;y++){const s=((y+y0)*img.width+x0)*4;out.set(img.data.subarray(s,s+w*4),y*w*4)}return {width:w,height:h,data:out}}
/** Coeficientes que levam o quadrado unitário ao quadrilátero (homografia direta de Heckbert). */
export function homografia(q:{x:number;y:number}[]){
 const [a,b,c,d]=q,sx=a.x-b.x+c.x-d.x,sy=a.y-b.y+c.y-d.y,dx1=b.x-c.x,dx2=d.x-c.x,dy1=b.y-c.y,dy2=d.y-c.y,det=dx1*dy2-dx2*dy1;if(Math.abs(det)<1e-9)throw Error('Ajuste os quatro cantos do papel.');
 const g=(sx*dy2-dx2*sy)/det,h=(dx1*sy-sx*dy1)/det;return {a:b.x-a.x+g*b.x,b:d.x-a.x+h*d.x,c:a.x,d:b.y-a.y+g*b.y,e:d.y-a.y+h*d.y,f:a.y,g,h}}
/** Endireita o papel marcado pelos quatro cantos (amostragem bilinear). */
export function perspectiva(img:Imagem,c:Cantos):Imagem{
 if(!convexo(c))throw Error('Ajuste os quatro cantos do papel, sem cruzar as linhas.');
 const q=c.map(p=>({x:p.x*(img.width-1),y:p.y*(img.height-1)})),dist=(i:number,j:number)=>Math.hypot(q[i].x-q[j].x,q[i].y-q[j].y);
 const w=Math.round(Math.max(dist(0,1),dist(3,2))),h=Math.round(Math.max(dist(0,3),dist(1,2)));if(w<8||h<8)throw Error('A área marcada ficou pequena demais.');
 const m=homografia(q),out=new Uint8Array(w*h*4),W=img.width,H=img.height,s=img.data;
 for(let y=0;y<h;y++){const v=y/(h-1);for(let x=0;x<w;x++){const u=x/(w-1),z=m.g*u+m.h*v+1,X=Math.min(W-1.001,Math.max(0,(m.a*u+m.b*v+m.c)/z)),Y=Math.min(H-1.001,Math.max(0,(m.d*u+m.e*v+m.f)/z)),ix=X|0,iy=Y|0,fx=X-ix,fy=Y-iy,p=(iy*W+ix)*4,r=p+W*4,o=(y*w+x)*4;
  for(let k=0;k<3;k++)out[o+k]=(s[p+k]*(1-fx)+s[p+4+k]*fx)*(1-fy)+(s[r+k]*(1-fx)+s[r+4+k]*fx)*fy+.5;out[o+3]=255}}
 return {width:w,height:h,data:out}}
function percentil(h:Uint32Array,total:number,p:number){let s=0;for(let i=0;i<256;i++){s+=h[i];if(s>=total*p)return i}return 255}
/** Contraste: estica do 2% mais escuro ao 98% mais claro, sem mudar as cores. */
export function contraste(img:Imagem):Imagem{
 const n=img.width*img.height,h=new Uint32Array(256),d=img.data;for(let i=0;i<n;i++)h[(d[i*4]*77+d[i*4+1]*150+d[i*4+2]*29)>>8]++;
 const a=percentil(h,n,.02),b=percentil(h,n,.98),out=new Uint8Array(d.length);if(b-a<8)return {width:img.width,height:img.height,data:d.slice()};
 const lut=new Uint8Array(256);for(let i=0;i<256;i++)lut[i]=Math.min(255,Math.max(0,Math.round((i-a)*255/(b-a))));
 for(let i=0;i<n;i++){const o=i*4;out[o]=lut[d[o]];out[o+1]=lut[d[o+1]];out[o+2]=lut[d[o+2]];out[o+3]=255}return {width:img.width,height:img.height,data:out}}
/** Restaurar: tira sombra, amarelado e manchas suaves dividindo cada ponto pela cor do papel em volta. */
export function restaurar(img:Imagem):Imagem{
 const W=img.width,H=img.height,B=Math.max(8,Math.round(Math.min(W,H)/24)),bw=Math.ceil(W/B),bh=Math.ceil(H/B),d=img.data;let papel=new Float32Array(bw*bh*3);
 const h=[new Uint32Array(256),new Uint32Array(256),new Uint32Array(256)];
 for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){for(const v of h)v.fill(0);let n=0;for(let j=y*B;j<Math.min(H,(y+1)*B);j+=2)for(let i=x*B;i<Math.min(W,(x+1)*B);i+=2){const o=(j*W+i)*4;h[0][d[o]]++;h[1][d[o+1]]++;h[2][d[o+2]]++;n++}for(let k=0;k<3;k++)papel[(y*bw+x)*3+k]=percentil(h[k],n,.85)}
 // Máximo e média dos vizinhos: letras grandes e fotos pequenas não viram "papel".
 for(const modo of ['max','media'] as const){const n=new Float32Array(papel.length);for(let y=0;y<bh;y++)for(let x=0;x<bw;x++)for(let k=0;k<3;k++){let mx=0,s=0,c=0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const X=x+i,Y=y+j;if(X<0||Y<0||X>=bw||Y>=bh)continue;const v=papel[(Y*bw+X)*3+k];mx=Math.max(mx,v);s+=v;c++}n[(y*bw+x)*3+k]=modo==='max'?mx:s/c}papel=n}
 const out=new Uint8Array(d.length);
 for(let y=0;y<H;y++){const gy=Math.min(bh-1,Math.max(0,(y+.5)/B-.5)),y0=gy|0,y1=Math.min(bh-1,y0+1),fy=gy-y0;for(let x=0;x<W;x++){const gx=Math.min(bw-1,Math.max(0,(x+.5)/B-.5)),x0=gx|0,x1=Math.min(bw-1,x0+1),fx=gx-x0,o=(y*W+x)*4;
  for(let k=0;k<3;k++){const p=(papel[(y0*bw+x0)*3+k]*(1-fx)+papel[(y0*bw+x1)*3+k]*fx)*(1-fy)+(papel[(y1*bw+x0)*3+k]*(1-fx)+papel[(y1*bw+x1)*3+k]*fx)*fy;let v=d[o+k]/Math.max(40,p);v=v>=.94?1:v/.94;out[o+k]=Math.min(255,Math.round(255*Math.pow(v,1.25)))}out[o+3]=255}}
 return {width:W,height:H,data:out}}
export function semAlfa(img:Imagem):Uint8Array{const n=img.width*img.height,r=new Uint8Array(n*3);for(let i=0;i<n;i++){r[i*3]=img.data[i*4];r[i*3+1]=img.data[i*4+1];r[i*3+2]=img.data[i*4+2]}return r}
