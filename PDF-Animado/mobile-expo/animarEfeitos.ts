// Cálculo determinístico (mesmo tempo = mesmo quadro) dos efeitos e do Livro 3D da tela Animar.
import {pose,layerKind,type Timeline,type Layer,type EffectType} from './timelineModel.ts';

export const effectNames:Record<EffectType,string>={brilho:'Brilho',desfoque:'Desfoque',vinheta:'Vinheta',particulas:'Partículas'};
export type Particle={x:number;y:number;size:number;alpha:number};
export type StageEffects={brightness:number;blur:number;vignette:number;particles:Particle[]};

/** Gerador pseudoaleatório fixo por semente (mulberry32). */
export function seeded(seed:number){let a=seed>>>0;return ()=>{a=(a+0x6d2b79f5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}}
const hash=(s:string)=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0};

/** Partículas que sobem e reaparecem embaixo; posição em fração da cena (0..1). */
export function particlesAt(l:Layer,time:number,amount:number):Particle[]{
 const rnd=seeded(hash(l.id)),n=Math.round(8+40*amount),age=(time-l.start)/1000,out:Particle[]=[];
 for(let i=0;i<n;i++){const x0=rnd(),y0=rnd(),speed=.08+rnd()*.22,size=2+rnd()*4,phase=rnd()*Math.PI*2;const y=((y0-speed*age)%1+1)%1;out.push({x:Math.min(1,Math.max(0,x0+.03*Math.sin(age*2+phase))),y,size,alpha:Math.min(1,amount*(.4+.6*Math.abs(Math.sin(age*1.7+phase))))})}
 return out;
}
/** Soma dos efeitos ativos no tempo. A intensidade de cada camada é amount × opacidade animada (keyframes e predefinições valem). */
export function stageEffects(t:Timeline,time:number):StageEffects{
 const r:StageEffects={brightness:1,blur:0,vignette:0,particles:[]};
 for(const l of t.layers){if(layerKind(l)!=='effect'||!l.effect)continue;const p=pose(l,time);if(!p.visible)continue;const k=l.effect.amount*p.opacity;
  if(l.effect.type==='brilho')r.brightness*=1+k;else if(l.effect.type==='desfoque')r.blur=Math.max(r.blur,k*12);else if(l.effect.type==='vinheta')r.vignette=Math.max(r.vignette,k*.9);else r.particles.push(...particlesAt(l,time,k))}
 return r;
}
/** Ângulo do livro girando (graus) dentro da camada. */
export function bookAngle(l:Layer,time:number){const turns=l.book?.turns??1,span=l.end-l.start,x=Math.max(0,Math.min(1,(time-l.start)/span));return 360*turns*x}
/** Qual face aparece e a largura relativa da lombada para dar espessura. */
export function bookFace(angle:number){const r=angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r);return {face:c>=0?'frente' as const:'verso' as const,squash:Math.max(.02,Math.abs(c)),spine:Math.abs(s),spineSide:s>=0?'direita' as const:'esquerda' as const,shade:.35*(1-Math.abs(c))}}
/** Caixa da cena com a proporção do projeto dentro do espaço disponível. */
export function fitAspect(aspect:string,width:number,height:number){const [a,b]=aspect.split(':').map(Number);if(!(a>0&&b>0)||!(width>0&&height>0))return {width,height};const r=a/b;return width/height>r?{width:Math.round(height*r),height}:{width,height:Math.round(width/r)}}
