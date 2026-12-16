// Ponto de ligação com a frente Profundidade (Depth Anything V2 no aparelho).
// Contrato: recebe a foto local (file:///, PNG/JPEG) e devolve o mapa neural no formato
// {columns, rows, samples} de integrations/invokeai/depth_local.py (amostras 0..255 em base64,
// 255 = mais perto, lado maior com 128 amostras), ou null enquanto a inferência no aparelho não estiver ligada.
// Criar em 3D chama esta função primeiro; com null, pede o mapa de profundidade em JSON já gerado.
export type MapaProfundidade={columns:number;rows:number;samples:string};
export async function calcularProfundidade(_fotoUri:string):Promise<MapaProfundidade|null>{return null}
