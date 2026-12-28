// Arrastar capítulo em lista (1 coluna) ou em grade (2 colunas no celular): posição de destino a partir do deslocamento do dedo.
export function destinoNaGrade(de:number,dx:number,dy:number,largura:number,altura:number,colunas:number,total:number):number{
 if(!Number.isSafeInteger(total)||total<1||!Number.isSafeInteger(de)||de<0||de>=total||!Number.isSafeInteger(colunas)||colunas<1)throw Error('Capítulo inválido.');
 if(![dx,dy,largura,altura].every(Number.isFinite)||largura<=0||altura<=0)return de;
 const col=Math.max(0,Math.min(colunas-1,de%colunas+(colunas>1?Math.round(dx/largura):0))),lin=Math.max(0,Math.floor(de/colunas)+Math.round(dy/altura));
 return Math.max(0,Math.min(total-1,lin*colunas+col));
}
/** Valor da régua (0 a 1) no intervalo do livro, preso ao passo; e o caminho de volta. */
export const daRegua=(v:number,min:number,max:number,passo:number)=>Math.round(Math.min(max,Math.max(min,min+Math.round((max-min)*v/passo)*passo))*100)/100;
export const naRegua=(x:number,min:number,max:number)=>Math.min(1,Math.max(0,(x-min)/(max-min)));
