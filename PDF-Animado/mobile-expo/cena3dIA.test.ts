import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {fileURLToPath} from 'node:url';
const local=(p:string)=>new Uint8Array(readFileSync(fileURLToPath(new URL(p,import.meta.url).href)));
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';import {MTLLoader} from 'three/addons/loaders/MTLLoader.js';
import {deGaleria,tipoAceito,nomeDaFoto} from './galeriaLogica.ts';
import {malhaDeRelevo,novoRelevo,lerProfundidade,validarRelevo,volumeComSinal,malhaFechada,bytesParaBase64,base64ParaBytes,MODELO_PROFUNDIDADE} from './relevo3D.ts';
import {blankScene,addReliefObject,addSceneObject,editSceneObject,validateScene} from './sceneModel.ts';
import {exportSceneOBJ,objectGeometry} from './sceneGeometry.ts';
import {pacoteOBJ,abrirPacoteOBJ} from './cenaPacote.ts';
import {parseLocalOBJ} from './objMesh.ts';
import {bookScene} from './cenaLivro.ts';
// Mapa sintético 16×12: cúpula no centro (perto = 255) sobre fundo distante (20).
function cupula(c=16,r=12){const b=new Uint8Array(c*r);for(let y=0;y<r;y++)for(let x=0;x<c;x++){const d=Math.hypot((x-(c-1)/2)/(c/2),(y-(r-1)/2)/(r/2));b[y*c+x]=d<.7?Math.round(255*(1-d*d)):20}return {columns:c,rows:r,samples:bytesParaBase64(b)}}

test('galeria: resposta do seletor de fotos vira o mesmo formato dos Arquivos, com recusas claras',()=>{
 assert.deepEqual(deGaleria({canceled:true,assets:null}),{canceled:true,assets:null});
 const ok=deGaleria({canceled:false,assets:[{uri:'file:///var/mobile/x/ABC.jpeg',fileName:'IMG_0001.HEIC',mimeType:'image/jpeg',fileSize:1234,type:'image'}]},['image/png','image/jpeg']);
 assert.equal(ok.canceled,false);assert.deepEqual(ok.assets![0],{uri:'file:///var/mobile/x/ABC.jpeg',name:'IMG_0001.jpg',mimeType:'image/jpeg',size:1234});
 assert.throws(()=>deGaleria({canceled:false,assets:[{uri:'file:///a.heic',mimeType:'image/heic'}]},['image/png','image/jpeg']),/HEIC.*PNG ou JPEG/);
 assert.throws(()=>deGaleria({canceled:false,assets:[{uri:'ph://abc',mimeType:'image/jpeg'}]}),/disponível no aparelho/);
 assert.throws(()=>deGaleria({canceled:false,assets:[{uri:'file:///v.mp4',type:'video',mimeType:'video/mp4'}]}),/vídeos/);
 assert.throws(()=>deGaleria({canceled:false,assets:[{uri:'file:///a.jpg',mimeType:'image/jpeg',fileSize:70*1024*1024}]}),/limite/);
 assert.equal(deGaleria({canceled:false,assets:[{uri:'file:///data/user/0/cache/ImagePicker/x.webp'}]},'image/*').assets![0].mimeType,'image/webp');
 assert.ok(tipoAceito('image/*','image/png'));assert.ok(!tipoAceito(['image/png'],'image/jpeg'));
 assert.equal(nomeDaFoto({uri:'file:///x'},'image/png',Date.UTC(2026,11,16,10,5,7)),'Foto 2026-12-16 10-05-07.png');
});

test('relevo com IA: frente com UV da foto, recorte tira o fundo, peça sólida fecha e aponta para fora',()=>{
 const mapa=cupula();assert.deepEqual(base64ParaBytes(mapa.samples).length,192);
 const frente=malhaDeRelevo(novoRelevo(mapa),4/3);assert.equal(frente.positions.length/3,192);assert.equal(frente.indices.length/3,15*11*2);
 for(let i=0;i<frente.uvs.length;i++)assert.ok(frente.uvs[i]>=0&&frente.uvs[i]<=1);
 const xs=[...frente.positions].filter((_,i)=>i%3===0),ys=[...frente.positions].filter((_,i)=>i%3===1),zs=[...frente.positions].filter((_,i)=>i%3===2);
 assert.ok(Math.abs(Math.max(...xs)-1)<1e-6&&Math.abs(Math.max(...ys)-.75)<1e-6,'plano 2×1,5 na proporção 4:3');assert.ok(Math.max(...zs)>.7&&Math.min(...zs)<.1,'o centro (perto) sai da tela');
 const recortada=malhaDeRelevo(novoRelevo(mapa,{cutout:.3}),4/3);assert.ok(recortada.front<frente.front/2&&recortada.front>10,'fundo removido, objeto mantido');
 assert.ok(!malhaFechada(recortada));
 const solida=malhaDeRelevo(novoRelevo(mapa,{cutout:.3,solid:true}),4/3);assert.ok(malhaFechada(solida),'peça fechada');assert.ok(volumeComSinal(solida)>0,'normais para fora');
 const cheia=malhaDeRelevo(novoRelevo(mapa,{solid:true}),1);assert.ok(malhaFechada(cheia)&&volumeComSinal(cheia)>0);
 const baixo=base64ParaBytes(mapa.samples).map(v=>Math.round(v*.8));assert.throws(()=>malhaDeRelevo(novoRelevo({...mapa,samples:bytesParaBase64(baixo)},{cutout:.9}),1),/recorte removeu/);
 assert.throws(()=>validarRelevo({...mapa,samples:bytesParaBase64(new Uint8Array(192).fill(9)),strength:1,cutout:0,solid:false}),/profundidade suficiente/);
});

