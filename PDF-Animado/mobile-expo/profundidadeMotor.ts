// Profundidade de imagem no próprio aparelho: Depth Anything V2 Small (Apache-2.0), arquivo ONNX INT8
// publicado por onnx-community na revisão fixa 4472b736 (o mesmo arquivo já guardado no repositório em
// assets/models/depth-anything-v2-small-4472b736, SHA-256 fcf51f1b…). O ONNX Runtime entra injetado
// (onnxruntime-react-native no celular; onnxruntime-node nos testes), então o pré e o pós-processamento
// testados no computador são os mesmos que rodam no telefone.
import {strToU8} from 'fflate';
import {redimensionarBicubico,redimensionarCampo,type Imagem} from './profundidadeImagem.ts';

export const MODELO={
 nome:'Depth Anything V2 Small (INT8, ONNX)',
 repositorio:'onnx-community/depth-anything-v2-small',
 revisao:'4472b7362082ad9968fee890ca0f1e5aca36b93d',
 arquivo:'onnx/model_quantized.onnx',
 bytes:27258801,
 sha256:'fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d',
 licenca:'Apache-2.0 (Depth-Anything-V2-Small; conversão ONNX onnx-community)',
} as const;
/**
 * Endereços públicos e gratuitos do mesmo arquivo, fixados por commit/revisão (o conteúdo não muda; o app confere o SHA-256):
 * 1) cópia em Infilmes/Megasena, ramo modelo-profundidade, commit 050833d (com LICENSE Apache-2.0 e PROVENANCE);
 * 2) original em onnx-community no Hugging Face, revisão 4472b736 (reserva, se o primeiro falhar).
 */
export const URLS_MODELO=[
 'https://raw.githubusercontent.com/Infilmes/Megasena/050833d5868a06d0b9272a7c356e0ac1cfa00b09/model_quantized.onnx',
 `https://huggingface.co/${MODELO.repositorio}/resolve/${MODELO.revisao}/${MODELO.arquivo}`,
] as const;
export const URL_MODELO=URLS_MODELO[0];

export type TensorLike={data:unknown;dims:readonly number[]};
export type Sessao={run(feeds:Record<string,unknown>):Promise<Record<string,TensorLike>>};
export type CriarTensor=(data:Float32Array,dims:number[])=>unknown;
export type Profundidade={width:number;height:number;bruto:Float32Array;normal:Uint8Array}; // normal: 0 = longe, 255 = perto

const MEDIA=[.485,.456,.406],DESVIO=[.229,.224,.225];

/** Tamanho de entrada do modelo: lado menor 518, múltiplos de 14 (como depth_local.py). */
export function tamanhoEntrada(w:number,h:number){
 if(!(w>=1&&h>=1&&w<=8192&&h<=8192))throw Error('Dimensões inválidas.');
 const s=Math.max(518/w,518/h),mw=Math.max(14,Math.round(w*s/14)*14),mh=Math.max(14,Math.round(h*s/14)*14);
 return {mw,mh};
}

/** Corta o excesso para proporções muito alongadas (ex.: panorama): o modelo aceita até 1036 px no lado maior. */
export function recorteSeguro(img:Imagem):{x:number;y:number;width:number;height:number}{
 const r=img.width/img.height,max=1036/518;
 if(r>max){const w=Math.round(img.height*max);return {x:Math.floor((img.width-w)/2),y:0,width:w,height:img.height}}
 if(1/r>max){const h=Math.round(img.width*max);return {x:0,y:Math.floor((img.height-h)/2),width:img.width,height:h}}
 return {x:0,y:0,width:img.width,height:img.height};
}
export function recortar(img:Imagem,r:{x:number;y:number;width:number;height:number}):Imagem{
 if(r.x===0&&r.y===0&&r.width===img.width&&r.height===img.height)return img;
 const out=new Uint8Array(r.width*r.height*4);for(let y=0;y<r.height;y++)out.set(img.data.subarray(((r.y+y)*img.width+r.x)*4,((r.y+y)*img.width+r.x+r.width)*4),y*r.width*4);
 return {width:r.width,height:r.height,data:out};
}

