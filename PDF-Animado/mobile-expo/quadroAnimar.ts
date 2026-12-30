// Quadro do Animar desenhado só com código (TypeScript puro, sem React Native).
// O mesmo cálculo roda no aparelho (exportar MP4) e no computador (teste com FFmpeg),
// por isso o vídeo pode ser conferido fora do celular.
// Geometria igual à do AnimationStage: cada camada ocupa 80% × 80% do quadro, centrada,
// posição x/y em fração do quadro (±1 na borda), escala e rotação em torno do centro,
// letra = 8,2% da altura. Efeitos: brilho e desfoque nas camadas, vinheta e partículas por cima.
import {pose,layerKind,migrarPosicao,type Timeline} from './timelineModel.ts';
import {stageEffects} from './animarEfeitos.ts';
import {cenaFonte} from './cenaFonte.ts';
import type {Imagem} from './profundidadeImagem.ts';

export type CamadaPlano={id:string;tipo:'texto'|'imagem';texto:string;imagem?:string;cx:number;cy:number;caixaL:number;caixaA:number;escala:number;rotacao:number;opacidade:number;letra:number};
export type ParticulaPlano={x:number;y:number;raio:number;alpha:number};
export type QuadroPlano={largura:number;altura:number;fundo:[number,number,number];brilho:number;desfoque:number;vinheta:number;particulas:ParticulaPlano[];camadas:CamadaPlano[]};
/** Imagens já decodificadas (RGBA), pela uri da camada. */
export type RecursosQuadro={imagem(uri:string):Imagem|undefined};

/** Fundo padrão do palco (o mesmo do AnimationStage sem Ajustes). */
export const FUNDO_PADRAO='#12334b';
/** Altura do palco padrão: partículas têm tamanho em pixels desse palco e crescem junto com o quadro. */
const PALCO_PADRAO=330;
const COR_PARTICULA:[number,number,number]=[0xff,0xf6,0xc8];

