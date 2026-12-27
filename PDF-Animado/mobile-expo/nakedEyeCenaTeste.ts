// Cena fictícia para testes e provas do Naked Eye v2 (nenhuma página do livro): três camadas planas com
// detalhes finos (fundo listrado, casa xadrez, personagem com listras de 3 px), a foto composta e o mapa de
// profundidade no formato do leitor (72x128, bordas suaves como as do Depth Anything reduzido).
import type {DepthField} from '../packages/visual-engine/src/nakedEyeMath.ts';
import type {Guide} from './nakedEyeV2.ts';

export type Camada={img:Guide;depth:number};
export function cenaFicticia(W=720,H=1280):{photo:Guide;depth:DepthField;layers:Camada[];fullDepth:Float32Array}{
 const mk=()=>new Uint8Array(W*H*4);
 const bg=mk(),mid=mk(),fg=mk();
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=4*(y*W+x),v=y/H;
  // fundo: céu em degradê, prédios com janelas de 4 px e linhas finas
  let r=70+120*v,g=110+90*v,b=200-60*v;
  if(v>.42){const bx=Math.floor(x/90),top=.42+.12*((bx*37)%5)/5;if(v>top){r=60+(bx%3)*25;g=62+(bx%2)*20;b=80;if(x%18<8&&y%22<10){r=235;g=215;b=120}}}
  if(y%40===0){r*=.6;g*=.6;b*=.6}
  bg[i]=r;bg[i+1]=g;bg[i+2]=b;bg[i+3]=255;
  // meio: casa xadrez de 6 px
  const hx=(x-150)/170,hy=(y-760)/220;if(Math.abs(hx)<1&&Math.abs(hy)<1){const ch=(Math.floor(x/6)+Math.floor(y/6))%2;mid[i]=ch?210:120;mid[i+1]=ch?90:40;mid[i+2]=ch?60:30;mid[i+3]=255}
  // frente: personagem (cabeça e corpo) com listras de 3 px e olhos
  const cx=(x-470)/120,cy=(y-560)/135,body=((x-470)/190)**2+((y-920)/300)**2<1&&y>760;
  if(cx*cx+cy*cy<1||body){const st=(Math.floor((x+y)/3))%2;fg[i]=body?(st?30:230):240;fg[i+1]=body?(st?160:240):200;fg[i+2]=body?(st?90:240):170;fg[i+3]=255;
   if(!body&&((x-430)**2+(y-540)**2<100||(x-510)**2+(y-540)**2<100)){fg[i]=fg[i+1]=fg[i+2]=20}
   if(!body&&Math.abs(y-610)<3&&Math.abs(x-470)<40){fg[i]=150;fg[i+1]=30;fg[i+2]=40}}}
 const layers:Camada[]=[{img:{width:W,height:H,data:bg},depth:.15},{img:{width:W,height:H,data:mid},depth:.55},{img:{width:W,height:H,data:fg},depth:.92}];
 const photo=new Uint8Array(W*H*4),full=new Float32Array(W*H);
 for(let i=0;i<W*H;i++){let d=0;for(const L of layers){const a=L.img.data[4*i+3]/255;if(a<=0)continue;for(let c=0;c<3;c++)photo[4*i+c]=Math.round(L.img.data[4*i+c]*a+photo[4*i+c]*(1-a));d=L.depth}photo[4*i+3]=255;full[i]=d}
 // mapa do leitor: 72x128 por média de área (bordas suaves), 8 bits, 255 = perto
 const dw=72,dh=128,data=new Uint8Array(dw*dh);
 for(let j=0;j<dh;j++)for(let k=0;k<dw;k++){let s=0,n=0;for(let y=Math.floor(j*H/dh);y<Math.floor((j+1)*H/dh);y++)for(let x=Math.floor(k*W/dw);x<Math.floor((k+1)*W/dw);x++){s+=full[y*W+x];n++}data[j*dw+k]=Math.round(255*s/n)}
 return {photo:{width:W,height:H,data:photo},depth:{width:dw,height:dh,data,origin:'neural'},layers,fullDepth:full};
}
