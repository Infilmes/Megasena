// Mede a nitidez dos quadros que o Chrome desenhou (mesmo código do aparelho):
//  - cena fictícia: erro de cada motor contra a referência ideal exata (camadas planas), no quadro todo e nas bordas;
//  - imagens de referência: em repouso, PSNR contra a própria foto; em movimento, nitidez Tenengrad em relação à foto.
// Uso: node medir.ts <pasta de quadros> <pasta de entrada ou -> <saída.json> [casos...]
import {readFileSync,writeFileSync,existsSync} from 'node:fs';import {join} from 'node:path';
import {decodificarImagem} from '../../profundidadeImagem.ts';
import {cenaFicticia} from '../../nakedEyeCenaTeste.ts';
import {renderIdeal,mae,regions,tenengrad,frameFrom,type Frame} from '../../nakedEyeRaster.ts';
import {robustRange,robustValue} from '../../nakedEyeV2.ts';
import {motionAt} from '../../../packages/visual-engine/src/nakedEyeMath.ts';
const [dir,entrada,saida,...casos]=process.argv.slice(2);
const ler=(f:string):Frame=>{const im=decodificarImagem(new Uint8Array(readFileSync(f))),rgb=new Float32Array(im.width*im.height*3);for(let i=0;i<im.width*im.height;i++){const a=im.data[4*i+3]/255;for(let c=0;c<3;c++)rgb[3*i+c]=im.data[4*i+c]*a}return {width:im.width,height:im.height,rgb}};
const psnr=(a:Frame,b:Frame)=>{let s=0;for(let i=0;i<a.rgb.length;i++)s+=(a.rgb[i]-b.rgb[i])**2;return 10*Math.log10(255*255/(s/a.rgb.length))};
const r2=(x:number)=>Math.round(x*100)/100,tempos=[0,1.75,3.5,5.25],out:Record<string,unknown>={};
for(const caso of casos){const pre=caso==='ficticia'?'':caso+'-',res:Record<string,unknown>={};
 if(caso==='ficticia'){const cena=cenaFicticia();
  for(const t of tempos){const a=ler(join(dir,`comparar-v2-${t}.png`)),b=ler(join(dir,`comparar-atual-${t}.png`)),W=a.width,H=a.height,m=motionAt(t,1);
   const i2=renderIdeal(cena.layers,W,H,m,'v2',d=>robustValue(d,robustRange(cena.depth))),il=renderIdeal(cena.layers,W,H,m,'legacy'),e2=regions(i2.id,W,H).edge,el=regions(il.id,W,H).edge;
   res[t+'s']={v2:{erroMedio:r2(mae(a,i2.frame)),erroBordas:r2(mae(a,i2.frame,e2)),psnr:r2(psnr(a,i2.frame))},anterior:{erroMedio:r2(mae(b,il.frame)),erroBordas:r2(mae(b,il.frame,el)),psnr:r2(psnr(b,il.frame))}}}}
 else{const meta=JSON.parse(readFileSync(join(entrada,caso+'.json'),'utf8')),foto={width:meta.width,height:meta.height,data:new Uint8Array(readFileSync(join(entrada,caso+'.rgba')))};
  const a0=ler(join(dir,`${pre}comparar-v2-0.png`)),ref=frameFrom(foto,a0.width,a0.height),tRef=tenengrad(ref);
  for(const t of tempos){const a=ler(join(dir,`${pre}comparar-v2-${t}.png`)),b=ler(join(dir,`${pre}comparar-atual-${t}.png`));
   res[t+'s']={v2:{psnrContraFoto:r2(psnr(a,ref)),nitidezRelativa:r2(tenengrad(a)/tRef)},anterior:{psnrContraFoto:r2(psnr(b,ref)),nitidezRelativa:r2(tenengrad(b)/tRef)}}}}
 out[caso]=res}
writeFileSync(saida,JSON.stringify(out,null,1));console.log(JSON.stringify(out));
