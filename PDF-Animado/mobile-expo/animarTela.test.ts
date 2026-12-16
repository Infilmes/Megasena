import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {blank,validate,pose,put,preset,splitAt,setDuration,stepFrame,timecode,frameMs,defaultSettings,type Timeline} from './timelineModel.ts';
import {stageEffects,particlesAt,bookAngle,bookFace,fitAspect} from './animarEfeitos.ts';
import {animarAudioDuration,mp3Duration,adtsDuration,m4aDuration,detectAudio,animarAudioFormatOf} from './animarAudio.ts';
import {mp4Duration} from './timedVideo.ts';
import type {TimedAudio} from './timedAudio.ts';

const base=():Timeline=>({...blank(),layers:[{id:'a',name:'Texto',text:'Oi',visible:true,start:0,end:10000,tracks:{}}]});
const clip=(o:Partial<TimedAudio>={}):TimedAudio=>({id:'m',title:'Trilha',kind:'SOUNDTRACK',localPath:'file:///x.mp3',startMs:1000,sourceDurationMs:8000,sourceInMs:500,sourceOutMs:6500,volume:1,muted:false,...o});

test('quadro anterior/próximo anda 1/30 s na grade e respeita limites',()=>{
 assert.equal(frameMs(30),1000/30);
 assert.equal(stepFrame(0,1,30,10000),33);assert.equal(stepFrame(33,1,30,10000),67);assert.equal(stepFrame(67,-1,30,10000),33);
 assert.equal(stepFrame(50,1,30,10000),67);assert.equal(stepFrame(50,-1,30,10000),33);
 assert.equal(stepFrame(0,-1,30,10000),0);assert.equal(stepFrame(10000,1,30,10000),10000);
 let t=0;for(let i=0;i<30;i++)t=stepFrame(t,1,30,10000);assert.equal(t,1000);
 assert.equal(stepFrame(0,1,24,10000),42);assert.throws(()=>frameMs(29));
 assert.deepEqual(timecode(1000,30),{frame:30,label:'00:01:00'});assert.deepEqual(timecode(61000+500,30),{frame:1845,label:'01:01:15'});
});
test('cortar camada no cursor preserva o movimento e desfaz pelo histórico (estado anterior intacto)',()=>{
 let t=preset(base(),'a','Girar',0);t=put(t,'a','x',{time:4000,value:.5,ease:'inout'});const before=JSON.stringify(t);
 const c=splitAt(t,'a',2500,'b');assert.equal(JSON.stringify(t),before);
 assert.equal(c.layers.length,2);assert.deepEqual([c.layers[0].start,c.layers[0].end,c.layers[1].start,c.layers[1].end],[0,2500,2500,10000]);
 for(const ms of [0,600,2499,2500,3000,4000,9999]){const o=pose(t.layers[0],ms),l=ms<2500?c.layers[0]:c.layers[1],n=pose(l,ms);assert.deepEqual({...n},{...o})}
 assert.equal(pose(c.layers[0],2500).visible,false);assert.equal(pose(c.layers[1],2499).visible,false);
 assert.throws(()=>splitAt(t,'a',0,'b'),/dentro da camada/);assert.throws(()=>splitAt(t,'a',10000,'b'));assert.throws(()=>splitAt(t,'a',100,'a'),/repetido/);
 assert.deepEqual(validate(JSON.parse(JSON.stringify(c))),c);
});
test('cortar faixa de áudio/vídeo no cursor divide a fonte sem buraco',()=>{
 const t:Timeline={...base(),media:[clip()]};const c=splitAt(t,'m',3000,'m2'),[a,b]=c.media!;
 assert.deepEqual([a.startMs,a.sourceInMs,a.sourceOutMs],[1000,500,2500]);assert.deepEqual([b.startMs,b.sourceInMs,b.sourceOutMs],[3000,2500,6500]);
 assert.equal(a.startMs+a.sourceOutMs-a.sourceInMs,b.startMs);assert.equal(b.title,'Trilha (parte 2)');
 const v=splitAt({...base(),media:[clip({kind:'VIDEO',localPath:'file:///v.mp4'})]},'m',2000,'v2');assert.equal(v.media![1].kind,'VIDEO');
 assert.throws(()=>splitAt(t,'m',7000,'z'),/dentro da faixa/);assert.throws(()=>splitAt(t,'nada',3000,'z'),/Selecione/);
});
test('cortar imagem, efeito e Livro 3D mantém tipo e dados',()=>{
 const t:Timeline={...blank(),layers:[{id:'i',name:'Imagem',text:'',image:'file:///i.png',visible:true,start:0,end:10000,tracks:{}},{id:'e',name:'Efeito',text:'',kind:'effect',effect:{type:'vinheta',amount:.7},visible:true,start:0,end:10000,tracks:{}},{id:'l',name:'Livro 3D',text:'Título',image:'file:///c.jpg',kind:'book3d',book:{turns:2},visible:true,start:0,end:10000,tracks:{}}]};
 let c=splitAt(t,'i',5000,'i2');c=splitAt(c,'e',5000,'e2');c=splitAt(c,'l',5000,'l2');
 assert.equal(c.layers.length,6);assert.equal(c.layers.find(l=>l.id==='e2')!.effect!.type,'vinheta');assert.equal(c.layers.find(l=>l.id==='l2')!.book!.turns,2);assert.equal(c.layers.find(l=>l.id==='i2')!.image,'file:///i.png');
});
test('Ajustes: validação, gravação no JSON do projeto e duração sem esticar',()=>{
 const t:Timeline={...base(),settings:{fps:60,background:'#0f766e',aspect:'16:9'}};assert.deepEqual(validate(JSON.parse(JSON.stringify(t))).settings,t.settings);
 assert.deepEqual(defaultSettings(),{fps:30,background:'#12334b',aspect:'9:16'});
 for(const bad of [{fps:29,background:'#000000',aspect:'9:16'},{fps:30,background:'red',aspect:'9:16'},{fps:30,background:'#000000',aspect:'2:1'}])assert.throws(()=>validate({...t,settings:bad as any}),/Ajustes/);
 let k=put(t,'a','x',{time:9000,value:1,ease:'linear'});k=setDuration(k,6000);assert.equal(k.duration,6000);assert.equal(k.layers[0].end,6000);assert.equal(k.layers[0].tracks.x!.length,0);
 assert.equal(setDuration(t,20000).layers[0].end,10000);
 assert.throws(()=>setDuration({...t,layers:[{...t.layers[0],start:7000}]},5000),/começa depois/);assert.throws(()=>setDuration({...t,media:[clip()]},5000),/corte-a/);assert.throws(()=>setDuration(t,500));
});
test('Efeitos: brilho, desfoque, vinheta e partículas determinísticas, animadas pela opacidade',()=>{
 const fx=(type:any,amount=.5,extra={})=>({id:'f'+type,name:'f',text:'',kind:'effect' as const,effect:{type,amount},visible:true,start:1000,end:5000,tracks:{},...extra});
 const t:Timeline={...blank(),layers:[fx('brilho'),fx('desfoque'),fx('vinheta',1),fx('particulas',1)]};
 const off=stageEffects(t,500);assert.deepEqual(off,{brightness:1,blur:0,vignette:0,particles:[]});
 const on=stageEffects(t,2000);assert.equal(on.brightness,1.5);assert.equal(on.blur,6);assert.equal(on.vignette,.9);assert.equal(on.particles.length,48);
 assert.deepEqual(stageEffects(t,2000),on);assert.notDeepEqual(stageEffects(t,2500).particles,on.particles);
 for(const p of on.particles)assert.ok(p.x>=0&&p.x<=1&&p.y>=0&&p.y<1&&p.alpha>=0&&p.alpha<=1);
 const faded=put(put(t,'fbrilho','opacity',{time:1000,value:0,ease:'linear'}),'fbrilho','opacity',{time:3000,value:1,ease:'linear'});assert.equal(stageEffects(faded,2000).brightness,1.25);
 assert.throws(()=>validate({...blank(),layers:[fx('neve')]}),/Efeito/);assert.throws(()=>validate({...blank(),layers:[fx('brilho',1.5)]}),/Efeito/);
 assert.throws(()=>validate({...base(),layers:[{...base().layers[0],effect:{type:'brilho',amount:.1}}]}),/fora de camada/);
 assert.equal(particlesAt(fx('particulas',0) as any,2000,0).length,8);
});
test('Livro 3D: gira o número de voltas na duração da camada, troca frente/verso e mostra lombada',()=>{
 const l={id:'l',name:'Livro',text:'T',image:'file:///c.jpg',kind:'book3d' as const,book:{turns:2},visible:true,start:1000,end:3000,tracks:{}};
 assert.equal(bookAngle(l,1000),0);assert.equal(bookAngle(l,2000),360);assert.equal(bookAngle(l,3000),720);assert.equal(bookAngle(l,9000),720);
 assert.equal(bookFace(0).face,'frente');assert.equal(bookFace(0).spine,0);assert.equal(bookFace(180).face,'verso');
 const q=bookFace(90);assert.ok(q.spine>.99&&q.squash<=.02+1e-9);assert.equal(bookFace(45).spineSide,'direita');assert.equal(bookFace(315).spineSide,'esquerda');
 assert.throws(()=>validate({...blank(),layers:[{...l,book:{turns:0}}]}),/Livro/);assert.deepEqual(validate({...blank(),layers:[l]}).layers[0],l);
 assert.deepEqual(fitAspect('9:16',300,220),{width:124,height:220});assert.deepEqual(fitAspect('16:9',300,220),{width:300,height:169});
});
const fixture=(n:string)=>new Uint8Array(readFileSync(new URL('./animar-fixtures/'+n,import.meta.url).pathname));
// Valores do ffprobe 7 para os mesmos arquivos (gerados com ffmpeg/libmp3lame/aac nativo): cbr 1.541224, semxing 1.541250, vbr 2.324898, som.m4a 1.500000.
test('MP3, AAC e M4A reais: formato e duração conferem com o ffprobe',()=>{
 const near=(ms:number,ref:number,tol:number)=>assert.ok(Math.abs(ms-ref)<=tol,ms+' vs '+ref);
 assert.deepEqual(animarAudioDuration(fixture('cbr.mp3')).format,'mp3');near(mp3Duration(fixture('cbr.mp3')),1541,2);
 near(mp3Duration(fixture('semxing.mp3')),1541,2);near(mp3Duration(fixture('vbr.mp3')),2325,2);
 assert.equal(detectAudio(fixture('adts.aac')),'aac');const aac=adtsDuration(fixture('adts.aac'));near(aac,1500,70);assert.equal(aac%1,0);
 assert.equal(detectAudio(fixture('som.m4a')),'m4a');assert.equal(m4aDuration(fixture('som.m4a')),1500);
 assert.equal(animarAudioFormatOf('file:///a/animation-media-x.M4A'),'m4a');assert.equal(animarAudioFormatOf('file:///a.ogg'),null);
});
test('áudio: arquivos ruins são recusados com mensagem clara',()=>{
 assert.throws(()=>animarAudioDuration(new Uint8Array(200)),/não reconhecido/);
 const cut=fixture('som.m4a').slice(0,40);assert.throws(()=>m4aDuration(cut));
 const mp3=fixture('semxing.mp3');const broken=mp3.slice();for(let i=600;i<1200;i++)broken[i]=0x41;assert.throws(()=>mp3Duration(broken),/corrompido/);
 assert.throws(()=>mp4Duration(fixture('som.m4a')),/sem vídeo/);
});
