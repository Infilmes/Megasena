// Efeito de folhear do Leitor ao trocar de página. Lógica pura.
// Regras: não substitui o efeito próprio da publicação (folheamento aprovado do livro);
// com "movimento reduzido" ligado vira um esmaecimento curto, sem giro nem deslocamento.
export type Sentido=1|-1|0;
export type QuadroFolhear={giroY:number;deslocX:number;opacidade:number;sombra:number};
export function sentidoFolhear(anterior:number|null,proxima:number):Sentido{if(anterior===null||!Number.isSafeInteger(anterior)||anterior===proxima)return 0;return proxima>anterior?1:-1}
export function duracaoFolhear(reduzido:boolean){return reduzido?160:420}
/** Liga o folhear só se a pessoa quiser, se houve troca real de página e se o livro não tem efeito próprio. */
export function usarFolhear(preferencia:boolean,sentido:Sentido,efeitoProprio:boolean){return preferencia&&sentido!==0&&!efeitoProprio}
/** Quadro do efeito no instante t (0 = começo, 1 = página assentada). */
export function quadroFolhear(sentido:Sentido,t:number,reduzido:boolean):QuadroFolhear{
 const x=Math.min(1,Math.max(0,Number.isFinite(t)?t:1)),resto=1-x;
 if(sentido===0)return {giroY:0,deslocX:0,opacidade:1,sombra:0};
 if(reduzido)return {giroY:0,deslocX:0,opacidade:0.55+0.45*x,sombra:0};
 const curva=resto*resto;
 return {giroY:sentido*-75*curva,deslocX:sentido*40*curva,opacidade:0.35+0.65*x,sombra:0.35*resto};
}
