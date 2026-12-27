// Prepara uma imagem para as provas: calcula a profundidade com o MESMO código do celular (profundidadeMotor.ts,
// Depth Anything V2 Small INT8 do repositório) no onnxruntime-node e grava a grade do leitor (72x128),
// a foto em RGBA crua e o mapa em PNG. Uso: node profundidade.ts <onnxruntime-node> <saída> <nome=imagem.png>...
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';import {createRequire} from 'node:module';import {join,dirname} from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';
import {decodificarImagem} from '../../profundidadeImagem.ts';
import {estimarProfundidade,gradeLeitor,MODELO} from '../../profundidadeMotor.ts';
import {encodePNG} from '../../cenaPng.ts';
import {coverRect} from '../../../packages/visual-engine/src/nakedEyeMath.ts';
const aqui=dirname(fileURLToPath(import.meta.url)),[ortPath,saida,...casos]=process.argv.slice(2),ort=createRequire(import.meta.url)(ortPath);
const modelo=join(aqui,'../../../assets/models/depth-anything-v2-small-4472b736/model_quantized.onnx');
if(createHash('sha256').update(readFileSync(modelo)).digest('hex')!==MODELO.sha256)throw Error('modelo diferente');
const sessao=await ort.InferenceSession.create(modelo,{intraOpNumThreads:2});mkdirSync(saida,{recursive:true});
for(const c of casos){const [nome,arq]=c.split('=');let img=decodificarImagem(new Uint8Array(readFileSync(arq)));
 // o leitor só aceita 9:16: imagens de outra proporção são recortadas no centro (sem esticar)
 if(Math.abs(img.width/img.height-9/16)>.01){const r=coverRect(img.width,img.height,9/16),x0=Math.round(r.x),y0=Math.round(r.y),W=Math.round(r.width),H=Math.round(r.height),d=new Uint8Array(W*H*4);for(let y=0;y<H;y++)d.set(img.data.subarray(((y+y0)*img.width+x0)*4,((y+y0)*img.width+x0+W)*4),y*W*4);img={width:W,height:H,data:d};writeFileSync(join(saida,nome+'-recorte-9x16.png'),encodePNG(W,H,d))}
 const p=await estimarProfundidade(sessao,(d:Float32Array,dims:number[])=>new ort.Tensor('float32',d,dims),img),g=gradeLeitor(p);
 writeFileSync(join(saida,nome+'.rgba'),img.data);writeFileSync(join(saida,nome+'.depth'),g);
 writeFileSync(join(saida,nome+'.json'),JSON.stringify({width:img.width,height:img.height,depthWidth:72,depthHeight:128}));
 const cinza=new Uint8Array(72*128*4);for(let i=0;i<g.length;i++){cinza[4*i]=cinza[4*i+1]=cinza[4*i+2]=g[i];cinza[4*i+3]=255}writeFileSync(join(saida,nome+'-profundidade-72x128.png'),encodePNG(72,128,cinza));
 console.log(nome,img.width,img.height)}
