// Prova fora do celular da exportação MP4 do Animar: o MESMO código de desenho e de plano do app
// (quadroAnimar, exportarAnimarQuadros, videoExportPlano, mp4Conferir) gera os quadros, e o FFmpeg
// faz o papel do codificador nativo (AVAssetWriter/MediaCodec) com o mesmo trabalho: quadros na
// ordem, fps, tamanho, taxa de bits e trechos de áudio (início, corte, volume). Depois o MP4 é
// lido de volta: caixas (conferirMP4), quadros extraídos (posição da camada que se move, texto)
// e som (silêncio antes do trecho, tom depois). Sem FFmpeg instalado o teste é pulado.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,copyFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {encodePNG} from './cenaPng.ts';
import {gerarQuadros} from './exportarAnimarQuadros.ts';
import {planoDoQuadro,comporQuadro,partesSoNoAparelho,quebrarLinhas} from './quadroAnimar.ts';
import {trabalhoVideo,tamanhoSaida,type TrabalhoVideo} from './videoExportPlano.ts';
import {conferirMP4,exigirVideo} from './mp4Conferir.ts';
import type {Timeline} from './timelineModel.ts';

const temFFmpeg=spawnSync('ffmpeg',['-version']).status===0&&spawnSync('ffprobe',['-version']).status===0;

