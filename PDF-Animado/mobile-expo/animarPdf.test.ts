// Animar → PDF: áudio MP3/AAC/M4A, camada Efeitos e camada Livro 3D embutidos no PDF e restaurados no leitor, byte a byte.
import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {join,dirname} from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';
import {PDFDocument} from 'pdf-lib';import {strToU8,strFromU8,unzlibSync} from 'fflate';
import {appendPortablePdf} from './nativePortableWriter.ts';
import {buildTimelineAttachment,restoreTimeline,verifyTimelineAttachment,timelineResourceExtension} from './nativeTimeline.ts';
import {draftResourceExtension} from './creatorDraft.ts';
import {animarAudioDuration} from './animarAudio.ts';
import {stageEffects,bookAngle,bookFace} from './animarEfeitos.ts';
import {pose,put,type Timeline} from './timelineModel.ts';
import type {TimedAudio} from './timedAudio.ts';
import {openPortablePublicationSource,sniffMime} from '../extensions/pdf-animado-webext/portablePublication.mjs';
const here=dirname(fileURLToPath(import.meta.url)),fx=(n:string)=>new Uint8Array(readFileSync(join(here,'animar-fixtures',n)));
const cover=new Uint8Array(readFileSync(join(here,'midiaAmostras','capa.jpg')));
const digest=async(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const runtime={sha256:digest,inflate:(b:Uint8Array)=>unzlibSync(b),encodeUTF8:strToU8,decodeUTF8:strFromU8};
async function toPdf(pack:{timeline:unknown;assets:Uint8Array[]}){const d=await PDFDocument.create();d.addPage();d.addPage();const original=await d.save({useObjectStreams:false});const out=await appendPortablePdf(original,{pageCount:2,timeline:pack.timeline as any},pack.assets,digest);assert.deepEqual(out.slice(0,original.length),original,'PDF original preservado');const pub=await openPortablePublicationSource({size:out.length,read:async(a:number,b:number)=>out.slice(a,b)},runtime);if(!pub)throw Error('Publicação ausente');return pub}
const files:Record<string,Uint8Array>={'file:///a/trilha.mp3':fx('cbr.mp3'),'file:///a/efeito.aac':fx('adts.aac'),'file:///a/voz.m4a':fx('som.m4a'),'file:///a/vbr.mp3':fx('vbr.mp3'),'file:///a/capa.jpg':cover};
const clip=(id:string,path:string,kind:TimedAudio['kind']):TimedAudio=>{const ms=animarAudioDuration(files[path]).ms;return {id,title:id,kind,localPath:path,startMs:0,sourceDurationMs:ms,sourceInMs:0,sourceOutMs:ms,volume:.8,muted:false}};
function projeto():Timeline{let t:Timeline={duration:10000,settings:{fps:30,background:'#0f766e',aspect:'16:9'},layers:[
 {id:'fx',name:'Efeito Vinheta',text:'',kind:'effect',effect:{type:'vinheta',amount:.7},visible:true,start:0,end:10000,tracks:{}},
 {id:'pt',name:'Efeito Partículas',text:'',kind:'effect',effect:{type:'particulas',amount:.5},visible:true,start:1000,end:9000,tracks:{}},
 {id:'livro',name:'Livro 3D',text:'Meu livro',image:'file:///a/capa.jpg',kind:'book3d',book:{turns:2},visible:true,start:0,end:8000,tracks:{}},
 {id:'livro2',name:'Livro sem capa',text:'Sem capa',kind:'book3d',book:{turns:1},visible:true,start:0,end:4000,tracks:{}},
 {id:'txt',name:'Texto',text:'Olá',visible:true,start:0,end:10000,tracks:{}}],
 media:[clip('mp3','file:///a/trilha.mp3','SOUNDTRACK'),clip('aac','file:///a/efeito.aac','EFFECT'),clip('m4a','file:///a/voz.m4a','NARRATION'),clip('vbr','file:///a/vbr.mp3','EFFECT')]};
 t=put(t,'fx','opacity',{time:0,value:0,ease:'linear'});t=put(t,'fx','opacity',{time:2000,value:1,ease:'inout'});return t}
const read=async(uri:string)=>{const b=files[uri];if(!b)throw Error('sem '+uri);return b};

test('MP3, AAC e M4A vão para o PDF com o formato certo e voltam byte a byte, prontos para o expo-audio',async()=>{
 const t=projeto(),pack=await buildTimelineAttachment(t,1,2,read,digest);
 assert.deepEqual(pack.timeline.media.map(m=>m.audioFormat),['mp3','aac','m4a','mp3']);
 const pub=await toPdf(pack);await verifyTimelineAttachment(pub.manifest.timeline,2,pack,ref=>pub.readResource(ref),digest);
 const localized=new Map<string,{bytes:Uint8Array;ext:string}>();
 const r=await restoreTimeline(pub.manifest.timeline,1,2,ref=>pub.readResource(ref),async(ref,res)=>{const ext=timelineResourceExtension(res.mime),uri='file:///cache/'+ref.slice(-64)+'.'+ext;localized.set(uri,{bytes:res.bytes,ext});return uri},digest);
 const byId=Object.fromEntries(r.media!.map(m=>[m.id,m]));
 for(const [id,path,ext] of [['mp3','file:///a/trilha.mp3','mp3'],['aac','file:///a/efeito.aac','aac'],['m4a','file:///a/voz.m4a','m4a'],['vbr','file:///a/vbr.mp3','mp3']] as const){
  const m=byId[id],got=localized.get(m.localPath)!;assert.equal(got.ext,ext);assert.ok(m.localPath.endsWith('.'+ext));assert.deepEqual(got.bytes,files[path],'bytes idênticos '+id);
  const {localPath:_a,...rest}=m,{localPath:_b,...orig}=t.media!.find(c=>c.id===id)!;assert.deepEqual(rest,orig);assert.equal('audioFormat' in m,false)}
});

test('camada Efeitos e Livro 3D chegam ao leitor iguais ao editor (mesmo quadro no mesmo tempo); Ajustes preservados',async()=>{
 const t=projeto(),pack=await buildTimelineAttachment(t,1,2,read,digest);
 assert.deepEqual(pack.timeline.layers.map(l=>l.kind),['EFFECT','EFFECT','BOOK3D','BOOK3D','TEXT']);
 assert.equal(pack.timeline.layers[0].text,'');assert.deepEqual(pack.timeline.layers[0].effect,{type:'vinheta',amount:.7});
 const pub=await toPdf(pack);let capa:Uint8Array|null=null;
 const r=await restoreTimeline(pub.manifest.timeline,1,2,ref=>pub.readResource(ref),async(ref,res)=>{if(res.mime==='image/jpeg')capa=res.bytes;return 'file:///cache/'+ref.slice(-64)+'.'+timelineResourceExtension(res.mime)},digest);
 assert.deepEqual(capa,cover);assert.deepEqual(r.settings,t.settings);
 assert.equal(r.layers[0].kind,'effect');assert.deepEqual(r.layers[0].effect,t.layers[0].effect);
 assert.equal(r.layers[2].kind,'book3d');assert.deepEqual(r.layers[2].book,{turns:2});assert.ok(r.layers[2].image!.endsWith('.jpg'));assert.equal(r.layers[2].text,'Meu livro');
 assert.equal(r.layers[3].kind,'book3d');assert.equal(r.layers[3].image,undefined);assert.equal(r.layers[4].kind,undefined);
 for(const ms of [0,500,1000,1999,2000,4321,7999,9999]){
  const a=stageEffects(t,ms),b=stageEffects(r,ms);assert.deepEqual(b,a,'efeitos no tempo '+ms);
  assert.deepEqual(pose(r.layers[0],ms),pose(t.layers[0],ms));
  assert.equal(bookAngle(r.layers[2],ms),bookAngle(t.layers[2],ms));assert.deepEqual(bookFace(bookAngle(r.layers[2],ms)),bookFace(bookAngle(t.layers[2],ms)))}
 assert.ok(stageEffects(r,3000).vignette>0&&stageEffects(r,3000).particles.length>0,'efeito anima no leitor');
 assert.notEqual(bookFace(bookAngle(r.layers[2],1000)).squash,bookFace(bookAngle(r.layers[2],2500)).squash,'livro gira');
});

test('PDF antigo (só WAV, texto e imagem) continua com o mesmo JSON e abre igual',async()=>{
 const wav=(()=>{const b=Buffer.alloc(44+1600);b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(1600,40);return new Uint8Array(b)})();
 const c:TimedAudio={id:'w',title:'Tom',kind:'EFFECT',localPath:'file:///w.wav',startMs:0,sourceDurationMs:100,sourceInMs:0,sourceOutMs:100,volume:1,muted:false};
 const t:Timeline={duration:1000,layers:[{id:'i',name:'Imagem',text:'',image:'file:///a/capa.jpg',visible:true,start:0,end:1000,tracks:{}},{id:'x',name:'T',text:'Oi',visible:true,start:0,end:1000,tracks:{}}],media:[c]};
 const pack=await buildTimelineAttachment(t,0,2,async u=>u==='file:///w.wav'?wav:cover,digest),ref=(b:Uint8Array)=>digest(b).then(h=>'pdfanimado-resource:'+h);
 // Formato exato gravado pela versão anterior (sem audioFormat, effect, book nem settings).
 assert.equal(JSON.stringify(pack.timeline),JSON.stringify({format:'expo-page-timeline-v1',pageIndex:0,durationMs:1000,layers:[{id:'i',name:'Imagem',kind:'IMAGE',text:'',imagePath:await ref(cover),visible:true,startMs:0,endMs:1000,tracks:[]},{id:'x',name:'T',kind:'TEXT',text:'Oi',visible:true,startMs:0,endMs:1000,tracks:[]}],media:[{...c,localPath:await ref(wav)}]}));
 const pub=await toPdf(pack),r=await restoreTimeline(pub.manifest.timeline,0,2,ref=>pub.readResource(ref),async(_r,res)=>'file:///c.'+timelineResourceExtension(res.mime),digest);
 assert.deepEqual(r,{duration:1000,layers:[{...t.layers[0],image:'file:///c.jpg'},t.layers[1]],media:[{...c,localPath:'file:///c.wav'}]});
});

test('recusa formato trocado, bytes adulterados, efeito com imagem e campos estranhos',async()=>{
 const t=projeto(),pack=await buildTimelineAttachment(t,1,2,read,digest),pub=await toPdf(pack),loc=async()=>'file:///x';
 const swap=JSON.parse(JSON.stringify(pack.timeline));swap.media[0].audioFormat='m4a';
 await assert.rejects(restoreTimeline(swap,1,2,ref=>pub.readResource(ref),loc,digest),/corrompido/);
 const aac=JSON.parse(JSON.stringify(pack.timeline));aac.media[0].audioFormat='aac';
 await assert.rejects(restoreTimeline(aac,1,2,ref=>pub.readResource(ref),loc,digest),/corrompido/);
 const dur=JSON.parse(JSON.stringify(pack.timeline));dur.media[1].sourceDurationMs+=1;dur.media[1].sourceOutMs+=1;
 await assert.rejects(restoreTimeline(dur,1,2,ref=>pub.readResource(ref),loc,digest));
 const vid=JSON.parse(JSON.stringify(pack.timeline));vid.media[2].kind='VIDEO';
 await assert.rejects(restoreTimeline(vid,1,2,ref=>pub.readResource(ref),loc,digest));
 const extra=JSON.parse(JSON.stringify(pack.timeline));extra.layers[0].effect.cor='red';
 await assert.rejects(restoreTimeline(extra,1,2,ref=>pub.readResource(ref),loc,digest),/Efeito/);
 const bk=JSON.parse(JSON.stringify(pack.timeline));bk.layers[4].book={turns:1};
 await assert.rejects(restoreTimeline(bk,1,2,ref=>pub.readResource(ref),loc,digest));
 const big=JSON.parse(JSON.stringify(pack.timeline));big.layers[0].effect.amount=2;
 await assert.rejects(restoreTimeline(big,1,2,ref=>pub.readResource(ref),loc,digest));
 const set=JSON.parse(JSON.stringify(pack.timeline));set.settings.fps=7;
 await assert.rejects(restoreTimeline(set,1,2,ref=>pub.readResource(ref),loc,digest));
 // Leitura adulterada: bytes trocados por outro MP3 válido.
 await assert.rejects(restoreTimeline(pack.timeline,1,2,async ref=>{const r=await pub.readResource(ref);return r.mime==='audio/mpeg'?{bytes:fx('vbr.mp3'),mime:'audio/mpeg'}:r},loc,digest));
 await assert.rejects(buildTimelineAttachment({...t,layers:[{...t.layers[0],image:'file:///a/capa.jpg'}]},1,2,read,digest),/Efeito não leva imagem/);
 await assert.rejects(buildTimelineAttachment({...t,media:[{...t.media![0],sourceDurationMs:t.media![0].sourceDurationMs+5,sourceOutMs:t.media![0].sourceOutMs+5}]},1,2,read,digest),/duração/);
});

test('projeto salvo (rascunho) dá a extensão certa a MP3, AAC, M4A e mantém MP4 de vídeo',()=>{
 assert.equal(draftResourceExtension(fx('cbr.mp3')),'mp3');assert.equal(draftResourceExtension(fx('semxing.mp3')),'mp3');assert.equal(draftResourceExtension(fx('adts.aac')),'aac');assert.equal(draftResourceExtension(fx('som.m4a')),'m4a');
 assert.equal(draftResourceExtension(new Uint8Array(readFileSync(join(here,'midiaAmostras','rapido.mp4')))),'mp4');assert.equal(draftResourceExtension(cover),'jpg');
 assert.equal(sniffMime(fx('adts.aac')),'audio/mpeg');
});
