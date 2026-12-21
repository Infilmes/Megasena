// Telão 3D: cena com three de verdade (sem GPU), roteiros determinísticos, o bicho saindo da caixa,
// câmera fora do eixo presa à tela, som sintetizado (WAV válido e sincronizado), camada do Animar
// e ida e volta da camada dentro de um PDF Animado.
import test from 'node:test';import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {PDFDocument} from 'pdf-lib';import {strToU8,strFromU8,unzlibSync} from 'fflate';
import {criarTelao,poseGato,poseDragao,eventosDeSom,naTela,olhoDoGiroscopio,janelaPara,DURACAO_MS,OLHO_MAX,PERSONAGENS,type Three} from './telaoCena.ts';
import {amostrasDoTelao,somDoTelao,TAXA_SOM} from './telaoSom.ts';
import {linhaDoTempoTelao,acrescentarTelao,camadaTelao} from './telaoCamada.ts';
import {entregarTelao,retirarTelao} from './telaoEntrega.ts';
import {wavDuration} from './timedAudio.ts';
import {validate,blank,type Timeline} from './timelineModel.ts';
import {appendPortablePdf} from './nativePortableWriter.ts';
import {buildTimelineAttachment,restoreTimeline,verifyTimelineAttachment,timelineResourceExtension} from './nativeTimeline.ts';
import {openPortablePublicationSource} from '../extensions/pdf-animado-webext/portablePublication.mjs';
const T=THREE as unknown as Three;
const digest=async(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const posicoes=(s:THREE.Object3D)=>{const o:number[]=[];s.traverse(x=>{const p=x.getWorldPosition(new THREE.Vector3());o.push(+p.x.toFixed(6),+p.y.toFixed(6),+p.z.toFixed(6))});return o};
/** Caixa do personagem projetada na tela (−1..1 em x e y, x já dividido pelo aspecto). */
function naTelaCaixa(t:ReturnType<typeof criarTelao>){const raiz=t.scene.getObjectByName('personagem')!;const b=new THREE.Box3().setFromObject(raiz),pts=[b.min,b.max].flatMap(a=>[b.min,b.max].flatMap(c=>[b.min,b.max].map(d=>new THREE.Vector3(a.x,c.y,d.z))));const v=pts.map(p=>p.clone().project(t.camera));return {minX:Math.min(...v.map(p=>p.x)),maxX:Math.max(...v.map(p=>p.x)),minY:Math.min(...v.map(p=>p.y)),maxY:Math.max(...v.map(p=>p.y)),box:b}}

test('câmera fora do eixo: a borda da tela é sempre a borda da imagem, com o olho em qualquer lugar',()=>{
 const t=criarTelao(T,'gato',9/16);
 for(const olho of [{x:0,y:0},{x:.3,y:-.2},{x:-.35,y:.35},{x:5,y:-5}]){t.atualizar(1000,olho);t.camera.updateProjectionMatrix();
  for(const [x,y] of [[-9/16,-1],[9/16,1],[9/16,-1],[-9/16,1]]){const p=new THREE.Vector3(x,y,0).project(t.camera);assert.ok(Math.abs(Math.abs(p.x)-1)<1e-9&&Math.abs(Math.abs(p.y)-1)<1e-9,'canto da tela fora do lugar '+JSON.stringify([olho,p]))}
  assert.ok(Math.abs(t.camera.position.x)<=OLHO_MAX+1e-12&&Math.abs(t.camera.position.y)<=OLHO_MAX+1e-12,'olho limitado')}
 // um ponto atrás da tela muda de lugar quando o olho mexe (paralaxe); um ponto no plano da tela não
 t.atualizar(1000,{x:.3,y:0});const a=new THREE.Vector3(0,0,-2).project(t.camera).x;t.atualizar(1000,{x:-.3,y:0});const b=new THREE.Vector3(0,0,-2).project(t.camera).x;assert.ok(Math.abs(a-b)>.1,'paralaxe atrás da tela');
 t.liberar();
});

test('mesmo tempo = mesmo quadro; o laço fecha sem salto',()=>{
 for(const p of PERSONAGENS){const a=criarTelao(T,p),b=criarTelao(T,p);a.atualizar(4321);b.atualizar(4321);assert.deepEqual(posicoes(a.scene),posicoes(b.scene),p+' determinístico');
  a.atualizar(DURACAO_MS[p]+4321);assert.deepEqual(posicoes(a.scene),posicoes(b.scene),p+' em laço');a.liberar();b.liberar()}
 const g0=poseGato(0),g1=poseGato(DURACAO_MS.gato-1);assert.ok(Math.abs(g0.z-g1.z)<.01&&Math.abs(g0.x-g1.x)<.01&&Math.abs(g0.sentado-g1.sentado)<.02&&Math.abs(Math.cos(g0.rumo)-Math.cos(g1.rumo))<.01,'gato volta ao começo');
 const d0=poseDragao(0),d1=poseDragao(DURACAO_MS.dragao-1);assert.ok(Math.hypot(d0.x-d1.x,d0.y-d1.y,d0.z-d1.z)<.02,'dragão volta ao começo');
});

test('gato: começa dentro da caixa, sai da tela, mia e estende a pata na direção de quem olha',()=>{
 const t=criarTelao(T,'gato'),j=t.janela;
 t.atualizar(500);let s=t.sondas();assert.ok(s.centro.z<-1,'começa no fundo da caixa');
 const c0=naTelaCaixa(t);assert.ok(c0.minX>-j.x/j.aspecto&&c0.maxX<j.x/j.aspecto&&c0.minY>j.base-0.05,'dentro da janela');
 t.atualizar(5000);s=t.sondas();assert.ok(s.centro.z>.6&&s.frente.z>.9,'fora da tela (z > 0): '+s.frente.z.toFixed(2));
 const c1=naTelaCaixa(t);assert.ok(c1.minY<j.base-0.15,'passa por cima da borda de baixo da moldura');
 const antes=t.scene.getObjectByName('x');assert.equal(antes,undefined);
 // a pata: o ponto mais perto de quem olha avança durante o tapinha
 const maisPerto=()=>{let z=-9;t.scene.traverse(x=>{if((x as THREE.Mesh).isMesh&&(x as THREE.Mesh).geometry.type==='SphereGeometry'){const p=x.getWorldPosition(new THREE.Vector3());if(p.y<1&&p.x>-1&&p.x<1)z=Math.max(z,p.z)}});return z};
 t.atualizar(5600);const zSentado=maisPerto();t.atualizar(6300);const zPata=maisPerto();assert.ok(zPata>zSentado+.12,'pata vem para frente: '+zSentado.toFixed(2)+' → '+zPata.toFixed(2));
 assert.ok(poseGato(5200).boca>.8&&poseGato(3000).boca===0,'boca abre no miado');
 t.atualizar(8600);assert.ok(Math.cos(poseGato(8600).rumo)<-.9,'volta de costas para a caixa');t.liberar();
});

test('dragão: voa na caixa, sai pela janela com as asas passando da moldura e solta fogo em direção a quem olha',()=>{
 const t=criarTelao(T,'dragao'),j=t.janela;
 t.atualizar(1500);assert.ok(t.sondas().centro.z<-1,'voando dentro da caixa');
 t.atualizar(5600);const c=naTelaCaixa(t);assert.ok(t.sondas().centro.z>.6,'fora da tela');assert.ok(c.maxX-c.minX>2*j.x/j.aspecto,'asas passam da largura da janela: '+(c.maxX-c.minX).toFixed(2));
 const fogo=(ms:number)=>{t.atualizar(ms);let n=0,z=0;t.scene.traverse(x=>{const m=x as THREE.Mesh;if(m.isMesh&&m.visible&&(m.material as THREE.Material).blending===THREE.AdditiveBlending){n++;z=Math.max(z,m.position.z)}});return {n,z}};
 assert.equal(fogo(3000).n,0,'sem fogo antes do rugido');const f=fogo(6000);assert.ok(f.n>10&&f.z>t.sondas().frente.z+.3,'fogo vindo para frente: '+JSON.stringify(f));
 assert.equal(fogo(7500).n,0,'fogo acaba');t.liberar();
});

test('janela e giroscópio: limites e proporções',()=>{
 assert.throws(()=>janelaPara(0),/inválida/);assert.throws(()=>criarTelao(T,'unicornio' as never),/inválido/);
 const r=janelaPara(9/16),l=janelaPara(16/9);assert.ok(r.x<9/16&&l.x<16/9&&r.base<0&&r.topo>0);
 assert.deepEqual(olhoDoGiroscopio(.6,0,{beta:.6,gamma:0}),{x:-0,y:0});
 const o=olhoDoGiroscopio(2,1.5,{beta:.6,gamma:0});assert.ok(Math.abs(o.x)===OLHO_MAX&&Math.abs(o.y)===OLHO_MAX,'limitado');
 assert.deepEqual(olhoDoGiroscopio(NaN,0,{beta:0,gamma:0}),{x:0,y:0});
 assert.ok(naTela({x:0,y:-.4,z:1},9/16).y<-.4,'perto do olho aparece maior');
});

test('som sintetizado: WAV PCM válido de uma volta, com o miado/rugido no instante do roteiro',()=>{
 for(const p of PERSONAGENS){const w=somDoTelao(p);assert.equal(wavDuration(w),DURACAO_MS[p]);assert.deepEqual(somDoTelao(p),w,'determinístico');
  const a=amostrasDoTelao(p),rms=(ms:number,dur:number)=>{const i=Math.round(ms*TAXA_SOM/1000),n=Math.round(dur*TAXA_SOM/1000);let s=0;for(let k=i;k<i+n;k++)s+=a[k]*a[k];return Math.sqrt(s/n)};
  const ev=eventosDeSom(p),forte=ev.find(e=>e.tipo==='miau'||e.tipo==='rugido')!;assert.ok(rms(forte.ms+100,300)>5*rms(2000,300),p+': som forte no instante certo');
  assert.ok(ev.every(e=>e.ms>=0&&e.ms+e.duracaoMs<=DURACAO_MS[p]));{let m=0;for(const v of a)m=Math.max(m,Math.abs(v));assert.ok(m<=.86)}}
 assert.ok(eventosDeSom('dragao').filter(e=>e.tipo==='asa').length>10,'batidas de asa');
});

test('camada do Animar: valida, recusa formas erradas, acrescenta no cursor e corta no fim',()=>{
 const t=linhaDoTempoTelao('dragao','file:///som.wav','x');assert.equal(t.layers[0].kind,'telao3d');assert.equal(t.media![0].sourceOutMs,DURACAO_MS.dragao);assert.equal(t.settings!.aspect,'9:16');
 assert.throws(()=>validate({...t,layers:[{...t.layers[0],telao3d:{personagem:'unicornio' as never}}]}),/Telão 3D/);
 assert.throws(()=>validate({...t,layers:[{...t.layers[0],telao3d:{personagem:'gato',extra:1} as never}]}),/Telão 3D/);
 assert.throws(()=>validate({...t,layers:[{...t.layers[0],image:'file:///a.png'}]}),/Telão 3D/);
 assert.throws(()=>validate({...t,layers:[{id:'a',name:'a',text:'a',visible:true,start:0,end:10,tracks:{},telao3d:{personagem:'gato'}}]}),/fora da camada/);
 const base:Timeline={...blank(),duration:12000};const a=acrescentarTelao(base,'k','gato',6000,'file:///som.wav');
 assert.equal(a.layers[0].start,6000);assert.equal(a.layers[0].end,12000);assert.equal(a.media![0].startMs,6000);assert.equal(a.media![0].sourceOutMs,6000);
 entregarTelao(t,1000);assert.deepEqual(retirarTelao(2000),{personagem:'dragao',som:'file:///som.wav'});assert.equal(retirarTelao(2000),null,'só uma vez');
 entregarTelao(t,0);assert.equal(retirarTelao(700000),null,'vence em 10 minutos');
});

test('ida e volta: a camada Telão 3D com o som vai dentro do PDF Animado e volta igual',async()=>{
 const som=somDoTelao('gato'),files:Record<string,Uint8Array>={'file:///doc/som-gato.wav':som};
 const t=validate({...linhaDoTempoTelao('gato','file:///doc/som-gato.wav','tl'),layers:[{...camadaTelao('tl','gato'),tracks:{opacity:[{time:0,value:0,ease:'linear'},{time:400,value:1,ease:'out'}]}},{id:'txt',name:'Texto',text:'Olá',visible:true,start:0,end:10000,tracks:{}}]});
 const pack=await buildTimelineAttachment(t,0,1,async u=>files[u],digest);
 const w=pack.timeline.layers[0];assert.equal(w.kind,'TELAO3D');assert.deepEqual(w.telao3d,{character:'gato'});assert.equal(w.imagePath,undefined);assert.equal(pack.assets.length,1,'só o som vai como recurso');
 const doc=await PDFDocument.create();doc.addPage();const original=await doc.save({useObjectStreams:false});
 const bytes=await appendPortablePdf(original,{pageCount:1,timeline:pack.timeline as any},pack.assets,digest);
 const pub=(await openPortablePublicationSource({size:bytes.length,read:async(a:number,b:number)=>bytes.slice(a,b)},{sha256:digest,inflate:(b:Uint8Array)=>unzlibSync(b),encodeUTF8:strToU8,decodeUTF8:strFromU8}))!;
 assert.deepEqual(bytes.slice(0,original.length),original,'PDF original preservado');
 await verifyTimelineAttachment(pub.manifest.timeline,1,pack,ref=>pub.readResource(ref),digest);
 const local=new Map<string,Uint8Array>();
 const r=await restoreTimeline(pub.manifest.timeline,0,1,ref=>pub.readResource(ref),async(ref,res)=>{const u='file:///cache/'+ref.slice(-64)+'.'+timelineResourceExtension(res.mime);local.set(u,res.bytes);return u},digest);
 assert.equal(r.layers[0].kind,'telao3d');assert.deepEqual(r.layers[0].telao3d,{personagem:'gato'});assert.deepEqual(r.layers[0].tracks,t.layers[0].tracks);assert.equal(r.layers[1].kind,undefined);
 assert.deepEqual(local.get(r.media![0].localPath),som,'som igual byte a byte');assert.equal(r.media![0].sourceDurationMs,10000);
 const mexer=(f:(x:any)=>void)=>{const x=JSON.parse(JSON.stringify(pub.manifest.timeline));f(x);return restoreTimeline(x,0,1,ref=>pub.readResource(ref),async()=>'file:///x',digest)};
 await assert.rejects(mexer(x=>{x.layers[0].telao3d.character='unicornio'}),/Telão 3D/);
 await assert.rejects(mexer(x=>{x.layers[0].telao3d.extra=1}),/Telão 3D/);
 await assert.rejects(mexer(x=>{x.layers[1].telao3d={character:'gato'}}),/inválida/);
 await assert.rejects(mexer(x=>{x.layers[0].imagePath='pdfanimado-resource:'+'0'.repeat(64)}),/Telão 3D/);
});
