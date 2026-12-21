// Ponto de ligação com a frente Profundidade (Depth Anything V2 no aparelho).
// Contrato: recebe a foto local (file:///, PNG/JPEG) e devolve o mapa neural no formato
// {columns, rows, samples} de integrations/invokeai/depth_local.py (amostras 0..255 em base64,
// 255 = mais perto, lado maior com 128 amostras).
// Agora preenchido pelo motor no aparelho (profundidadeModelo.ts): baixa o modelo uma vez (27 MB, SHA-256
// conferido), calcula offline com onnxruntime-react-native e devolve a grade. Criar em 3D chama esta função primeiro.
import {calcularProfundidade as calcularNoAparelho} from './profundidadeModelo';
import {gradeProporcional} from './profundidadeMotor';
export type MapaProfundidade={columns:number;rows:number;samples:string};
export async function calcularProfundidade(fotoUri:string,aoProgresso?:(fracao:number,texto:string)=>void):Promise<MapaProfundidade|null>{
 const r=await calcularNoAparelho(fotoUri,aoProgresso);
 if(r.recortada)throw Error('Foto muito alongada (mais de 2:1): recorte a foto e tente de novo.');
 return gradeProporcional(r.profundidade);
}
