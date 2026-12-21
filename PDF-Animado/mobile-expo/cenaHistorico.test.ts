import test from 'node:test';import assert from 'node:assert/strict';
import {historicoVazio,registrar,desfazer,refazer,LIMITE_HISTORICO} from './cenaHistorico.ts';
import {blankScene,addSceneObject,editSceneObject,removeSceneObject,groupSceneObjects,setSceneParent,ungroupSceneObject,validateScene,lightDirection,worldMatrix,type SceneDraft} from './sceneModel.ts';

test('desfazer e refazer percorrem as ações na ordem certa',()=>{let h=historicoVazio<number>();h=registrar(h,0,undefined,0);h=registrar(h,1,undefined,10);let atual=2;
 const a=desfazer(h,atual)!;assert.equal(a.estado,1);const b=desfazer(a.historico,a.estado)!;assert.equal(b.estado,0);assert.equal(desfazer(b.historico,b.estado),null);
 const c=refazer(b.historico,b.estado)!;assert.equal(c.estado,1);const d=refazer(c.historico,c.estado)!;assert.equal(d.estado,2);assert.equal(refazer(d.historico,d.estado),null);
 // nova ação depois de desfazer apaga o futuro
 const e=registrar(a.historico,a.estado,undefined,99);assert.equal(e.futuro.length,0);atual=9;void atual});

test('arrastar um controle vira um único passo; chaves diferentes ou pausa longa separam',()=>{let h=historicoVazio<number>();
 h=registrar(h,0,'luz',0);h=registrar(h,1,'luz',100);h=registrar(h,2,'luz',500);assert.equal(h.passado.length,1);assert.equal(desfazer(h,3)!.estado,0);
 h=registrar(h,3,'cor',600);assert.equal(h.passado.length,2);h=registrar(h,4,'cor',5000);assert.equal(h.passado.length,3)});

test('histórico tem limite e guarda os mais recentes',()=>{let h=historicoVazio<number>();for(let i=0;i<LIMITE_HISTORICO+20;i++)h=registrar(h,i,undefined,i*1000);assert.equal(h.passado.length,LIMITE_HISTORICO);assert.equal(h.passado.at(-1),LIMITE_HISTORICO+19)});

test('desfazer/refazer cobre objetos, material, iluminação, câmera e hierarquia da cena',()=>{let h=historicoVazio<SceneDraft>();let s=blankScene();
 const faz=(next:SceneDraft,chave?:string,t=0)=>{h=registrar(h,s,chave,t);s=next};
 faz(addSceneObject(s,'a','cube'),undefined,0);faz(addSceneObject(s,'b','sphere'),undefined,1000);
 faz(editSceneObject(s,'a',{color:'#ff0000',metalness:.7,roughness:.2,emissive:.5}),undefined,2000);
 faz(validateScene({...s,lighting:{...s.lighting,mainColor:'#ffaa00',mainAzimuth:120,mainElevation:30,rimColor:'#0000ff'}}),undefined,3000);
 faz(validateScene({...s,camera:{...s.camera,distance:12,target:[1,0,0]}}),undefined,4000);
 faz(groupSceneObjects(s,'g',['a','b'],'Grupo 1'),undefined,5000);faz(editSceneObject(s,'a',{name:'Caixa',visible:false}),undefined,6000);faz(removeSceneObject(s,'g'),undefined,7000);
 assert.equal(s.objects.length,0);
 const passos:SceneDraft[]=[];let atual=s;for(;;){const r=desfazer(h,atual);if(!r)break;h=r.historico;atual=r.estado;passos.push(atual)}
 assert.equal(passos[0].objects.length,3);assert.equal(passos[1].objects.find(o=>o.id==='a')!.name,'cube');assert.equal(passos[2].objects.length,2);assert.equal(passos[3].camera.distance,7);assert.equal(passos[4].lighting.mainColor,undefined);assert.equal(passos[5].objects[0].color,'#33d6ba');assert.equal(atual.objects.length,0);
 for(;;){const r=refazer(h,atual);if(!r)break;h=r.historico;atual=r.estado}assert.equal(atual,s)});

test('agrupar, mover para grupo, desagrupar e bloquear ciclos',()=>{let s=addSceneObject(addSceneObject(addSceneObject(blankScene(),'a','cube'),'b','cone'),'c','plane');
 s=groupSceneObjects(s,'g',['a','b'],'Grupo');assert.equal(s.objects.find(o=>o.id==='a')!.parent,'g');assert.equal(s.objects.find(o=>o.id==='g')!.shape,'group');
 s=setSceneParent(s,'c','g');assert.equal(s.objects.find(o=>o.id==='c')!.parent,'g');s=setSceneParent(s,'c',undefined);assert.equal(s.objects.find(o=>o.id==='c')!.parent,undefined);
 s=groupSceneObjects(s,'h',['g'],'Externo');assert.throws(()=>setSceneParent(s,'h','g'));assert.throws(()=>setSceneParent(s,'a','c'));
 s=ungroupSceneObject(s,'h');assert.equal(s.objects.some(o=>o.id==='h'),false);assert.equal(s.objects.find(o=>o.id==='g')!.parent,undefined);assert.equal(s.objects.length,4);
 assert.throws(()=>groupSceneObjects(s,'z',[],'Vazio'))});

