// Profundidade no aparelho e "3D a olho nu": decodificação, redimensionamento igual ao Pillow, motor (com sessão de teste),
// formato depth.json do leitor, grade de Criar em 3D, camadas com profundidade real e ida e volta da camada no PDF.
import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {join,dirname} from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';
import {PDFDocument} from 'pdf-lib';import {strToU8,strFromU8,unzlibSync} from 'fflate';
import * as jpeg from 'jpeg-js';
import {decodificarImagem,redimensionarBicubico,orientacaoExif,type Imagem} from './profundidadeImagem.ts';
import {entradaModelo,estimarProfundidade,depthJson,gradeProporcional,tamanhoEntrada,recorteSeguro,MODELO,URLS_MODELO,type Sessao} from './profundidadeMotor.ts';
import {montarCena,desenharQuadro,entradaAutomatica,poseCamada,entradaGiroscopio,preencher} from './olhoNu.ts';
import {encodePNG} from './cenaPng.ts';
import {validateBoundDepth} from './nativeIllustration.ts';
import {lerProfundidade,novoRelevo,validarRelevo} from './relevo3D.ts';
import {appendPortablePdf} from './nativePortableWriter.ts';
import {buildTimelineAttachment,restoreTimeline,verifyTimelineAttachment,timelineResourceExtension} from './nativeTimeline.ts';
import {validate,type Timeline} from './timelineModel.ts';
import {openPortablePublicationSource} from '../extensions/pdf-animado-webext/portablePublication.mjs';
const here=dirname(fileURLToPath(import.meta.url)),fx=(n:string)=>new Uint8Array(readFileSync(join(here,'profundidade-fixtures',n)));
const amostra=(n:string)=>new Uint8Array(readFileSync(join(here,'../artifacts/profundidade-amostras',n)));
const digest=async(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const rgb=(i:Imagem)=>{const o:number[]=[];for(let k=0;k<i.width*i.height;k++)o.push(i.data[4*k],i.data[4*k+1],i.data[4*k+2]);return o};

test('PNG e JPEG viram RGBA; PNG sai idêntico ao que foi gravado',()=>{
 const px=new Uint8Array(5*3*4).map((_,i)=>(i*37)%256);for(let i=3;i<px.length;i+=4)px[i]=i%3?255:90;
 assert.deepEqual(decodificarImagem(encodePNG(5,3,px,{opaque:false})).data,px);
 const op=decodificarImagem(encodePNG(5,3,px));assert.deepEqual(rgb(op),rgb({width:5,height:3,data:px}));
 assert.throws(()=>decodificarImagem(new Uint8Array([0,0,0,0x66,0x74,0x79,0x70])),/JPEG ou PNG/);
});

test('orientação EXIF da foto do celular é aplicada (6 = girar 90° no sentido horário)',()=>{
 const w=8,h=4,px=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;px[i]=x<4?250:5;px[i+1]=y<2?250:5;px[i+2]=0;px[i+3]=255}
 const j=jpeg.encode({data:px,width:w,height:h},100).data as Uint8Array;
 // segmento APP1 Exif (big-endian) com Orientation=6, logo depois do SOI
 const tiff=[0x4d,0x4d,0,42,0,0,0,8,0,1,0x01,0x12,0,3,0,0,0,1,0,6,0,0,0,0,0,0,0,0],app1=[0xff,0xe1,0,2+6+tiff.length,0x45,0x78,0x69,0x66,0,0,...tiff];
 const comExif=new Uint8Array([...j.slice(0,2),...app1,...j.slice(2)]);
 assert.equal(orientacaoExif(comExif),6);assert.equal(orientacaoExif(j),1);
 const d=decodificarImagem(comExif);assert.equal(d.width,4);assert.equal(d.height,8);
 const at=(x:number,y:number)=>[d.data[(y*4+x)*4],d.data[(y*4+x)*4+1]];
 // canto superior esquerdo original (vermelho+verde) vai para o canto superior direito
 assert.ok(at(3,0)[0]>200&&at(3,0)[1]>200);assert.ok(at(0,0)[0]>200&&at(0,0)[1]<60);
});

test('redimensionamento bicúbico é bit a bit igual ao Pillow (ampliar e reduzir)',()=>{
 const ent=decodificarImagem(fx('entrada.png'));
 for(const [n,w,h] of [['pillow-140x112.png',140,112],['pillow-23x17.png',23,17]] as const)assert.deepEqual(rgb(redimensionarBicubico(ent,w,h)),rgb(decodificarImagem(fx(n))),n);
});

