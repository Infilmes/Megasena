// Escanear documento e assinar com o dedo: a parte que não depende do aparelho.
// Monta um PDF a partir das fotos do scanner e carimba uma assinatura (traços do dedo) numa página.
// Tudo com pdf-lib, no próprio aparelho, sem internet.
import {PDFDocument,rgb} from 'pdf-lib';

export type Ponto={x:number;y:number};
export type Traco=Ponto[];
/** Posição da assinatura na página, em frações (0 a 1) a partir do canto de cima à esquerda. */
export type Lugar={pagina:number;x:number;y:number;largura:number};

const A4={w:595.28,h:841.89},MARGEM=18;

function ehPng(b:Uint8Array){return b[0]===0x89&&b[1]===0x50&&b[2]===0x4e&&b[3]===0x47}
function ehJpeg(b:Uint8Array){return b[0]===0xff&&b[1]===0xd8}

/** Uma página A4 por foto, a foto inteira centralizada, sem cortar e sem esticar. */
export async function pdfDeImagens(imagens:Uint8Array[],titulo='Documento escaneado'):Promise<Uint8Array>{
 if(!imagens.length)throw Error('Nenhuma página foi escaneada.');
 const doc=await PDFDocument.create();doc.setTitle(titulo);doc.setCreator('PDF Animado');doc.setProducer('PDF Animado');
 for(const b of imagens){
  const img=ehJpeg(b)?await doc.embedJpg(b):ehPng(b)?await doc.embedPng(b):null;
  if(!img)throw Error('Uma página escaneada não é JPEG nem PNG.');
  const deitada=img.width>img.height,W=deitada?A4.h:A4.w,H=deitada?A4.w:A4.h;
  const k=Math.min((W-2*MARGEM)/img.width,(H-2*MARGEM)/img.height),w=img.width*k,h=img.height*k;
  doc.addPage([W,H]).drawImage(img,{x:(W-w)/2,y:(H-h)/2,width:w,height:h});
 }
 return doc.save();
}

/** Caixa que contém todos os traços (em pontos da tela). */
export function caixaDosTracos(tracos:Traco[]){
 const pts=tracos.flat();if(!pts.length)return null;
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 for(const p of pts){x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y)}
 return {x:x0,y:y0,w:Math.max(1,x1-x0),h:Math.max(1,y1-y0)};
}

/** Uma assinatura de verdade tem traço suficiente; um toque solto não conta. */
export function assinaturaValida(tracos:Traco[]){
 const c=caixaDosTracos(tracos);if(!c)return false;
 let comprimento=0;for(const t of tracos)for(let i=1;i<t.length;i++)comprimento+=Math.hypot(t[i].x-t[i-1].x,t[i].y-t[i-1].y);
 return comprimento>=40&&Math.max(c.w,c.h)>=20;
}

/** Proporção altura/largura da assinatura, para a caixa na tela ter o mesmo formato. */
export function proporcao(tracos:Traco[]){const c=caixaDosTracos(tracos);return c?c.h/c.w:0.4}

export function limitarLugar(l:Lugar,altura:number):Lugar{
 const largura=Math.min(0.9,Math.max(0.12,l.largura));
 return {pagina:l.pagina,largura,x:Math.min(1-largura,Math.max(0,l.x)),y:Math.min(Math.max(0,1-altura),Math.max(0,l.y))};
}

/** Carimba a assinatura na página escolhida. Devolve um PDF novo; o original não é alterado. */
export async function assinarPdf(original:Uint8Array,tracos:Traco[],lugar:Lugar,data?:string):Promise<Uint8Array>{
 if(!assinaturaValida(tracos))throw Error('Desenhe a assinatura antes de carimbar.');
 const doc=await PDFDocument.load(original,{ignoreEncryption:false});
 const paginas=doc.getPages();if(lugar.pagina<0||lugar.pagina>=paginas.length)throw Error('Página da assinatura não existe.');
 const pg=paginas[lugar.pagina],{width:W,height:H}=pg.getSize(),c=caixaDosTracos(tracos)!;
 const larg=lugar.largura*W,k=larg/c.w,alt=c.h*k;
 const x0=lugar.x*W,yTopo=H-lugar.y*H;
 const espessura=Math.max(0.8,Math.min(2.6,larg/90)),cor=rgb(0.05,0.1,0.35);
 const caminho=caminhoSuave(tracos,c.x,c.y);
 // Desenhado como curva vetorial (mesma curva da tela): sem segmentos retos, sem pontas, nítido em qualquer zoom.
 if(caminho)pg.drawSvgPath(caminho,{x:x0,y:yTopo,scale:k,borderColor:cor,borderWidth:espessura/k,borderLineCap:1 as never});
 for(const t of tracos)if(t.length===1){const p=t[0];pg.drawCircle({x:x0+(p.x-c.x)*k,y:yTopo-(p.y-c.y)*k,size:espessura/2,color:cor})}
 if(data){const f=Math.max(6,Math.min(10,larg/14));pg.drawText('Assinado em '+data,{x:x0,y:Math.max(2,yTopo-alt-f-2),size:f,color:rgb(0.25,0.25,0.3)})}
 return doc.save();
}

export function dataBrasil(d=new Date()){const z=(n:number)=>String(n).padStart(2,'0');return z(d.getDate())+'/'+z(d.getMonth()+1)+'/'+d.getFullYear()}

/** Tira pontos repetidos ou colados (tremor do toque), mas mantém todo o desenho do dedo. */
export function limparTraco(t:Traco,min=0.6):Traco{
 const out:Traco=[];for(const p of t){const u=out[out.length-1];if(!u||Math.hypot(p.x-u.x,p.y-u.y)>=min)out.push({x:p.x,y:p.y})}
 return out;
}
const n=(v:number)=>Math.round(v*100)/100;
/** Curva suave que passa pelo caminho do dedo: curvas quadráticas entre os pontos médios.
 * Não liga pontos com retas (que dão o efeito de "triângulo") e não arredonda o traço em bolota. */
export function caminhoSuave(tracos:Traco[],dx=0,dy=0):string{
 let d='';
 for(const bruto of tracos){
  const t=limparTraco(bruto).map(p=>({x:p.x-dx,y:p.y-dy}));
  if(t.length<2)continue;
  d+='M'+n(t[0].x)+' '+n(t[0].y);
  if(t.length===2){d+='L'+n(t[1].x)+' '+n(t[1].y);continue}
  for(let i=1;i<t.length-1;i++){const m={x:(t[i].x+t[i+1].x)/2,y:(t[i].y+t[i+1].y)/2};d+='Q'+n(t[i].x)+' '+n(t[i].y)+' '+n(m.x)+' '+n(m.y)}
  const u=t[t.length-1];d+='L'+n(u.x)+' '+n(u.y);
 }
 return d;
}

/** Assinatura de exemplo para a demonstração animada (não é de ninguém). */
export const ASSINATURA_EXEMPLO:Traco[]=(()=>{
 // Letra cursiva com laçadas (trocoide) que vai baixando a altura, como uma rubrica, e um sublinhado curvo.
 const t:Traco=[];
 for(let i=0;i<=220;i++){const a=i/220,ang=a*Math.PI*2*6.5,alt=30*(1-a*0.45)+(a<0.12?18*(1-a/0.12):0);
  t.push({x:18+a*215-9*Math.sin(ang),y:62-alt*Math.cos(ang)*0.5-alt*0.35})}
 const l:Traco=[];for(let i=0;i<=40;i++){const a=i/40;l.push({x:30+a*220,y:86+6*Math.sin(a*Math.PI)-a*8})}
 return [t,l];
})();
