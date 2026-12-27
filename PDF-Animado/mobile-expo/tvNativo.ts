// Ponte para o módulo local modules/pdfanimado-tv (só Android): rede de verdade para o TransmissorTV (tvDlna.ts).
// No iPhone/iPad a TV é pelo AirPlay (botão do sistema, AVRoutePickerView do expo-video); este módulo não existe lá.
import {requireOptionalNativeModule} from 'expo';
import {TransmissorTV,type PrimitivasRede,type RespostaHttp} from './tvDlna';

type Nativo={buscar(mensagem:string,tempoMs:number):Promise<string[]>;http(metodo:string,url:string,cabecalhos:Record<string,string>,corpo:string):Promise<RespostaHttp>;servir(arquivo:string,mime:string):Promise<string>;pararServir():Promise<void>};
const nativo=requireOptionalNativeModule<Nativo>('PdfAnimadoTv');
export const tvDisponivel=()=>nativo!=null;
let unico:TransmissorTV|null=null;
export function transmissor():TransmissorTV{
 if(!nativo)throw Error('Enviar para a TV precisa do app instalado no Android.');
 if(!unico){const n=nativo;const rede:PrimitivasRede={buscar:(m,t)=>n.buscar(m,t),http:(m,u,c,b)=>n.http(m,u,c,b),servir:(a,m)=>n.servir(a,m),pararServir:()=>n.pararServir()};unico=new TransmissorTV(rede)}
 return unico;
}
