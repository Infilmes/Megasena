import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {crc32 as zlibCrc32,inflateSync} from 'node:zlib';
import * as T from 'three';
import {PNG} from 'pngjs';
import {bookScene,COVER_ASPECT} from './cenaLivro.ts';
import {validateScene,addTextObject,addImageObject,removeSceneObject,editSceneObject,effectivelyVisible,hierarchyOrder,hierarchyDepth,blankScene,addSceneObject,cameraPosition} from './sceneModel.ts';
import {objectGeometry,worldMatrix,texturedFaces,exportSceneOBJ,printableText,sceneFont} from './sceneGeometry.ts';
import {frameScene} from './sceneFraming.ts';
import {orbitDrag,pinchZoom,panDrag,pickObject,selectionAxes,projectPoint,isTap,span,middle} from './cenaGestos.ts';
import {encodePNG,crc32,captureSize,orbitFrames,frameName,downsample2x} from './cenaPng.ts';
import {imageSize} from './cenaImagem.ts';
import {contourCommands} from './cenaFonteGerar.ts';

test('cena padrão do livro vira itens reais da hierarquia, com capa e contracapa originais',()=>{
 const s=bookScene();const names=hierarchyOrder(s).map(o=>o.name);
 assert.deepEqual(names,['Livro 3D','Capa','Contracapa','Páginas','Lombada','Logo (P)','Pedestal']);
 assert.equal(s.lighting.mainVisible,true);assert.equal(s.lighting.rimVisible,true);assert.equal(s.lighting.cameraName,'Câmera 1');
 const capa=s.objects.find(o=>o.name==='Capa')!,contra=s.objects.find(o=>o.name==='Contracapa')!;
 assert.deepEqual(capa.texture,{uri:'bundle:capa',face:'front'});assert.deepEqual(contra.texture,{uri:'bundle:contracapa',face:'back'});
 assert.deepEqual(texturedFaces(capa.shape,'front'),[4]);assert.deepEqual(texturedFaces(contra.shape,'back'),[5]);assert.equal(texturedFaces('sphere','front'),'all');
 assert.equal(hierarchyDepth(s,capa),1);assert.equal(hierarchyDepth(s,s.objects[0]),0);
 // proporção da capa respeitada no mundo
 const g=objectGeometry(capa,s.detail)!;g.computeBoundingBox();const b=g.boundingBox!.clone().applyMatrix4(worldMatrix(s,capa)).getSize(new T.Vector3());g.dispose();
 assert.ok(Math.abs(b.y-2)<1e-6);assert.ok(b.x>1.25&&b.x<1.45,'largura girada perto de '+2*COVER_ASPECT);
 // livro apoiado no pedestal
 const ped=s.objects.find(o=>o.name==='Pedestal')!,pg=objectGeometry(ped,s.detail)!;pg.computeBoundingBox();const top=pg.boundingBox!.clone().applyMatrix4(worldMatrix(s,ped)).max.y;pg.dispose();
 const pages=s.objects.find(o=>o.name==='Lombada')!,lg=objectGeometry(pages,s.detail)!;lg.computeBoundingBox();const bottom=lg.boundingBox!.clone().applyMatrix4(worldMatrix(s,pages)).min.y;lg.dispose();
 assert.ok(Math.abs(top-bottom)<1e-6);
 assert.deepEqual(validateScene(JSON.parse(JSON.stringify(s))),s);
});

test('agrupador: ocultar o livro oculta capa/páginas; excluir o livro exclui os filhos; OBJ aplica a transformação do pai',()=>{
 let s=bookScene();const book=s.objects[0].id;
 const out=exportSceneOBJ(s,'livro.mtl');assert.equal(out.obj.match(/^o /gm)?.length,6);
 s=editSceneObject(s,book,{rotation:[0,90,0]});const capa=s.objects.find(o=>o.name==='Capa')!;
 const turned=exportSceneOBJ(s,'livro.mtl').obj;assert.notEqual(turned,out.obj);
 const p=new T.Vector3().setFromMatrixPosition(worldMatrix(s,capa));assert.ok(p.x>.1&&Math.abs(p.z)<1e-6,'capa girou com o livro');
 const hidden=editSceneObject(s,book,{visible:false});assert.equal(effectivelyVisible(hidden,capa),false);assert.equal(exportSceneOBJ(hidden,'livro.mtl').obj.match(/^o /gm)?.length,2);
 const removed=removeSceneObject(s,book);assert.deepEqual(removed.objects.map(o=>o.name),['Logo (P)','Pedestal']);
 assert.throws(()=>validateScene({...s,objects:[...s.objects,{...capa,id:'x',parent:'nao-existe'}]}));
 assert.throws(()=>validateScene({...s,objects:s.objects.map(o=>o.id===capa.id?{...o,parent:s.objects.find(x=>x.name==='Pedestal')!.id}:o)}),'pai precisa ser agrupador');
 const framed=frameScene(bookScene(),9/16,book);assert.ok(framed.camera.distance>2&&framed.camera.distance<40);
});

