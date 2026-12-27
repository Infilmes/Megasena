// Gera os quadros PNG do vídeo do Animar com o desenho em código (quadroAnimar.ts).
// Sem React Native: o aparelho passa as funções de arquivo do expo-file-system e o teste passa as do Node.
// O resultado (lista de quadros) vai para o mesmo trabalhoVideo() que o módulo nativo recebe.
import type {Timeline} from './timelineModel.ts';
import {comporQuadro,imagensDaLinha,planoDoQuadro} from './quadroAnimar.ts';
import {decodificarImagem,caber,type Imagem} from './profundidadeImagem.ts';
import {encodePNG} from './cenaPng.ts';
import {temposDosQuadros} from './videoExportPlano.ts';

export type ArquivosQuadros={ler(uri:string):Promise<Uint8Array>;gravar(indice:number,png:Uint8Array):Promise<string>};
export type ProgressoQuadros=(feito:number,total:number)=>void;

/** Decodifica as imagens das camadas uma vez, já reduzidas ao dobro do tamanho em que aparecem (zoom até 2× sem perder nitidez). */
export async function carregarImagens(t:Timeline,largura:number,altura:number,ler:(uri:string)=>Promise<Uint8Array>){
 const mapa=new Map<string,Imagem>(),lado=Math.ceil(Math.max(largura,altura)*.8*2);
 for(const uri of imagensDaLinha(t)){let img:Imagem;try{img=decodificarImagem(await ler(uri))}catch(e){throw Error('Não consegui abrir uma imagem da animação: '+(e instanceof Error?e.message:String(e)))}mapa.set(uri,caber(img,lado))}
 return mapa;
}

/** Desenha e grava todos os quadros. Quadros iguais ao anterior não são desenhados de novo (reaproveita o arquivo). */
export async function gerarQuadros(t:Timeline,o:{largura:number;altura:number;fps:number;arquivos:ArquivosQuadros;aoProgredir?:ProgressoQuadros;cancelado?:()=>boolean;ceder?:()=>Promise<void>}):Promise<string[]>{
 const {largura,altura,fps,arquivos}=o,imagens=await carregarImagens(t,largura,altura,arquivos.ler),recursos={imagem:(u:string)=>imagens.get(u)};
 const tempos=temposDosQuadros(t.duration,fps),quadros:string[]=[];let anterior='',buf:Uint8Array|undefined,ultimo='';
 for(let i=0;i<tempos.length;i++){
  if(o.cancelado?.())throw Error('Exportação cancelada.');
  const plano=planoDoQuadro(t,tempos[i],largura,altura),chave=JSON.stringify(plano);
  if(chave===anterior&&ultimo){quadros.push(ultimo)}
  else{buf=comporQuadro(plano,recursos,buf);ultimo=await arquivos.gravar(i,encodePNG(largura,altura,buf,{nivel:1}));anterior=chave;quadros.push(ultimo)}
  if(i%5===0||i===tempos.length-1)o.aoProgredir?.(i+1,tempos.length);
  if(o.ceder)await o.ceder();
 }
 return quadros;
}
