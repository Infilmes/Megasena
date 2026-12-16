// "Foto → objeto 3D com IA": malha em relevo feita do mapa de profundidade neural (Depth Anything V2,
// o mesmo modelo de assets/models/depth-anything-v2-small-4472b736) e da própria foto como textura.
// Puro (sem módulos nativos e sem three): testável com node --test e usado por sceneGeometry.ts.

/** Mapa de profundidade guardado na cena: amostras 0..255 (255 = mais perto), linha a linha, em base64. */
export type Relevo={columns:number;rows:number;samples:string;strength:number;cutout:number;solid:boolean};
export type MalhaRelevo={positions:Float32Array;uvs:Float32Array;indices:Uint32Array;front:number};
export const MAX_RELEVO_LADO=256,MAX_RELEVO_AMOSTRAS=65536;
/** Hash do modelo de profundidade aceito (o mesmo que nativeIllustration.ts confere). */
export const MODELO_PROFUNDIDADE='fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d';
const B64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function base64ParaBytes(s:string):Uint8Array{
 if(typeof s!=='string'||s.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(s))throw Error('Amostras de profundidade inválidas.');
 const pad=s.endsWith('==')?2:s.endsWith('=')?1:0,out=new Uint8Array(s.length/4*3-pad);
 for(let i=0,o=0;i<s.length;i+=4){const v=(B64.indexOf(s[i])<<18)|(B64.indexOf(s[i+1])<<12)|((s[i+2]==='='?0:B64.indexOf(s[i+2]))<<6)|(s[i+3]==='='?0:B64.indexOf(s[i+3]));
  if(o<out.length)out[o++]=(v>>>16)&255;if(o<out.length)out[o++]=(v>>>8)&255;if(o<out.length)out[o++]=v&255}
 return out}
export function bytesParaBase64(b:Uint8Array):string{let s='';for(let i=0;i<b.length;i+=3){const v=(b[i]<<16)|((b[i+1]??0)<<8)|(b[i+2]??0);s+=B64[(v>>>18)&63]+B64[(v>>>12)&63]+(i+1<b.length?B64[(v>>>6)&63]:'=')+(i+2<b.length?B64[v&63]:'=')}return s}
const faixa=(n:unknown,min:number,max:number):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
export function validarRelevo(r:unknown):Relevo{
 const v=r as Relevo;
 if(!v||typeof v!=='object'||!Number.isSafeInteger(v.columns)||!Number.isSafeInteger(v.rows)||v.columns<2||v.rows<2||v.columns>MAX_RELEVO_LADO||v.rows>MAX_RELEVO_LADO||v.columns*v.rows>MAX_RELEVO_AMOSTRAS||!faixa(v.strength,.05,3)||!faixa(v.cutout,0,.9)||typeof v.solid!=='boolean')throw Error('Relevo 3D inválido.');
 const d=base64ParaBytes(v.samples);if(d.length!==v.columns*v.rows)throw Error('Relevo 3D incompleto.');
 let lo=255,hi=0;for(const x of d){if(x<lo)lo=x;if(x>hi)hi=x}if(hi-lo<8)throw Error('Mapa sem profundidade suficiente para criar o objeto.');
 return v}
/**
 * Lê o mapa de profundidade em JSON produzido pela profundidade neural do projeto:
 * {columns,rows,samples} (integrations/invokeai/depth_local.py) ou o par vinculado do leitor
 * (com origin "neural", modelSha256 e imageSha256). Se o JSON traz imageSha256, ele precisa ser o da foto.
 */
export function lerProfundidade(json:string,fotoSha256?:string):{columns:number;rows:number;samples:string}{
 if(typeof json!=='string'||json.length>400000)throw Error('Mapa de profundidade grande demais.');
 let d:any;try{d=JSON.parse(json)}catch{throw Error('Mapa de profundidade ilegível.')}
 if(!d||typeof d!=='object')throw Error('Mapa de profundidade inválido.');
 if(d.origin!==undefined&&d.origin!=='neural')throw Error('O mapa precisa vir da profundidade neural.');
 if(d.modelSha256!==undefined&&d.modelSha256!==MODELO_PROFUNDIDADE)throw Error('Mapa feito por modelo não verificado.');
 if(d.imageSha256!==undefined&&(!fotoSha256||String(d.imageSha256).toLowerCase()!==fotoSha256.toLowerCase()))throw Error('Este mapa de profundidade é de outra imagem.');
 const r=validarRelevo({columns:d.columns,rows:d.rows,samples:d.samples,strength:1,cutout:0,solid:false});
 return {columns:r.columns,rows:r.rows,samples:r.samples}}
/** Valores padrão: relevo de 0,8 unidade, sem recorte, só a frente. */
export function novoRelevo(mapa:{columns:number;rows:number;samples:string},opcoes:Partial<Pick<Relevo,'strength'|'cutout'|'solid'>>={}):Relevo{
 return validarRelevo({...mapa,strength:opcoes.strength??.8,cutout:opcoes.cutout??0,solid:opcoes.solid??false})}
