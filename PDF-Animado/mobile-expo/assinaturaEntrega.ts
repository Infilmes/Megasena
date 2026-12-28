// Leva a assinatura feita na Estação Digital para o Leitor, que põe no lugar escolhido do PDF.
import type {Traco} from './documentoPdf';
let pendente:Traco[]|null=null;
export function entregarAssinatura(t:Traco[]){pendente=t}
export function haAssinatura(){return pendente!==null}
export function retirarAssinatura():Traco[]|null{const t=pendente;pendente=null;return t}