test('mapa de profundidade: aceita o formato do depth_local.py e o par vinculado só se for desta foto',()=>{
 const m=cupula(),foto='a'.repeat(64);
 assert.deepEqual(lerProfundidade(JSON.stringify(m)),m);
 assert.deepEqual(lerProfundidade(JSON.stringify({...m,origin:'neural',modelSha256:MODELO_PROFUNDIDADE,imageSha256:foto}),foto),m);
 assert.throws(()=>lerProfundidade(JSON.stringify({...m,imageSha256:'b'.repeat(64)}),foto),/outra imagem/);
 assert.throws(()=>lerProfundidade(JSON.stringify({...m,modelSha256:'c'.repeat(64)}),foto),/não verificado/);
 assert.throws(()=>lerProfundidade(JSON.stringify({...m,origin:'editorial'})),/neural/);
 assert.throws(()=>lerProfundidade(JSON.stringify({...m,samples:m.samples.slice(4)})),/incompleto/);
});

test('cena: objeto 3D com IA salva/abre em JSON, vira geometria com UV e sai no OBJ com map_Kd',()=>{
 let s=addReliefObject(blankScene(),'ia-1','IA: gato','file:///docs/cena-texturas/x1.jpg',4/3,novoRelevo(cupula(),{solid:true}));
 s=validateScene(JSON.parse(JSON.stringify(s)));const o=s.objects[0];assert.equal(o.shape,'relief');
 const g=objectGeometry(o,'detailed')!;assert.equal(g.getAttribute('uv').count,g.getAttribute('position').count);g.dispose();
 assert.throws(()=>validateScene({...s,objects:[{...o,relief:undefined}]}),/Relevo/);
 assert.throws(()=>validateScene({...s,objects:[{...o,shape:'cube'}]}),/Proporção|Relevo/);
 const out=exportSceneOBJ(s,'ia.mtl',{texturas:()=>'textura-1.jpg'});
 assert.deepEqual(out.textures,[{uri:'file:///docs/cena-texturas/x1.jpg',file:'textura-1.jpg'}]);
 assert.ok(out.mtl.includes('newmtl object_1_tex\nKd 1 1 1')&&out.mtl.includes('map_Kd textura-1.jpg'));
 assert.equal(out.obj.match(/^vt /gm)!.length,out.obj.match(/^v /gm)!.length);assert.ok(/^f \d+\/\d+\/\d+ /m.test(out.obj));
 // sem pacote (compatível com o OBJ antigo): continua sem map_Kd
 assert.ok(!exportSceneOBJ(s,'ia.mtl').mtl.includes('map_Kd'));
 parseLocalOBJ(out.obj);
});

test('pacote .zip: livro com capa/contracapa só nas faces certas, imagens reais dentro, abre em leitor OBJ/MTL independente',async()=>{
 let s=bookScene();s=addSceneObject(s,'cubo-rep','cube');s=editSceneObject(s,'cubo-rep',{texture:{uri:'bundle:logo',face:'all',repeat:2},position:[4,0,0]});
 const lidas:string[]=[];const ler=async(uri:string)=>{lidas.push(uri);return local({'bundle:capa':'./assets/cena-capa.jpg','bundle:contracapa':'./assets/cena-contracapa.jpg','bundle:logo':'./assets/cena-logo.png'}[uri]!)};
 const {zip,arquivos,texturas}=await pacoteOBJ(s,'livro-teste',ler);
 assert.deepEqual(arquivos.sort(),['capa.jpg','contracapa.jpg','livro-teste.mtl','livro-teste.obj','logo.png']);assert.equal(texturas,3);
 const back=abrirPacoteOBJ(zip);assert.deepEqual(back.mapas.sort(),['capa.jpg','contracapa.jpg','logo.png']);
 assert.deepEqual(back.arquivos['capa.jpg'],local('./assets/cena-capa.jpg'));
 // leitor independente (three OBJLoader + MTLLoader)
 const mtl=new MTLLoader().parse(back.mtl,'');const info=mtl.materialsInfo as Record<string,{map_kd?:string}>;
 const comMapa=Object.entries(info).filter(([,v])=>v.map_kd).map(([k,v])=>k+'='+v.map_kd);
 assert.ok(comMapa.some(x=>x.endsWith('=capa.jpg'))&&comMapa.some(x=>x.endsWith('=contracapa.jpg'))&&comMapa.some(x=>x.endsWith('=logo.png')));
 const grupo=new OBJLoader().parse(back.obj);let tri=0,comUV=0;grupo.traverse((m:any)=>{if(m.isMesh){tri+=m.geometry.getAttribute('position').count/3;if(m.geometry.getAttribute('uv'))comUV++}});
 assert.ok(tri>100&&comUV>0);
 // capa: só a face da frente (+Z) usa o material com mapa; as outras 5 faces ficam com a cor
 const capaObj=back.obj.split(/^o /m).find(b=>b.includes('_tex')&&b.split('\n').filter(l=>l.startsWith('f ')).length===12)!;assert.ok(capaObj,'caixa com 12 triângulos e textura');
 const usos=capaObj.split('\n').filter(l=>l.startsWith('usemtl'));assert.ok(usos.length>=2,'faces sem mapa e com mapa separadas');
 // repetição 2× no cubo do logo: UV vai até 2
 const vts=back.obj.split('\n').filter(l=>l.startsWith('vt ')).flatMap(l=>l.split(' ').slice(1).map(Number));assert.equal(Math.max(...vts),2);
 await assert.rejects(pacoteOBJ(s,'x',async()=>new Uint8Array([1,2,3])),/PNG ou JPEG/);
 await assert.rejects(pacoteOBJ(s,'../x',ler),/inválido/);
});
