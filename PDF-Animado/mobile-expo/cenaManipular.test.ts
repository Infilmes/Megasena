import test from 'node:test';import assert from 'node:assert/strict';
import * as T from 'three';
import {readFileSync} from 'node:fs';import {dirname,join} from 'node:path';import {fileURLToPath} from 'node:url';
const raiz=dirname(fileURLToPath(import.meta.url));
import {bookScene} from './cenaLivro.ts';
import {blankScene,addSceneObject,editSceneObject,validateScene,type SceneDraft} from './sceneModel.ts';
import {worldMatrix} from './sceneGeometry.ts';
import {projectPoint} from './cenaGestos.ts';
import {moverArrasto,rotacionarArrasto,escalarArrasto,aplicarFerramenta,objetoInteiro} from './cenaManipular.ts';
import {historicoVazio,registrar,desfazer} from './cenaHistorico.ts';
import {entregarPedido,retirarPedido} from './studioHandoff.ts';
const W=360,H=330;
const onde=(s:SceneDraft,id:string)=>new T.Vector3().setFromMatrixPosition(worldMatrix(s,s.objects.find(o=>o.id===id)!)).toArray() as [number,number,number];

test('Mover: o objeto acompanha o dedo na tela (arrastar 60 px para a direita leva a projeção 60 px para a direita)',()=>{
 const s=addSceneObject(blankScene(),'c1','cube');const o=s.objects[0];
 const antes=projectPoint(s.camera,onde(s,'c1'),W,H)!;
 const s2=editSceneObject(s,'c1',{position:moverArrasto(s,o,60,-30,W,H)});
 const depois=projectPoint(s2.camera,onde(s2,'c1'),W,H)!;
 assert.ok(Math.abs(depois.x-antes.x-60)<1.5,'x '+(depois.x-antes.x));assert.ok(Math.abs(depois.y-antes.y+30)<1.5,'y '+(depois.y-antes.y));
});
test('Mover dentro de grupo (Capa do Livro 3D): a peça vai para onde o dedo foi, sem saltar',()=>{
 const s=bookScene();const capa=s.objects.find(o=>o.name==='Capa')!;
 const antes=projectPoint(s.camera,onde(s,capa.id),W,H)!;
 const s2=editSceneObject(s,capa.id,{position:moverArrasto(s,capa,-40,0,W,H)});
 const depois=projectPoint(s2.camera,onde(s2,capa.id),W,H)!;
 assert.ok(Math.abs(depois.x-antes.x+40)<2);assert.ok(Math.abs(depois.y-antes.y)<2);
});
test('Rotacionar e Escalar por arrasto respeitam os limites da cena',()=>{
 const o=addSceneObject(blankScene(),'c1','cube').objects[0];
 assert.deepEqual(rotacionarArrasto(o,W/2,0,W,H),[0,90,0]);
 assert.deepEqual(rotacionarArrasto({...o,rotation:[0,170,0]},W/2,0,W,H),[0,-100,0]);
 const maior=escalarArrasto(o,0,-H/2,W,H);assert.ok(maior[0]>2.5&&maior[0]===maior[1]&&maior[1]===maior[2]);
 assert.deepEqual(escalarArrasto({...o,scale:[9,9,9]},W*3,0,W,H),[10,10,10]);
 assert.equal(aplicarFerramenta('selecionar',blankScene(),o,10,10,W,H),null);
 const s=validateScene(editSceneObject(addSceneObject(blankScene(),'c1','cube'),'c1',aplicarFerramenta('escalar',blankScene(),o,30,0,W,H)!));assert.ok(s.objects[0].scale[0]>1);
});
test('Gesto inteiro de mover vira um só passo de desfazer',()=>{
 let s=addSceneObject(blankScene(),'c1','cube');const inicio=s;let h=historicoVazio<SceneDraft>();
 for(let i=1;i<=10;i++){const o=s.objects[0];const n=editSceneObject(s,'c1',{position:moverArrasto(s,o,5,0,W,H)});h=registrar(h,s,'gesto:mover:c1:1',1000+i*16);s=n}
 assert.equal(h.passado.length,1);const r=desfazer(h,s)!;assert.deepEqual(r.estado,inicio);
});
test('Modo objeto: tocar na Capa escolhe o Livro 3D inteiro',()=>{
 const s=bookScene();const capa=s.objects.find(o=>o.name==='Capa')!;const livro=s.objects.find(o=>o.name==='Livro 3D')!;
 assert.equal(objetoInteiro(s,capa.id),livro.id);assert.equal(objetoInteiro(s,livro.id),livro.id);
});
test('Renderização Rápida/Realista fica salva na cena e é validada',()=>{
 const s=validateScene({...bookScene(),render:'realistic'});assert.equal(JSON.parse(JSON.stringify(s)).render,'realistic');
 assert.equal(validateScene(blankScene()).render,undefined);
 assert.throws(()=>validateScene({...blankScene(),render:'ultra' as never}));
});
test('Pedido digitado no Estúdio para 3D chega à tela uma vez (retirarPedido spatial) e a tela o consome',()=>{
 entregarPedido('spatial','macarrão escorrendo da tela');assert.equal(retirarPedido('spatial'),'macarrão escorrendo da tela');assert.equal(retirarPedido('spatial'),null);
 const fonte=readFileSync(join(raiz,'SceneStudio.tsx'),'utf8');assert.match(fonte,/retirarPedido\('spatial'\)/);
});
test('Tela Criar em 3D mantém os testID usados nos roteiros e tem sino, ferramentas e renderização',()=>{
 const fonte=readFileSync(join(raiz,'SceneStudio.tsx'),'utf8');
 for(const id of ["'aba-3d-'","'abrir-telao'","3d-avisos","3d-ferramenta-","3d-render-rapida","3d-render-realista","3d-exportar"])assert.ok(fonte.includes(id),id);
 for(const t of ['Viewport 3D','Adicionar objeto','Criar grupo com este objeto','Iniciar órbita 360°','Gravar órbita 360°','Interromper gravação','Mirar no centro','Capa do livro'])assert.ok(fonte.includes(t),t);
});