test('texto 3D usa a fonte embutida com acentos do português e gera malha extrudada real',()=>{
 let s=addTextObject(blankScene(),'t1','Ação Ótima');const o=s.objects[0];assert.equal(o.shape,'text');
 const g=objectGeometry(o,'detailed')!,h=objectGeometry(o,'fast')!;g.computeBoundingBox();const size=g.boundingBox!.getSize(new T.Vector3());
 assert.ok(g.getAttribute('position').count>h.getAttribute('position').count);assert.ok(size.x>3&&size.y>.4&&size.z>.15,'texto largo, alto e com profundidade');g.dispose();h.dispose();
 for(const ch of 'ãçõéêíóúÁÉÍÓÚâô')assert.ok(sceneFont().data.glyphs[ch],'glifo '+ch);
 assert.equal(printableText('ĉ€'),'c€');assert.equal(printableText('漢'),'?');
 const shapes=sceneFont().generateShapes('o',1);assert.equal(shapes.length,1);assert.equal(shapes[0].holes.length,1,'letra o tem furo');
 assert.throws(()=>addTextObject(blankScene(),'t2',''));assert.throws(()=>addTextObject(blankScene(),'t3','x'.repeat(61)));assert.throws(()=>addTextObject(blankScene(),'t4','a\nb'));
 s=editSceneObject(s,'t1',{text:'Novo'});assert.equal(s.objects[0].text,'Novo');
 // contorno só com pontos fora da curva fecha no ponto de partida
 const cmd=contourCommands([{x:0,y:10,on:false},{x:10,y:0,on:false},{x:0,y:-10,on:false},{x:-10,y:0,on:false}]);assert.deepEqual(cmd.slice(0,3),['m','-5','5']);assert.deepEqual(cmd.slice(-5),['q','-5','5','-10','0']);
});

test('imagem e mapa de textura: plano com proporção da imagem, só arquivos locais PNG/JPEG',()=>{
 let s=addImageObject(blankScene(),'img','Foto','file:///var/mobile/Documents/cena-texturas/a.jpg',2);
 const g=objectGeometry(s.objects[0],'fast')!;g.computeBoundingBox();const size=g.boundingBox!.getSize(new T.Vector3());g.dispose();assert.equal(size.x/size.y,2);
 assert.throws(()=>addImageObject(blankScene(),'i2','x','https://exemplo.com/a.png',1));assert.throws(()=>addImageObject(blankScene(),'i3','x','file:///a/../b.png',1));assert.throws(()=>addImageObject(blankScene(),'i4','x','file:///a/b.gif',1));
 s=addSceneObject(s,'esfera','sphere');s=editSceneObject(s,'esfera',{texture:{uri:'bundle:capa',face:'all',repeat:2}});assert.equal(s.objects[1].texture?.repeat,2);
 s=editSceneObject(s,'esfera',{texture:undefined});assert.equal('texture' in s.objects[1],false,'remover textura');
 assert.throws(()=>editSceneObject(s,'esfera',{texture:{uri:'bundle:outra',face:'all'}}));
 assert.deepEqual(imageSize(new Uint8Array(readFileSync('assets/cena-capa.jpg'))),{width:660,height:992,mime:'image/jpeg'});
 assert.deepEqual(imageSize(new Uint8Array(readFileSync('assets/cena-logo.png'))),{width:512,height:512,mime:'image/png'});
 assert.throws(()=>imageSize(new Uint8Array([1,2,3,4,5])));
});

test('gestos: arrastar gira, pinça aproxima com limites, dois dedos movem o alvo junto com os dedos',()=>{
 const v={azimuth:0,elevation:10,distance:8,target:[0,0,0] as [number,number,number]};
 const o=orbitDrag(v,100,0,400,700);assert.equal(o.azimuth,-45);assert.equal(o.elevation,10);assert.equal(orbitDrag(v,0,-1000,400,700).elevation,-80);
 assert.equal(orbitDrag({...v,azimuth:170},-80,0,400,700).azimuth,-154);
 assert.equal(pinchZoom(v,8,100,200).distance,4);assert.equal(pinchZoom(v,8,100,10).distance,40);assert.equal(pinchZoom(v,8,100,1000).distance,2);
 const p=panDrag(v,50,-30,400,700),before=projectPoint(p,[0,0,0],400,700)!,center=projectPoint(v,[0,0,0],400,700)!;
 assert.ok(Math.abs(before.x-center.x-50)<.5&&Math.abs(before.y-center.y+30)<.5,'ponto sob os dedos acompanha o movimento');
 assert.ok(isTap(120,3,4));assert.equal(isTap(600,0,0),false);assert.equal(isTap(100,20,0),false);
 assert.equal(span({x:0,y:0},{x:3,y:4}),5);assert.deepEqual(middle({x:0,y:0},{x:2,y:4}),{x:1,y:2});
 assert.deepEqual(validateScene({...blankScene(),camera:p}).camera,p);
});