test('cor e direção das luzes são validadas e salvas no JSON da cena',()=>{const s=validateScene({...blankScene(),lighting:{ambient:.5,directional:2,mainColor:'#ffeedd',mainAzimuth:90,mainElevation:0,rimColor:'#112233',rimAzimuth:-120,rimElevation:40,ambientColor:'#ffffff'}});
 const volta=validateScene(JSON.parse(JSON.stringify(s)));assert.deepEqual(volta.lighting,s.lighting);const d=lightDirection(90,0,10);assert.ok(Math.abs(d[0]-10)<1e-9&&Math.abs(d[1])<1e-9&&Math.abs(d[2])<1e-9);
 assert.throws(()=>validateScene({...blankScene(),lighting:{ambient:.5,directional:2,mainColor:'vermelho'}}));assert.throws(()=>validateScene({...blankScene(),lighting:{ambient:.5,directional:2,mainElevation:120}}));
 assert.throws(()=>editSceneObject(addSceneObject(blankScene(),'a','cube'),'a',{emissive:3}))});

const perto=(a:number[],b:number[],tol=1e-4)=>a.every((x,i)=>Math.abs(x-b[i])<=tol);
const mundo=(s:SceneDraft,id:string)=>worldMatrix(s,id).elements;
test('colocar, tirar do grupo e desagrupar não muda o lugar do objeto na tela (grupo movido, girado e escalado)',()=>{let s=addSceneObject(addSceneObject(blankScene(),'g0','cube'),'a','cube');
 s=editSceneObject(s,'a',{position:[1,2,-1],rotation:[10,20,30],scale:[1,1.5,.5]});
 s=groupSceneObjects(s,'g',['g0'],'Grupo');s=editSceneObject(s,'g',{position:[3,-1,2],rotation:[0,90,45],scale:[2,2,2]});
 const antes=mundo(s,'a');s=setSceneParent(s,'a','g');assert.equal(s.objects.find(o=>o.id==='a')!.parent,'g');assert.ok(perto(mundo(s,'a'),antes),'entrar no grupo');
 assert.ok(!perto(s.objects.find(o=>o.id==='a')!.position,[1,2,-1]),'valores locais recalculados');
 s=setSceneParent(s,'a',undefined);assert.ok(perto(mundo(s,'a'),antes),'sair do grupo');assert.ok(perto(s.objects.find(o=>o.id==='a')!.position,[1,2,-1]));assert.ok(perto(s.objects.find(o=>o.id==='a')!.rotation,[10,20,30]));
 s=setSceneParent(s,'a','g');const g0=mundo(s,'g0');s=ungroupSceneObject(s,'g');assert.ok(perto(mundo(s,'a'),antes),'desagrupar');assert.ok(perto(mundo(s,'g0'),g0));
 // grupos aninhados: interno também girado e escalado
 s=groupSceneObjects(s,'ext',['g0'],'Externo');s=editSceneObject(s,'ext',{position:[-2,0,1],rotation:[30,0,0],scale:[1.5,1.5,1.5]});s=groupSceneObjects(s,'int',['g0'],'Interno');s=editSceneObject(s,'int',{position:[0,1,0],rotation:[0,0,60],scale:[.5,.5,.5]});
 s=setSceneParent(s,'a','int');assert.ok(perto(mundo(s,'a'),antes),'grupo dentro de grupo');s=ungroupSceneObject(s,'ext');assert.ok(perto(mundo(s,'a'),antes))});
test('escala não uniforme com rotação: posição exata, forma aproximada; fora dos limites é recusado',()=>{let s=addSceneObject(addSceneObject(blankScene(),'x','cube'),'a','cube');s=editSceneObject(s,'a',{position:[1,1,1],rotation:[0,45,0]});
 s=groupSceneObjects(s,'g',['x'],'G');s=editSceneObject(s,'g',{rotation:[0,0,30],scale:[3,1,1]});const antes=worldMatrix(s,'a');s=setSceneParent(s,'a','g');const depois=worldMatrix(s,'a');
 assert.ok(perto([depois.elements[12],depois.elements[13],depois.elements[14]],[antes.elements[12],antes.elements[13],antes.elements[14]]),'posição exata');
 let t=addSceneObject(addSceneObject(blankScene(),'x','cube'),'a','cube');t=editSceneObject(t,'a',{position:[0,0,0],scale:[10,10,10]});t=groupSceneObjects(t,'g',['x'],'G');t=editSceneObject(t,'g',{scale:[.1,.1,.1]});assert.throws(()=>setSceneParent(t,'a','g'),/fora dos limites/)});