export function corHex(c:string):[number,number,number]{if(!/^#[0-9a-fA-F]{6}$/.test(c))throw Error('Cor inválida.');return [parseInt(c.slice(1,3),16),parseInt(c.slice(3,5),16),parseInt(c.slice(5,7),16)]}

/**
 * O que precisa do aparelho para aparecer no vídeo (não é desenhado por este código):
 * Livro 3D, 3D a olho nu, Telão 3D (GPU) e vídeos importados na linha do tempo (decodificador de vídeo).
 */
export function partesSoNoAparelho(t:Timeline):string[]{
 const out=new Set<string>();
 for(const l of t.layers){const k=layerKind(l);if(k==='book3d')out.add('Livro 3D');else if(k==='depth3d')out.add('3D a olho nu');else if(k==='telao3d')out.add('Telão 3D');else if(!l.image&&k!=='effect'&&textoForaDaFonte(l.text))out.add('texto com emoji ou outro alfabeto')}
 if((t.media??[]).some(m=>m.kind==='VIDEO'))out.add('vídeo importado');
 return [...out];
}

/** Plano do quadro no instante `tempo` (ms) para um vídeo largura × altura. Determinístico. */
export function planoDoQuadro(entrada:Timeline,tempo:number,largura:number,altura:number):QuadroPlano{
 if(!(largura>=16&&altura>=16&&largura<=4096&&altura<=4096))throw Error('Tamanho do quadro inválido.');
 const t=migrarPosicao(entrada),fx=stageEffects(t,tempo),camadas:CamadaPlano[]=[];
 const meiaL=largura/2,meiaA=altura/2,letra=Math.max(10*altura/PALCO_PADRAO,altura*.082);
 for(const l of t.layers){const p=pose(l,tempo),k=layerKind(l);if(!p.visible||k==='effect'||k==='book3d'||k==='depth3d'||k==='telao3d')continue;
  camadas.push({id:l.id,tipo:l.image?'imagem':'texto',texto:l.text,...(l.image?{imagem:l.image}:{}),cx:meiaL+p.x*meiaL,cy:meiaA+p.y*meiaA,caixaL:largura*.8,caixaA:altura*.8,escala:p.scale,rotacao:p.rotation,opacidade:Math.max(0,Math.min(1,p.opacity)),letra})}
 const k=altura/PALCO_PADRAO;
 return {largura,altura,fundo:corHex(t.settings?.background??FUNDO_PADRAO),brilho:fx.brightness,desfoque:fx.blur*k,vinheta:fx.vignette,
  particulas:fx.particles.map(q=>({x:q.x*largura+q.size*k/2,y:q.y*altura+q.size*k/2,raio:q.size*k/2,alpha:q.alpha})),camadas};
}

/** Uris das imagens usadas pelas camadas (para decodificar uma vez antes de exportar). */
export function imagensDaLinha(t:Timeline):string[]{return [...new Set(t.layers.filter(l=>l.image&&layerKind(l)==='image').map(l=>l.image!))]}

// ---------- Texto: contornos da Poppins Bold (cenaFonte, OFL) preenchidos com antisserrilhado ----------
type Glifo={ha:number;o?:string};
const glifos=cenaFonte.glyphs as unknown as Record<string,Glifo>,UNIDADES=cenaFonte.resolution;
const glifo=(c:string)=>glifos[c]??glifos[c.normalize('NFD')[0]]??glifos['?'];
const avanco=(c:string)=>c===' '?(glifos[' ']?.ha??260):glifo(c)?.ha??600;
const larguraTexto=(s:string)=>Array.from(s).reduce((n,c)=>n+avanco(c),0)/UNIDADES;
/** Quebra em linhas que cabem em `max` (em em). Palavra maior que a linha fica sozinha. */
export function quebrarLinhas(texto:string,max:number):string[]{
 const out:string[]=[];for(const par of texto.split('\n')){let linha='';for(const w of par.split(/\s+/).filter(Boolean)){const prova=linha?linha+' '+w:w;if(linha&&larguraTexto(prova)>max){out.push(linha);linha=w}else linha=prova}out.push(linha)}
 return out;
}
/** Letras que a fonte do vídeo não tem (emoji, outros alfabetos): essas o próprio aparelho desenha. */
export const textoForaDaFonte=(t:string)=>Array.from(t).some(c=>!/\s/.test(c)&&!glifos[c]&&!glifos[c.normalize('NFD')[0]]);
/** O mesmo desenho do vídeo como caminho SVG, para a prévia mostrar exatamente a letra e a quebra de linha que serão exportadas. */
export function caminhoDoTexto(texto:string,letra:number,caixaL:number):{d:string;largura:number;altura:number}{
 const e=arestasTexto(texto,letra,caixaL),n=(v:number)=>String(Math.round(v*100)/100);let d='',ux=NaN,uy=NaN,mx=caixaL/2,my=letra;
 for(let i=0;i<e.length;i+=4){if(e[i]!==ux||e[i+1]!==uy)d+='M'+n(e[i])+' '+n(e[i+1]);d+='L'+n(e[i+2])+' '+n(e[i+3]);ux=e[i+2];uy=e[i+3];mx=Math.max(mx,Math.abs(ux));my=Math.max(my,Math.abs(uy))}
 return {d,largura:Math.ceil(mx*2)+2,altura:Math.ceil(my*2)+2};
}
/** Arestas (x0,y0,x1,y1) do texto em coordenadas locais da camada (origem no centro, y para baixo). */
function arestasTexto(texto:string,letra:number,caixaL:number):number[]{
 const linhas=quebrarLinhas(texto,caixaL/letra),alturaLinha=letra*1.3,e:number[]=[],s=letra/UNIDADES;
 const topo=-linhas.length*alturaLinha/2;
 linhas.forEach((linha,i)=>{let x=-larguraTexto(linha)*letra/2;const base=topo+i*alturaLinha+alturaLinha/2+.35*letra;
  for(const c of Array.from(linha)){const g=c===' '?undefined:glifo(c);if(g?.o)contorno(g.o,x,base,s,e);x+=avanco(c)*s}});
 return e;
}
function contorno(o:string,ox:number,base:number,s:number,e:number[]){
 const a=o.trim().split(/\s+/);let i=0,cx=0,cy=0,sx=0,sy=0,aberto=false;
 const X=(v:string)=>ox+Number(v)*s,Y=(v:string)=>base-Number(v)*s;
 const linha=(x:number,y:number)=>{e.push(cx,cy,x,y);cx=x;cy=y};
 const fechar=()=>{if(aberto&&(cx!==sx||cy!==sy))linha(sx,sy);aberto=false};
 while(i<a.length){const cmd=a[i++];
  if(cmd==='m'){fechar();cx=sx=X(a[i++]);cy=sy=Y(a[i++]);aberto=true}
  else if(cmd==='l'){linha(X(a[i++]),Y(a[i++]))}
  // typeface do Three.js: "q fimX fimY controleX controleY"
  else if(cmd==='q'){const x=X(a[i++]),y=Y(a[i++]),qx=X(a[i++]),qy=Y(a[i++]),x0=cx,y0=cy,n=Math.max(2,Math.min(16,Math.ceil(Math.hypot(x-x0,y-y0)/3)));for(let k=1;k<=n;k++){const t=k/n,u=1-t;linha(u*u*x0+2*u*t*qx+t*t*x,u*u*y0+2*u*t*qy+t*t*y)}}
  else if(cmd==='b'){const x=X(a[i++]),y=Y(a[i++]),c1x=X(a[i++]),c1y=Y(a[i++]),c2x=X(a[i++]),c2y=Y(a[i++]),x0=cx,y0=cy,n=Math.max(3,Math.min(24,Math.ceil(Math.hypot(x-x0,y-y0)/3)));for(let k=1;k<=n;k++){const t=k/n,u=1-t;linha(u*u*u*x0+3*u*u*t*c1x+3*u*t*t*c2x+t*t*t*x,u*u*u*y0+3*u*u*t*c1y+3*u*t*t*c2y+t*t*t*y)}}
  else if(cmd==='z'){fechar()}
  else throw Error('Contorno de letra inválido.')}
 fechar();
}
const SUB=4;
/**
 * Preenche arestas (regra não-zero) na camada premultiplicada `buf` (Float32 RGBA, 0..1),
 * com 4 sublinhas por pixel e cobertura horizontal exata.
 */
function preencher(e:number[],buf:Float32Array,W:number,H:number,r:number,g:number,b:number,alpha:number){
 if(!e.length||alpha<=0)return;let y0=Infinity,y1=-Infinity;for(let i=1;i<e.length;i+=2){if(e[i]<y0)y0=e[i];if(e[i]>y1)y1=e[i]}
 const top=Math.max(0,Math.floor(y0)),bot=Math.min(H-1,Math.ceil(y1));if(top>bot)return;
 const cov=new Float32Array(W+2),xs:number[]=[],ws:number[]=[],ordem:number[]=[];
 for(let py=top;py<=bot;py++){cov.fill(0);let tocou=false;
  for(let k=0;k<SUB;k++){const y=py+(k+.5)/SUB;xs.length=0;ws.length=0;
   for(let i=0;i<e.length;i+=4){const ay=e[i+1],by=e[i+3];if(ay===by)continue;const sobe=ay<by,lo=sobe?ay:by,hi=sobe?by:ay;if(y<lo||y>=hi)continue;xs.push(e[i]+(y-ay)*(e[i+2]-e[i])/(by-ay));ws.push(sobe?1:-1)}
   if(xs.length<2)continue;ordem.length=0;for(let i=0;i<xs.length;i++)ordem.push(i);ordem.sort((p,q)=>xs[p]-xs[q]);
   let w=0;for(let j=0;j<ordem.length-1;j++){w+=ws[ordem[j]];if(!w)continue;const xa=Math.max(0,xs[ordem[j]]),xb=Math.min(W,xs[ordem[j+1]]);if(xb<=xa)continue;tocou=true;
    const ia=Math.floor(xa),ib=Math.floor(xb);if(ia===ib){cov[ia]+=(xb-xa)/SUB;continue}cov[ia]+=(ia+1-xa)/SUB;for(let x=ia+1;x<ib;x++)cov[x]+=1/SUB;if(ib<W)cov[ib]+=(xb-ib)/SUB}}
  if(!tocou)continue;const linha=py*W*4;
  for(let x=0;x<W;x++){const c=cov[x];if(c<=0)continue;const a=Math.min(1,c)*alpha,o=linha+x*4,f=1-a;buf[o]=r*a+buf[o]*f;buf[o+1]=g*a+buf[o+1]*f;buf[o+2]=b*a+buf[o+2]*f;buf[o+3]=a+buf[o+3]*f}}
}

// ---------- Imagem: "contain" na caixa, transformação afim, amostragem bilinear ----------
function desenharImagem(img:Imagem,c:CamadaPlano,buf:Float32Array,W:number,H:number){
 const iw=img.width,ih=img.height,src=img.data;if(iw<1||ih<1||c.opacidade<=0||c.escala<=0)return;
 const f=Math.min(c.caixaL/iw,c.caixaA/ih),dw=iw*f,dh=ih*f,rad=c.rotacao*Math.PI/180,cos=Math.cos(rad),sin=Math.sin(rad),s=c.escala;
 // cantos no quadro
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(const [u,v] of [[-dw/2,-dh/2],[dw/2,-dh/2],[dw/2,dh/2],[-dw/2,dh/2]]){const x=c.cx+s*(cos*u-sin*v),y=c.cy+s*(sin*u+cos*v);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}
 const x0=Math.max(0,Math.floor(minX)),x1=Math.min(W-1,Math.ceil(maxX)),y0=Math.max(0,Math.floor(minY)),y1=Math.min(H-1,Math.ceil(maxY));
 const kx=iw/dw,ky=ih/dh,op=c.opacidade/255;
 for(let y=y0;y<=y1;y++){const dy=y+.5-c.cy;
  for(let x=x0;x<=x1;x++){const dx=x+.5-c.cx;const u=(cos*dx+sin*dy)/s,v=(-sin*dx+cos*dy)/s;
   const fxp=(u+dw/2)*kx-.5,fyp=(v+dh/2)*ky-.5;if(fxp<-.5||fyp<-.5||fxp>iw-.5||fyp>ih-.5)continue;
   const xa=Math.max(0,Math.min(iw-1,Math.floor(fxp))),ya=Math.max(0,Math.min(ih-1,Math.floor(fyp))),xb=Math.min(iw-1,xa+1),yb=Math.min(ih-1,ya+1),tx=Math.max(0,Math.min(1,fxp-xa)),ty=Math.max(0,Math.min(1,fyp-ya));
   const p00=(ya*iw+xa)*4,p10=(ya*iw+xb)*4,p01=(yb*iw+xa)*4,p11=(yb*iw+xb)*4,w00=(1-tx)*(1-ty),w10=tx*(1-ty),w01=(1-tx)*ty,w11=tx*ty;
   const a00=src[p00+3]*w00,a10=src[p10+3]*w10,a01=src[p01+3]*w01,a11=src[p11+3]*w11,aa=a00+a10+a01+a11;if(aa<=0)continue;
   const a=aa*op,o=(y*W+x)*4,fo=1-a;
   // premultiplicado: soma de cor×alfa
   buf[o]=(src[p00]*a00+src[p10]*a10+src[p01]*a01+src[p11]*a11)*op/255+buf[o]*fo;
   buf[o+1]=(src[p00+1]*a00+src[p10+1]*a10+src[p01+1]*a01+src[p11+1]*a11)*op/255+buf[o+1]*fo;
   buf[o+2]=(src[p00+2]*a00+src[p10+2]*a10+src[p01+2]*a01+src[p11+2]*a11)*op/255+buf[o+2]*fo;
   buf[o+3]=a+buf[o+3]*fo}}
}

/** Desfoque por caixa (3 passadas ≈ gaussiano), separável, na camada premultiplicada. */
function desfocar(buf:Float32Array,W:number,H:number,raio:number){
 const r=Math.max(1,Math.round(raio/2));const tmp=new Float32Array(buf.length);
 for(let passe=0;passe<3;passe++){
  for(let y=0;y<H;y++){for(let ch=0;ch<4;ch++){let soma=0;const base=y*W*4+ch;for(let x=-r;x<=r;x++)soma+=buf[base+Math.max(0,Math.min(W-1,x))*4];for(let x=0;x<W;x++){tmp[base+x*4]=soma/(2*r+1);soma+=buf[base+Math.min(W-1,x+r+1)*4]-buf[base+Math.max(0,x-r)*4]}}}
  for(let x=0;x<W;x++){for(let ch=0;ch<4;ch++){let soma=0;const base=x*4+ch,passo=W*4;for(let y=-r;y<=r;y++)soma+=tmp[base+Math.max(0,Math.min(H-1,y))*passo];for(let y=0;y<H;y++){buf[base+y*passo]=soma/(2*r+1);soma+=tmp[base+Math.min(H-1,y+r+1)*passo]-tmp[base+Math.max(0,y-r)*passo]}}}}
}

/** Desenha o quadro inteiro em RGBA 8 bits opaco (linhas de cima para baixo). */
export function comporQuadro(p:QuadroPlano,recursos:RecursosQuadro,saida?:Uint8Array):Uint8Array{
 const W=p.largura,H=p.altura,n=W*H*4,out=saida&&saida.length===n?saida:new Uint8Array(n),cam=new Float32Array(n);
 for(const c of p.camadas){
  if(c.tipo==='imagem'){const img=c.imagem?recursos.imagem(c.imagem):undefined;if(!img)throw Error('Imagem da camada "'+c.id+'" não carregada.');desenharImagem(img,c,cam,W,H);continue}
  if(!c.texto.trim()||c.opacidade<=0||c.escala<=0)continue;
  const e=arestasTexto(c.texto,c.letra,c.caixaL),rad=c.rotacao*Math.PI/180,cos=Math.cos(rad),sin=Math.sin(rad),s=c.escala;
  for(let i=0;i<e.length;i+=2){const u=e[i],v=e[i+1];e[i]=c.cx+s*(cos*u-sin*v);e[i+1]=c.cy+s*(sin*u+cos*v)}
  preencher(e,cam,W,H,1,1,1,c.opacidade)}
 if(p.desfoque>.5)desfocar(cam,W,H,p.desfoque);
 const [br,bg,bb]=p.fundo,k=p.brilho;
 for(let i=0;i<n;i+=4){const a=Math.min(1,cam[i+3]),f=1-a;out[i]=Math.min(255,cam[i]*k*255+br*f);out[i+1]=Math.min(255,cam[i+1]*k*255+bg*f);out[i+2]=Math.min(255,cam[i+2]*k*255+bb*f);out[i+3]=255}
 if(p.vinheta>0){const rx=W/2*Math.SQRT2,ry=H/2*Math.SQRT2;
  for(let y=0;y<H;y++){const dy=(y+.5-H/2)/ry;for(let x=0;x<W;x++){const dx=(x+.5-W/2)/rx,d=Math.sqrt(dx*dx+dy*dy);if(d<=.45)continue;const a=p.vinheta*Math.min(1,(d-.45)/.55),o=(y*W+x)*4,f=1-a;out[o]*=f;out[o+1]*=f;out[o+2]*=f}}}
 for(const q of p.particulas){const r=Math.max(.5,q.raio),x0=Math.max(0,Math.floor(q.x-r-1)),x1=Math.min(W-1,Math.ceil(q.x+r+1)),y0=Math.max(0,Math.floor(q.y-r-1)),y1=Math.min(H-1,Math.ceil(q.y+r+1));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const d=Math.hypot(x+.5-q.x,y+.5-q.y),a=q.alpha*Math.max(0,Math.min(1,r+.5-d));if(a<=0)continue;const o=(y*W+x)*4,f=1-a;out[o]=COR_PARTICULA[0]*a+out[o]*f;out[o+1]=COR_PARTICULA[1]*a+out[o+1]*f;out[o+2]=COR_PARTICULA[2]*a+out[o+2]*f}}
 return out;
}