/** Tensor NCHW float32 normalizado (ImageNet), a partir da foto de pé. */
export function entradaModelo(img:Imagem){
 const {mw,mh}=tamanhoEntrada(img.width,img.height);if(Math.max(mw,mh)>1036)throw Error('Proporção da foto muito alongada.');
 const r=redimensionarBicubico(img,mw,mh),n=mw*mh,x=new Float32Array(3*n);
 for(let i=0;i<n;i++)for(let c=0;c<3;c++)x[c*n+i]=(r.data[i*4+c]/255-MEDIA[c])/DESVIO[c];
 return {data:x,dims:[1,3,mh,mw]};
}

/** Normaliza a saída do modelo (disparidade relativa: maior = mais perto) para 0..255. */
export function normalizar(bruto:Float32Array):Uint8Array{
 let lo=Infinity,hi=-Infinity;for(const v of bruto){if(!Number.isFinite(v))throw Error('Mapa de profundidade inválido.');if(v<lo)lo=v;if(v>hi)hi=v}
 if(!(hi-lo>1e-8))throw Error('Mapa de profundidade plano.');
 const out=new Uint8Array(bruto.length);for(let i=0;i<bruto.length;i++)out[i]=Math.round((bruto[i]-lo)/(hi-lo)*255);return out;
}

/** Roda o modelo na foto (já de pé). Devolve a profundidade na resolução de saída do modelo. */
export async function estimarProfundidade(sessao:Sessao,tensor:CriarTensor,img:Imagem):Promise<Profundidade>{
 const x=entradaModelo(img),saida=await sessao.run({pixel_values:tensor(x.data,x.dims)}),y=saida.predicted_depth;
 if(!y||y.dims.length!==3||y.dims[0]!==1)throw Error('Saída inesperada do modelo de profundidade.');
 const bruto=y.data instanceof Float32Array?y.data:Float32Array.from(y.data as ArrayLike<number>),height=y.dims[1],width=y.dims[2];
 if(bruto.length!==width*height)throw Error('Saída incompleta do modelo de profundidade.');
 return {width,height,bruto,normal:normalizar(bruto)};
}

const B64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function base64(b:Uint8Array){let s='';for(let i=0;i<b.length;i+=3){const v=(b[i]<<16)|((b[i+1]??0)<<8)|(b[i+2]??0);s+=B64[(v>>18)&63]+B64[(v>>12)&63]+(i+1<b.length?B64[(v>>6)&63]:'=')+(i+2<b.length?B64[v&63]:'=')}return s}

/** Grade 72×128 do formato já usado pelo leitor, Ilustrar e PDF Animado (depth.json ligado ao SHA da foto e do modelo). */
export function gradeLeitor(p:Profundidade){
 const g=redimensionarCampo(p.bruto,p.width,p.height,72,128);let lo=Infinity,hi=-Infinity;for(const v of g){if(v<lo)lo=v;if(v>hi)hi=v}
 if(!(hi-lo>1e-8))throw Error('Mapa reduzido plano.');
 const u=new Uint8Array(72*128);for(let i=0;i<u.length;i++)u[i]=Math.round((g[i]-lo)/(hi-lo)*255);return u;
}
/** Grade com a proporção da foto (lado maior = 128), como integrations/invokeai/depth_local.py: {columns,rows,samples}. */
export function gradeProporcional(p:Profundidade){
 const cols=p.width>=p.height?128:Math.max(2,Math.round(128*p.width/p.height)),rows=p.width>=p.height?Math.max(2,Math.round(128*p.height/p.width)):128;
 const g=redimensionarCampo(p.bruto,p.width,p.height,cols,rows);let lo=Infinity,hi=-Infinity;for(const v of g){if(v<lo)lo=v;if(v>hi)hi=v}
 if(!(hi-lo>1e-8))throw Error('Mapa reduzido plano.');
 const u=new Uint8Array(cols*rows);for(let i=0;i<u.length;i++)u[i]=Math.round((g[i]-lo)/(hi-lo)*255);
 return {columns:cols,rows,samples:base64(u)};
}
export function depthJson(p:Profundidade,fotoSha256:string):Uint8Array{
 if(!/^[a-f0-9]{64}$/.test(fotoSha256))throw Error('SHA-256 da foto inválido.');
 return strToU8(JSON.stringify({columns:72,rows:128,samples:base64(gradeLeitor(p)),origin:'neural',imageSha256:fotoSha256,modelSha256:MODELO.sha256}));
}