test('entrada do modelo: lado menor 518, múltiplos de 14, normalização ImageNet; panorama é recortado',()=>{
 assert.deepEqual(tamanhoEntrada(640,480),{mw:686,mh:518});assert.deepEqual(tamanhoEntrada(3024,4032),{mw:518,mh:686});
 const img=decodificarImagem(fx('entrada.png')),x=entradaModelo(img);assert.deepEqual(x.dims,[1,3,518,672]);
 assert.ok(Math.abs(x.data[0]-((ent0(img)/255-.485)/.229))<.05);
 assert.deepEqual(recorteSeguro({width:3000,height:1000,data:new Uint8Array(0)}),{x:500,y:0,width:2000,height:1000});
 function ent0(i:Imagem){return i.data[0]}
});

const sessaoFalsa=(alvo:(w:number,h:number)=>Float32Array):Sessao=>({async run(feeds){const t=feeds.pixel_values as {dims:number[]};const h=t.dims[2],w=t.dims[3];return {predicted_depth:{data:alvo(w,h),dims:[1,h,w]}}}});
test('motor: saída do modelo vira depth.json aceito pelo leitor e grade aceita por Criar em 3D',async()=>{
 const foto=amostra('gatos-0-foto.jpg'),img=decodificarImagem(foto);
 const s=sessaoFalsa((w,h)=>Float32Array.from({length:w*h},(_,i)=>Math.floor(i/w)/h*5+1));
 const p=await estimarProfundidade(s,(d,dims)=>({d,dims}),img);assert.equal(p.width,686);assert.equal(p.height,518);assert.equal(p.normal[0],0);assert.equal(p.normal[p.normal.length-1],255);
 const v=validateBoundDepth(foto,depthJson(p,sha(foto)),'pdfanimado-resource:'+sha(foto));assert.equal(v.depth.width,72);assert.equal(v.depth.height,128);
 assert.throws(()=>validateBoundDepth(foto,depthJson(p,'0'.repeat(64)),'pdfanimado-resource:'+sha(foto)));
 const g=gradeProporcional(p);assert.equal(g.columns,128);assert.equal(g.rows,97);validarRelevo(novoRelevo(lerProfundidade(JSON.stringify(g))));
 await assert.rejects(estimarProfundidade(sessaoFalsa((w,h)=>new Float32Array(w*h)),(d,dims)=>({d,dims}),img),/plano/);
 assert.equal(MODELO.sha256,sha(new Uint8Array(readFileSync(join(here,'../assets/models/depth-anything-v2-small-4472b736/model_quantized.onnx')))));
 assert.ok(URLS_MODELO.every(u=>u.startsWith('https://')&&/(050833d5868a06d0b9272a7c356e0ac1cfa00b09|4472b7362082ad9968fee890ca0f1e5aca36b93d)/.test(u)));
});

test('3D a olho nu com profundidade real: camadas refazem a foto parada e a frente se mexe mais que o fundo',()=>{
 const img=decodificarImagem(amostra('gatos-0-foto.jpg')),m=decodificarImagem(amostra('gatos-1-profundidade.png')),d=new Uint8Array(m.width*m.height);for(let i=0;i<d.length;i++)d[i]=m.data[4*i];
 const c=montarCena(img,{width:m.width,height:m.height,data:d},{camadas:6,lado:240});assert.equal(c.camadas.length,6);assert.equal(c.width,240);
 // sem deslocamento: compor as camadas devolve a foto (erro médio pequeno)
 const ref=redimensionarBicubico(img,c.width,c.height),out=new Float32Array(c.width*c.height*3);
 for(const k of c.camadas)for(let i=0;i<c.width*c.height;i++){const a=k.rgba[4*i+3]/255;for(let q=0;q<3;q++)out[3*i+q]=k.rgba[4*i+q]*a+out[3*i+q]*(1-a)}
 let err=0;for(let i=0;i<c.width*c.height;i++)for(let q=0;q<3;q++)err+=Math.abs(out[3*i+q]-ref.data[4*i+q]);err/=c.width*c.height*3;assert.ok(err<6,'erro médio '+err);
 const perto=poseCamada(.9,{x:1,y:0}),longe=poseCamada(0,{x:1,y:0});assert.ok(perto.dx>0&&longe.dx<0&&Math.abs(perto.dx)>Math.abs(longe.dx));
 assert.deepEqual(entradaAutomatica('orbita',1234),entradaAutomatica('orbita',1234+6000));
 const q1=desenharQuadro(c,entradaAutomatica('orbita',0)),q2=desenharQuadro(c,entradaAutomatica('orbita',1500));assert.notDeepEqual(q1,q2);assert.deepEqual(q1,desenharQuadro(c,entradaAutomatica('orbita',6000)));
 const g=entradaGiroscopio(0.6,0.9,0.6);assert.equal(g.x,1);assert.equal(g.y,0);
 const cor=new Float32Array([10,20,30,0,0,0]),peso=new Float32Array([1,0]);preencher(cor,peso,2,1);assert.deepEqual([...cor.slice(3)],[10,20,30]);
});

