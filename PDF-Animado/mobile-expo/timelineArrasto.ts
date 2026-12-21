// Decide o que o dedo pegou na faixa da linha do tempo (lógica pura, testável sem aparelho).
export type Alvo={tipo:'chave';tempo:number}|{tipo:'barra';tempo:number}|{tipo:'inicio';tempo:number}|{tipo:'fim';tempo:number}|{tipo:'cursor';tempo:number};
type Linha={start:number;end:number;keys:number[]};
/** x em pixels a partir do começo da faixa; start/end em fração (0..1) da duração. */
export function alvoDoToque(row:Linha,x:number,largura:number,duracao:number,soCursor=false):Alvo{
 const w=Math.max(1,largura),tempo=Math.round(Math.max(0,Math.min(1,x/w))*duracao);if(soCursor)return {tipo:'cursor',tempo};
 let melhor:number|undefined,dist=14;for(const k of row.keys){const d=Math.abs(k/duracao*w-x);if(d<=dist){dist=d;melhor=k}}
 if(melhor!==undefined)return {tipo:'chave',tempo:melhor};
 const a=row.start*w,b=row.end*w,borda=Math.min(12,Math.max(4,(b-a)/4));
 if(x>=a-6&&x<=a+borda)return {tipo:'inicio',tempo:Math.round(row.start*duracao)};
 if(x>=b-borda&&x<=b+6)return {tipo:'fim',tempo:Math.round(row.end*duracao)};
 if(x>a&&x<b)return {tipo:'barra',tempo};
 return {tipo:'cursor',tempo};
}