test('seleção por toque acerta a malha real e eixos X/Y/Z aparecem no objeto selecionado',()=>{
 const s=validateScene({...bookScene(),camera:{azimuth:0,elevation:0,distance:7,target:[0,0,0]}}),w=360,h=330;
 const center=projectPoint(s.camera,[0,0,.5],w,h)!;assert.equal(pickObject(s,center.x,center.y,w,h),s.objects.find(o=>o.name==='Capa')!.id);
 assert.equal(pickObject(s,2,2,w,h),null);
 const pedestal=s.objects.find(o=>o.name==='Pedestal')!,pp=projectPoint(s.camera,[0,-1.15,1.25],w,h)!;assert.equal(pickObject(s,pp.x,pp.y,w,h),pedestal.id);
 const hidden=editSceneObject(s,s.objects[0].id,{visible:false});assert.notEqual(pickObject(hidden,center.x,center.y,w,h),s.objects.find(o=>o.name==='Capa')!.id);
 const a=selectionAxes(s,pedestal.id)!;assert.deepEqual(a.origin,[0,-1.2,0]);assert.ok(a.x[0]>a.origin[0]&&a.y[1]>a.origin[1]&&a.z[2]>a.origin[2]);
 const book=selectionAxes(s,s.objects[0].id)!;assert.ok(Math.hypot(book.y[0]-book.origin[0],book.y[1]-book.origin[1],book.y[2]-book.origin[2])>1,'eixos do grupo cobrem o livro');
 assert.equal(selectionAxes(hidden,s.objects[0].id),null);
 const xEnd=projectPoint(s.camera,a.x,w,h)!,oEnd=projectPoint(s.camera,a.origin,w,h)!;assert.ok(xEnd.x>oEnd.x,'X aponta para a direita na vista frontal');
 const behind=cameraPosition(s.camera);assert.equal(projectPoint(s.camera,[behind[0],behind[1],behind[2]+5],w,h),null);
});

test('captura PNG: arquivo válido lido por decodificador independente, com reamostragem 2x',()=>{
 const w=5,h=3,px=new Uint8Array(w*h*4);for(let i=0;i<w*h;i++){px[i*4]=i*10;px[i*4+1]=255-i;px[i*4+2]=i*3;px[i*4+3]=255}
 const png=encodePNG(w,h,px),decoded=PNG.sync.read(Buffer.from(png));assert.equal(decoded.width,w);assert.equal(decoded.height,h);assert.deepEqual(new Uint8Array(decoded.data),px);
 const alpha=encodePNG(w,h,px.map((v,i)=>i%4===3?128:v),{opaque:false});assert.equal(PNG.sync.read(Buffer.from(alpha)).data[3],128);
 const bgra=encodePNG(1,1,new Uint8Array([1,2,3,255]),{bgra:true});assert.deepEqual([...PNG.sync.read(Buffer.from(bgra)).data],[3,2,1,255]);
 const data=new Uint8Array([1,2,3,4,5,6,7,8,9]);assert.equal(crc32(data),zlibCrc32(Buffer.from(data)));
 const idatLen=new DataView(png.buffer).getUint32(33);assert.equal(inflateSync(Buffer.from(png.subarray(41,41+idatLen))).length,(w*3+1)*h);
 assert.throws(()=>encodePNG(2,2,new Uint8Array(3)));assert.throws(()=>encodePNG(0,2,new Uint8Array(0)));
 const big=new Uint8Array(4*4*4).fill(0);for(let i=0;i<4;i++)big.set([200,100,40,255],i*4);const small=downsample2x(4,4,big);assert.deepEqual([...small.subarray(0,4)],[100,50,20,128]);assert.equal(small.length,2*2*4);
 assert.deepEqual(captureSize(360,330,1920),{width:1920,height:1760});assert.deepEqual(captureSize(330,660,1000),{width:500,height:1000});assert.throws(()=>captureSize(0,1,10));
});

test('órbita 360° em quadros: volta completa sem repetir o primeiro quadro, nomes ordenados',()=>{
 const v=bookScene().camera,frames=orbitFrames(v,36);assert.equal(frames.length,36);
 const steps=frames.slice(1).map((f,i)=>((f.azimuth-frames[i].azimuth)%360+360)%360);assert.ok(steps.every(d=>Math.abs(d-10)<1e-9));
 assert.ok(frames.every(f=>validateScene({...bookScene(),camera:f})));assert.equal(new Set(frames.map(f=>f.azimuth.toFixed(6))).size,36);
 assert.equal(frameName(0),'quadro-001.png');assert.equal(frameName(35),'quadro-036.png');assert.throws(()=>orbitFrames(v,1));
});
