// Pedido de texto vindo do Estúdio para uma tela de criação.
// Ilustrar recebe pelo próprio parâmetro initialPrompt; as demais telas (Animar, E-book, PDF Animado,
// 3D, Vozes, Reprodutor) podem retirar o texto daqui com retirarPedido(rota) quando abrirem.
import type {DestinoPrompt} from './studioPromptRouter.ts';
const pendentes=new Map<DestinoPrompt,{texto:string;em:number}>();
const VALIDADE_MS=10*60*1000;
export function entregarPedido(destino:DestinoPrompt,texto:string,agora=Date.now()){if(texto.trim())pendentes.set(destino,{texto,em:agora})}
/** Devolve o texto uma única vez (e só se tiver menos de 10 minutos). */
export function retirarPedido(destino:DestinoPrompt,agora=Date.now()):string|null{const p=pendentes.get(destino);pendentes.delete(destino);return p&&agora-p.em<=VALIDADE_MS?p.texto:null}
export function verPedido(destino:DestinoPrompt):string|null{return pendentes.get(destino)?.texto??null}