test('camada 3D a olho nu vai para o PDF e volta byte a byte (foto + mapa), e mapa adulterado é recusado',async()=>{
 const foto=amostra('gatos-0-foto.jpg'),mapa=amostra('gatos-1-profundidade.png'),files:Record<string,Uint8Array>={'file:///a/foto.jpg':foto,'file:///a/mapa.png':mapa};
 const t:Timeline=validate({duration:6000,settings:{fps:30,background:'#12334b',aspect:'9:16'},layers:[
  {id:'o',name:'3D a olho nu',text:'',image:'file:///a/foto.jpg',kind:'depth3d',depth3d:{amount:1.2,motion:'aproximar',map:'file:///a/mapa.png'},visible:true,start:0,end:6000,tracks:{opacity:[{time:0,value:0,ease:'linear'},{time:500,value:1,ease:'out'}]}},
  {id:'txt',name:'Texto',text:'Olá',visible:true,start:0,end:6000,tracks:{}}]});
 assert.throws(()=>validate({...t,layers:[{...t.layers[0],depth3d:{...t.layers[0].depth3d!,motion:'pular' as never}}]}),/olho nu/);
 assert.throws(()=>validate({...t,layers:[{...t.layers[1],depth3d:t.layers[0].depth3d}]}),/olho nu/);
 const pack=await buildTimelineAttachment(t,0,1,async u=>files[u],digest);
 const w=pack.timeline.layers[0];assert.equal(w.kind,'DEPTH3D');assert.deepEqual(Object.keys(w.depth3d!).sort(),['amount','mapPath','motion']);assert.equal(pack.assets.length,2);
 const doc=await PDFDocument.create();doc.addPage();const original=await doc.save({useObjectStreams:false});
 const bytes=await appendPortablePdf(original,{pageCount:1,timeline:pack.timeline as any},pack.assets,digest);
 const pub=(await openPortablePublicationSource({size:bytes.length,read:async(a:number,b:number)=>bytes.slice(a,b)},{sha256:digest,inflate:(b:Uint8Array)=>unzlibSync(b),encodeUTF8:strToU8,decodeUTF8:strFromU8}))!;
 assert.deepEqual(bytes.slice(0,original.length),original,'PDF original preservado');
 await verifyTimelineAttachment(pub.manifest.timeline,1,pack,ref=>pub.readResource(ref),digest);
 const local=new Map<string,Uint8Array>();
 const r=await restoreTimeline(pub.manifest.timeline,0,1,ref=>pub.readResource(ref),async(ref,res)=>{const u='file:///cache/'+ref.slice(-64)+'.'+timelineResourceExtension(res.mime);local.set(u,res.bytes);return u},digest);
 const l=r.layers[0];assert.equal(l.kind,'depth3d');assert.equal(l.depth3d!.motion,'aproximar');assert.equal(l.depth3d!.amount,1.2);
 assert.deepEqual(local.get(l.image!),foto);assert.deepEqual(local.get(l.depth3d!.map),mapa);assert.deepEqual(l.tracks,t.layers[0].tracks);
 const ruim=JSON.parse(JSON.stringify(pub.manifest.timeline));ruim.layers[0].depth3d.mapPath=ruim.layers[0].imagePath;
 await assert.rejects(restoreTimeline(ruim,0,1,ref=>pub.readResource(ref),async()=>'file:///x',digest),/corrompido|inválido/);
 const extra=JSON.parse(JSON.stringify(pub.manifest.timeline));extra.layers[1].depth3d=extra.layers[0].depth3d;
 await assert.rejects(restoreTimeline(extra,0,1,ref=>pub.readResource(ref),async()=>'file:///x',digest),/inválida/);
});