function wavSeno(ms:number,hz:number,taxa=44100){const n=Math.round(ms*taxa/1000),b=Buffer.alloc(44+n*2);b.write('RIFF',0);b.writeUInt32LE(36+n*2,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(taxa,24);b.writeUInt32LE(taxa*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)b.writeInt16LE(Math.round(12000*Math.sin(2*Math.PI*hz*i/taxa)),44+i*2);return new Uint8Array(b)}
function quadradoVermelho(lado:number){const px=new Uint8Array(lado*lado*4);for(let i=0;i<px.length;i+=4){px[i]=255;px[i+1]=0;px[i+2]=0;px[i+3]=255}return encodePNG(lado,lado,px)}

function linhaDeTeste(pasta:string):Timeline{
 const img=join(pasta,'quadrado.png'),som=join(pasta,'tom.wav');writeFileSync(img,quadradoVermelho(64));writeFileSync(som,wavSeno(1000,440));
 return {duration:2000,posicao:'quadro',settings:{fps:24,background:'#12334b',aspect:'16:9'},
  layers:[
   {id:'quadrado',name:'Quadrado',text:'',image:pathToFileURL(img).href,kind:'image',visible:true,start:0,end:2000,tracks:{x:[{time:0,value:-.6,ease:'linear'},{time:2000,value:.6,ease:'linear'}],scale:[{time:0,value:.25,ease:'linear'}]}},
   {id:'titulo',name:'Título',text:'Olá, PDF',visible:true,start:0,end:2000,tracks:{y:[{time:0,value:-.6,ease:'linear'}],opacity:[{time:0,value:0,ease:'linear'},{time:1000,value:1,ease:'linear'}]}},
   {id:'vinheta',name:'Vinheta',text:'',kind:'effect',effect:{type:'vinheta',amount:.6},visible:true,start:0,end:2000,tracks:{}},
  ],
  media:[{id:'tom',title:'Tom',kind:'SOUNDTRACK',localPath:pathToFileURL(som).href,startMs:1000,sourceDurationMs:1000,sourceInMs:0,sourceOutMs:1000,volume:1,muted:false}]};
}

/** Faz o que o módulo nativo faz com o trabalho (PdfAnimadoVideoModule.swift / .kt), com FFmpeg. */
function codificarComFFmpeg(job:TrabalhoVideo,pasta:string){
 job.quadros.forEach((q,i)=>copyFileSync(fileURLToPath(q),join(pasta,'seq-'+String(i).padStart(5,'0')+'.png')));
 const args=['-y','-loglevel','error','-framerate',String(job.fps),'-i',join(pasta,'seq-%05d.png')];
 job.audio.forEach(a=>args.push('-i',fileURLToPath(a.uri)));
 const filtros=['[0:v]scale='+job.largura+':'+job.altura+':force_original_aspect_ratio=increase,crop='+job.largura+':'+job.altura+',format=yuv420p[v]'];
 job.audio.forEach((a,i)=>filtros.push('['+(i+1)+':a]atrim=start='+a.deMs/1000+':end='+a.ateMs/1000+',asetpts=PTS-STARTPTS,volume='+a.volume+',adelay='+a.inicioMs+':all=1[a'+i+']'));
 if(job.audio.length)filtros.push(job.audio.map((_,i)=>'[a'+i+']').join('')+'amix=inputs='+job.audio.length+':normalize=0,apad[am]');
 args.push('-filter_complex',filtros.join(';'),'-map','[v]');if(job.audio.length)args.push('-map','[am]','-c:a','aac','-b:a','128k');
 const saida=fileURLToPath(job.saida);args.push('-c:v','libx264','-b:v',String(job.bitrate),'-g',String(job.fps*2),'-t',String(job.duracaoMs/1000),'-movflags','+faststart',saida);
 execFileSync('ffmpeg',args);return saida;
}
function quadroDoMP4(mp4:string,seg:number,w:number,h:number){return execFileSync('ffmpeg',['-loglevel','error','-ss',String(seg),'-i',mp4,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'],{maxBuffer:64<<20}) as Buffer}
function somDoMP4(mp4:string){const b=execFileSync('ffmpeg',['-loglevel','error','-i',mp4,'-ac','1','-ar','8000','-f','s16le','-'],{maxBuffer:64<<20}) as Buffer;const a=new Int16Array(b.buffer,b.byteOffset,b.length>>1);return (de:number,ate:number)=>{let s=0,n=0;for(let i=Math.round(de*8);i<Math.round(ate*8)&&i<a.length;i++){s+=a[i]*a[i];n++}return n?Math.sqrt(s/n):0}}
/** Centro horizontal dos pixels vermelhos na linha do meio. */
function centroVermelho(rgb:Buffer,w:number,h:number){const y=Math.round(h/2);let soma=0,n=0;for(let x=0;x<w;x++){const o=(y*w+x)*3;if(rgb[o]>170&&rgb[o+1]<80&&rgb[o+2]<80){soma+=x;n++}}return n?soma/n:NaN}
const claros=(rgb:Buffer,w:number,y0:number,y1:number)=>{let n=0;for(let y=y0;y<y1;y++)for(let x=0;x<w;x++){const o=(y*w+x)*3;if(rgb[o]>200&&rgb[o+1]>200&&rgb[o+2]>200)n++}return n};

test('plano do quadro: mesma geometria do palco (80%, ±1 na borda, letra 8,2%) e partes que só o aparelho desenha',()=>{
 const t:Timeline={duration:1000,posicao:'quadro',layers:[{id:'a',name:'a',text:'Oi',visible:true,start:0,end:1000,tracks:{x:[{time:0,value:1,ease:'linear'}],rotation:[{time:0,value:90,ease:'linear'}]}}]};
 const p=planoDoQuadro(t,500,1280,720);
 assert.equal(p.camadas.length,1);assert.equal(p.camadas[0].cx,1280);assert.equal(p.camadas[0].cy,360);assert.equal(p.camadas[0].caixaL,1024);assert.ok(Math.abs(p.camadas[0].letra-720*.082)<1e-9);assert.deepEqual(p.fundo,[0x12,0x33,0x4b]);
 assert.deepEqual(partesSoNoAparelho(t),[]);
 assert.deepEqual(partesSoNoAparelho({...t,layers:[...t.layers,{id:'b',name:'b',text:'',kind:'book3d',book:{turns:1},visible:true,start:0,end:1000,tracks:{}}]}),['Livro 3D']);
 assert.deepEqual(quebrarLinhas('um dois três quatro',100),['um dois três quatro']);assert.deepEqual(quebrarLinhas('um dois três quatro',.5),['um','dois','três','quatro']);assert.deepEqual(quebrarLinhas('um dois três quatro',4.2),['um dois','três','quatro']);
 // desenho determinístico: mesmo instante = mesmos bytes
 const a=comporQuadro(p,{imagem:()=>undefined}),b=comporQuadro(planoDoQuadro(t,500,1280,720),{imagem:()=>undefined});assert.deepEqual(a,b);
});

test('exporta MP4 de verdade (camadas, linha do tempo e áudio) e confere o arquivo lido de volta',{skip:!temFFmpeg&&'FFmpeg ausente'},async()=>{
 const pasta=mkdtempSync(join(tmpdir(),'animar-mp4-'));
 try{
  const t=linhaDeTeste(pasta),{largura,altura}=tamanhoSaida('16:9',144),fps=t.settings!.fps;
  assert.deepEqual({largura,altura},{largura:256,altura:144});
  let gravados=0;
  const quadros=await gerarQuadros(t,{largura,altura,fps,arquivos:{ler:async u=>new Uint8Array(readFileSync(fileURLToPath(u))),gravar:async(i,png)=>{gravados++;const f=join(pasta,'q-'+String(i+1).padStart(5,'0')+'.png');writeFileSync(f,png);return pathToFileURL(f).href}}});
  assert.equal(quadros.length,48);assert.equal(gravados,48);
  const saida=process.env.PROVA_MP4_SAIDA??join(pasta,'animacao.mp4');
  const job=trabalhoVideo({quadros,fps,largura,altura,duracaoMs:t.duration,saida:pathToFileURL(saida).href,media:t.media});
  assert.equal(job.audio.length,1);assert.deepEqual({i:job.audio[0].inicioMs,de:job.audio[0].deMs,ate:job.audio[0].ateMs},{i:1000,de:0,ate:1000});
  const mp4=codificarComFFmpeg(job,pasta);assert.ok(existsSync(mp4));
  // 1) caixas do arquivo (o mesmo conferidor que o app usa depois de exportar)
  const c=conferirMP4(new Uint8Array(readFileSync(mp4)));
  const texto=exigirVideo(c,{largura,altura,duracaoMs:t.duration,fps,comAudio:true});
  assert.match(texto,/^Conferido: H\.264 256×144, 48 quadros, 2,0 s, som AAC$/);
  // 2) imagem: quadrado vermelho anda da esquerda para a direita como os quadros-chave mandam (x = -0,6 → +0,6)
  const esperado=(s:number)=>largura/2+(-.6+1.2*s/2)*largura/2;
  for(const s of [.25,1,1.75]){const cx=centroVermelho(quadroDoMP4(mp4,s,largura,altura),largura,altura);assert.ok(Math.abs(cx-esperado(s))<8,'quadrado em '+s+' s: '+cx+' esperado '+esperado(s))}
  // 3) texto: transparente no início (opacidade 0) e branco depois de 1 s, na faixa de cima (y = -0,6)
  const faixa=[Math.round(altura*.1),Math.round(altura*.32)] as const;
  const antes=claros(quadroDoMP4(mp4,0,largura,altura),largura,...faixa),depois=claros(quadroDoMP4(mp4,1.5,largura,altura),largura,...faixa);
  assert.ok(antes<5&&depois>60,'texto antes '+antes+' depois '+depois);
  // 4) vinheta: canto mais escuro que o fundo do centro-baixo
  const q=quadroDoMP4(mp4,.5,largura,altura),px=(x:number,y:number)=>q[(y*largura+x)*3+2];assert.ok(px(1,1)<px(largura/2,altura-20)-10);
  // 5) som: silêncio no 1º segundo, tom de 440 Hz no 2º (trecho posicionado em 1000 ms)
  const rms=somDoMP4(mp4);assert.ok(rms(100,900)<50,'silêncio '+rms(100,900));assert.ok(rms(1100,1900)>3000,'tom '+rms(1100,1900));
 }finally{if(!process.env.PROVA_MP4_SAIDA)rmSync(pasta,{recursive:true,force:true})}
});

test('prévia usa o mesmo contorno e a mesma quebra de linha do vídeo', async () => {
  const {caminhoDoTexto, textoForaDaFonte} = await import('./quadroAnimar.ts');
  const c = caminhoDoTexto('Novo texto', 105, 576);
  assert.match(c.d, /^M-?[\d.]+ -?[\d.]+L/); assert.ok(!c.d.includes('NaN'));
  assert.equal(c.largura, 578);
  assert.equal(textoForaDaFonte('Olá, coração! 100% ção'), false); assert.equal(textoForaDaFonte('Oi 😀'), true);
});
