// Criar vídeo com IA: escolhas da pessoa. Só guarda o pedido; ainda não existe motor que gere o vídeo.
export const DURACOES=[10,30,60] as const,PROPORCOES_VIDEO=['9:16','16:9','1:1'] as const,QUALIDADES=['adaptativa','720p','1080p'] as const;
export type PedidoVideo={versao:1;texto:string;imagem:string|null;duracao:typeof DURACOES[number];proporcao:typeof PROPORCOES_VIDEO[number];qualidade:typeof QUALIDADES[number]};
export const pedidoVazio=():PedidoVideo=>({versao:1,texto:'',imagem:null,duracao:10,proporcao:'9:16',qualidade:'adaptativa'});
const um=<T,>(l:readonly T[],v:unknown,p:T):T=>l.includes(v as T)?v as T:p;
/** Lê o que foi guardado; qualquer valor estranho volta ao padrão, sem perder o resto. */
export function lerPedido(json:string|null):PedidoVideo{const p=pedidoVazio();if(!json)return p;let o:any;try{o=JSON.parse(json)}catch{return p}if(!o||typeof o!=='object')return p;
 return {versao:1,texto:typeof o.texto==='string'?o.texto.slice(0,12000):'',imagem:typeof o.imagem==='string'&&o.imagem.startsWith('file:///')?o.imagem:null,duracao:um(DURACOES,o.duracao,p.duracao),proporcao:um(PROPORCOES_VIDEO,o.proporcao,p.proporcao),qualidade:um(QUALIDADES,o.qualidade,p.qualidade)}}
export const SEM_GERACAO='A geração de vídeo por IA ainda não está disponível na PMI.';
