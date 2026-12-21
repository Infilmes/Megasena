/** Pilha de desfazer/refazer da tela Criar em 3D (lógica pura, testável em node:test).
 * Cada ação guarda o estado ANTERIOR em `passado`. Arrastar um controle deslizante ou digitar um nome gera
 * muitas mudanças seguidas: com a mesma `chave` dentro de `JANELA_MS`, elas viram um único passo de desfazer. */
export const LIMITE_HISTORICO=50,JANELA_MS=900;
export type Historico<T>={passado:T[];futuro:T[];ultimaChave?:string;ultimoEm?:number};
export function historicoVazio<T>():Historico<T>{return {passado:[],futuro:[]}}
const limitar=<T>(lista:T[],item:T)=>[...lista.slice(-(LIMITE_HISTORICO-1)),item];
/** Registra uma ação. `anterior` é o estado antes da ação. Mesma chave em sequência rápida = mesmo passo. */
export function registrar<T>(h:Historico<T>,anterior:T,chave?:string,agora=Date.now()):Historico<T>{
 const junta=!!chave&&chave===h.ultimaChave&&h.ultimoEm!==undefined&&agora-h.ultimoEm<=JANELA_MS&&h.passado.length>0;
 return {passado:junta?h.passado:limitar(h.passado,anterior),futuro:[],ultimaChave:chave,ultimoEm:agora}}
/** Volta um passo: devolve o estado a mostrar, ou null se não há o que desfazer. */
export function desfazer<T>(h:Historico<T>,atual:T):{historico:Historico<T>;estado:T}|null{
 if(!h.passado.length)return null;const estado=h.passado[h.passado.length-1];
 return {estado,historico:{passado:h.passado.slice(0,-1),futuro:limitar(h.futuro,atual)}}}
/** Avança um passo desfeito. */
export function refazer<T>(h:Historico<T>,atual:T):{historico:Historico<T>;estado:T}|null{
 if(!h.futuro.length)return null;const estado=h.futuro[h.futuro.length-1];
 return {estado,historico:{passado:limitar(h.passado,atual),futuro:h.futuro.slice(0,-1)}}}
