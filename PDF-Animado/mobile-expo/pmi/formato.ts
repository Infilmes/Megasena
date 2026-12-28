// PMI — formatos de tela. Três composições próprias (não é uma imagem ampliada): celular, tablet e computador/TV.
// Faixas do projeto aprovado: celular até 599, tablet de 600 a 1099, computador de 1100 em diante.
export type Formato='celular'|'tablet'|'desktop';
export type Medidas={formato:Formato;w:number;k:number;margem:number;vao:number;d:(n:number)=>number};
export function formatoDe(w:number):Formato{return w<600?'celular':w<1100?'tablet':'desktop'}
const prender=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
/** k ajusta tamanhos dentro de cada formato. Referências: 430 (celular), 1024 (tablet) e 1920 (computador). */
export function medidasDe(w:number):Medidas{
 const formato=formatoDe(w);
 const k=formato==='celular'?prender(w/430,.9,1.12):formato==='tablet'?prender(w/1024,.88,1.06):prender(w/1920,.84,1.7);
 return {formato,w,k,margem:Math.round((formato==='celular'?12:formato==='tablet'?22:38)*k),vao:Math.round((formato==='celular'?10:12)*k),d:n=>Math.round(n*k*10)/10};
}
/** Valor por formato: por(m,celular,tablet,desktop). */
export const por=<T,>(m:Medidas,c:T,t:T,x:T):T=>m.formato==='celular'?c:m.formato==='tablet'?t:x;
/** Divide itens em fileiras de n. */
export function fileiras<T>(itens:readonly T[],n:number):T[][]{const r:T[][]=[];const q=Math.max(1,Math.floor(n));for(let i=0;i<itens.length;i+=q)r.push(itens.slice(i,i+q));return r}
