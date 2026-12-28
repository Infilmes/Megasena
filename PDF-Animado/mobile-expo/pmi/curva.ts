// Curva de easing do Animar: pontos de controle equivalentes e edição com o dedo (lógica pura, testável).
import type {Curve,Easing} from '../timelineModel.ts';
export const PERSONALIZADA='Personalizada';
/** Bézier visualmente igual a cada curva com nome, para os pontos de controle aparecerem no lugar certo. */
export const EQUIVALENTE:Record<Easing,Curve>={linear:[1/3,1/3,2/3,2/3],in:[1/3,0,2/3,0],out:[1/3,1,2/3,1],inout:[.65,0,.35,1]};
export const controles=(ease:Easing,curve?:Curve):Curve=>curve??EQUIVALENTE[ease];
const lim=(v:number)=>Math.round(Math.min(1,Math.max(0,Number.isFinite(v)?v:0))*100)/100;
/** Ponto de controle (0 ou 1) mais perto do toque, em fração do gráfico; null se o toque caiu longe dos dois. */
export function pontoPerto(c:Curve,x:number,y:number,raioX:number,raioY:number):0|1|null{
 const d=([a,b]:[number,number])=>Math.hypot((a-x)/raioX,(b-y)/raioY),a=d([c[0],c[1]]),b=d([c[2],c[3]]);
 return Math.min(a,b)>1?null:a<=b?0:1}
export function moverPonto(c:Curve,p:0|1,x:number,y:number):Curve{return p===0?[lim(x),lim(y),c[2],c[3]]:[c[0],c[1],lim(x),lim(y)]}
export function mudarNumero(c:Curve,i:number,v:number):Curve{return c.map((w,j)=>j===i?lim(v):w) as Curve}
