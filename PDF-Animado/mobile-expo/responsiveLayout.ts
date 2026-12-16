// Motor de layout adaptável do Estúdio: uma única regra calcula posição e tamanho
// de cada peça a partir da tela do aparelho (celular, tablet, monitor, TV).
// Técnica: desenho base em "unidades de design" (a tela aprovada tem 941 de largura)
// multiplicadas por um fator u calculado pela janela (escala proporcional, como
// react-native-size-matters / expo-responsive-window), com duas composições:
// coluna (telas em pé) e duas colunas (telas deitadas), sem faixas vazias nem cortes.
export const BASE=941;
export type Modo='coluna'|'duasColunas';
export type Medidas={modo:Modo;u:number;largura:number;altura:number;margem:number};
// alturas, em unidades de design, de cada bloco da tela aprovada
export const BLOCOS={topo:290,livro:266,chamada:147,prompt:100,cartoes:588,barra:167,folga:24};
export function medir(w:number,h:number):Medidas{
  const deitada=w/h>1.05;
  if(!deitada){
    // tudo visível sem rolar: o menor entre caber na largura e caber na altura
    const altTotal=BLOCOS.topo+BLOCOS.livro+BLOCOS.chamada+BLOCOS.prompt+BLOCOS.cartoes+BLOCOS.barra+BLOCOS.folga*3;
    const u=Math.min(w/BASE,h/altTotal);
    return {modo:'coluna',u,largura:w,altura:h,margem:(w-u*BASE)/2};
  }
  // duas colunas: esquerda = topo+livro+chamada+prompt; direita = cartões+barra
  const altEsq=BLOCOS.topo+BLOCOS.livro+BLOCOS.chamada+BLOCOS.prompt+BLOCOS.folga*3;
  const altDir=BLOCOS.cartoes+BLOCOS.barra+BLOCOS.folga*2;
  const altNec=Math.max(altEsq,altDir)+BLOCOS.folga*2;
  const u=Math.min(h/altNec,w/(BASE*2+BLOCOS.folga*3));
  const margem=(w-u*(BASE*2+BLOCOS.folga))/2;
  return {modo:'duasColunas',u,largura:w,altura:h,margem};
}