/** Tamanho do plano igual ao objeto imagem: lado maior = 2. */
export function tamanhoPlano(aspect:number){return aspect>=1?{w:2,h:2/aspect}:{w:2*aspect,h:2}}
/**
 * Malha do relevo. Frente: grade da foto, z = (profundidade − recorte) × força, UV da foto.
 * Recorte: amostras mais distantes que o limite saem (fundo removido; fica o objeto da frente).
 * Sólido: verso espelhado mais raso e paredes nas bordas, formando uma peça fechada (imprimível).
 */
export function malhaDeRelevo(rel:Relevo,aspect:number):MalhaRelevo{
 const r=validarRelevo(rel);if(!faixa(aspect,.05,20))throw Error('Proporção inválida.');
 const {columns:c,rows:n}=r,d=base64ParaBytes(r.samples),{w,h}=tamanhoPlano(aspect),cut=r.cutout*255;
 const keep=(i:number)=>d[i]>=cut;
 const pos:number[]=[],uv:number[]=[],idx:number[]=[],map=new Int32Array(c*n).fill(-1);
 const z=(i:number)=>(d[i]/255-r.cutout)*r.strength;
 const vertex=(i:number)=>{if(map[i]<0){const x=i%c,y=(i-x)/c;map[i]=pos.length/3;pos.push((x/(c-1)-.5)*w,(.5-y/(n-1))*h,z(i));uv.push(x/(c-1),1-y/(n-1))}return map[i]};
 for(let y=0;y<n-1;y++)for(let x=0;x<c-1;x++){const a=y*c+x,b=a+c,e=a+1,f=b+1;
  if(keep(a)&&keep(b)&&keep(e))idx.push(vertex(a),vertex(b),vertex(e));
  if(keep(e)&&keep(b)&&keep(f))idx.push(vertex(e),vertex(b),vertex(f))}
 if(!idx.length)throw Error('O recorte removeu o objeto inteiro. Diminua o recorte.');
 const front=idx.length/3;
 if(r.solid){
  const nv=pos.length/3,back=.35;
  for(let v=0;v<nv;v++){pos.push(pos[v*3],pos[v*3+1],-pos[v*3+2]*back-.02*r.strength);uv.push(uv[v*2],uv[v*2+1])}
  const tris=idx.length;for(let t=0;t<tris;t+=3)idx.push(idx[t]+nv,idx[t+2]+nv,idx[t+1]+nv);
  // Bordas: arestas usadas por um só triângulo da frente.
  const count=new Map<string,number>();const key=(a:number,b:number)=>a<b?a+','+b:b+','+a;
  for(let t=0;t<tris;t+=3)for(let k=0;k<3;k++){const kk=key(idx[t+k],idx[t+(k+1)%3]);count.set(kk,(count.get(kk)??0)+1)}
  for(let t=0;t<tris;t+=3)for(let k=0;k<3;k++){const a=idx[t+k],b=idx[t+(k+1)%3];if(count.get(key(a,b))!==1)continue;
   // Parede com vértices próprios (normais nítidas): a→b da frente, b'→a' do verso.
   const base=pos.length/3;for(const v of [a,b,b+nv,a+nv]){pos.push(pos[v*3],pos[v*3+1],pos[v*3+2]);uv.push(uv[v*2],uv[v*2+1])}
   idx.push(base+1,base,base+3,base+1,base+3,base+2)}}
 return {positions:Float32Array.from(pos),uvs:Float32Array.from(uv),indices:Uint32Array.from(idx),front}}
/** Volume com sinal (teorema da divergência): positivo quando as faces apontam para fora. */
export function volumeComSinal(m:MalhaRelevo){let v=0;const p=m.positions;for(let t=0;t<m.indices.length;t+=3){const [a,b,c]=[m.indices[t]*3,m.indices[t+1]*3,m.indices[t+2]*3];v+=(p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])-p[a+1]*(p[b]*p[c+2]-p[b+2]*p[c])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]))/6}return v}
/** Malha fechada: toda aresta aparece exatamente duas vezes, em sentidos opostos. */
export function malhaFechada(m:MalhaRelevo){const p=m.positions,k=(i:number)=>p[i*3].toFixed(5)+','+p[i*3+1].toFixed(5)+','+p[i*3+2].toFixed(5);const dir=new Map<string,number>();for(let t=0;t<m.indices.length;t+=3)for(let j=0;j<3;j++){const e=k(m.indices[t+j])+'>'+k(m.indices[t+(j+1)%3]);dir.set(e,(dir.get(e)??0)+1)}for(const [e,n] of dir){if(n!==1)return false;const [a,b]=e.split('>');if(dir.get(b+'>'+a)!==1)return false}return true}
