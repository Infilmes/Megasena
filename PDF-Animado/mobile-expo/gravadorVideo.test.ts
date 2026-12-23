import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {QUALIDADES,qualidade,duracaoMaximaSeg,opcoesGravacao,proximaFaseVideo,podeFazerVideo,podeTrocarCamera,nomeVideo,limparNomeVideo,arquivoDoVideo,relogioVideo,conferirVideo,avisoDoVideo,
 contarPalavras,tempoDeLeituraMs,velocidadeRolagem,posicaoRolagem,lerIndiceVideos,escreverIndiceVideos,acrescentarVideo,removerVideo,midiaDaPagina,cabeNoPdf,clipeVideoAnimar,nomeNaBiblioteca,
 LIMITE_VIDEO_BYTES,LIMITE_MIDIA_PAGINA_BYTES,type VideoGravado} from './gravadorVideo.ts';
import {buildPageMediaBatch,selectPageMedia} from './nativePageMedia.ts';
import {validateTimedAudio,foregroundVideo} from './timedAudio.ts';
import {libraryItem,validateLibrary} from './mediaLibrary.ts';

// ---- MP4/QuickTime sintético: ftyp + mdat + moov(mvhd, trak vide avc1, trak soun mp4a) ----
const u32=(n:number)=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255];
const txt=(s:string)=>Array.from(s).map(c=>c.charCodeAt(0));
const caixa=(tipo:string,...corpo:number[][])=>{const b=corpo.flat();return [...u32(8+b.length),...txt(tipo),...b]};
function faixa(handler:string,codec:string){
 const hdlr=caixa('hdlr',[0,0,0,0],txt('mhlr'),txt(handler),new Array(12).fill(0));
 const stsd=caixa('stsd',[0,0,0,0],u32(1),caixa(codec,new Array(8).fill(0)));
 return caixa('trak',caixa('mdia',hdlr,caixa('minf',caixa('stbl',stsd))));
}
function video({ms=5000,brand='isom',som=true,imagem=true,codecImagem='avc1',codecSom='mp4a',mdat=64}={}){
 const mvhd=caixa('mvhd',[0,0,0,0],u32(0),u32(0),u32(1000),u32(ms),new Array(80).fill(0));
 const traks=[...(imagem?[faixa('vide',codecImagem)]:[faixa('soun',codecSom)]),...(som&&imagem?[faixa('soun',codecSom)]:[])];
 return Uint8Array.from([...caixa('ftyp',txt(brand),u32(0),txt(brand)),...caixa('mdat',new Array(mdat).fill(1)),...caixa('moov',mvhd,...traks)]);
}
const digest=async(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');

test('qualidades cabem no limite de mídia da página: tempo máximo por bitrate, H.264 no iPhone',()=>{
 for(const q of QUALIDADES){const s=duracaoMaximaSeg(q);assert.ok((q.bitrate+160000)*s/8<=LIMITE_VIDEO_BYTES,q.id);assert.ok(s>=60)}
 assert.ok(LIMITE_VIDEO_BYTES<LIMITE_MIDIA_PAGINA_BYTES);
 assert.equal(duracaoMaximaSeg(qualidade('normal')),170);assert.equal(duracaoMaximaSeg(qualidade('economica')),526);assert.equal(qualidade('x').id,'normal');
 const ios=opcoesGravacao(qualidade('normal'),'ios'),and=opcoesGravacao(qualidade('normal'),'android');
 assert.equal(ios.codec,'avc1');assert.equal(and.codec,undefined);assert.equal(ios.maxFileSize,LIMITE_VIDEO_BYTES);assert.equal(and.maxDuration,170);
});

test('fases: gravar, pausar, continuar, parar, assistir, regravar e salvar só quando valem',()=>{
 let f=proximaFaseVideo('pronto','gravar');assert.equal(f,'gravando');f=proximaFaseVideo(f,'pausar');assert.equal(f,'pausado');f=proximaFaseVideo(f,'continuar');
 f=proximaFaseVideo(f,'parar');assert.equal(f,'parando');f=proximaFaseVideo(f,'terminou');assert.equal(f,'gravado');f=proximaFaseVideo(f,'assistir');assert.equal(f,'assistindo');
 assert.equal(proximaFaseVideo(f,'pararAssistir'),'gravado');assert.equal(proximaFaseVideo(f,'salvar'),'pronto');assert.equal(proximaFaseVideo('gravado','regravar'),'pronto');
 // limite de tempo/tamanho: a câmera termina sozinha durante a gravação
 assert.equal(proximaFaseVideo('gravando','terminou'),'gravado');assert.equal(proximaFaseVideo('parando','falhou'),'pronto');
 assert.throws(()=>proximaFaseVideo('pronto','salvar'));assert.throws(()=>proximaFaseVideo('gravando','assistir'));
 assert.equal(podeFazerVideo('gravando','pausar',false),false);assert.equal(podeFazerVideo('gravando','pausar',true),true);
 assert.equal(podeTrocarCamera('pronto'),true);assert.equal(podeTrocarCamera('gravando'),false);assert.equal(podeTrocarCamera('pausado'),false);
});

test('nome, arquivo e relógio',()=>{
 assert.equal(nomeVideo(new Date(2026,11,22,9,5)),'Meu vídeo 22-12-2026 09h05');assert.equal(nomeVideo(new Date(2026,0,2,14,30),' Página  3 '),'Página 3 02-01-2026 14h30');
 assert.equal(limparNomeVideo('  ','Sugestão'),'Sugestão');
 assert.equal(arquivoDoVideo('Aula 1: introdução','abcdef12-3456-4789-8abc-def012345678','mov'),'Aula 1 introducao abcdef12.mov');assert.throws(()=>arquivoDoVideo('x','../..','mp4'));
 assert.equal(relogioVideo(125000),'2:05');
});

test('confere o vídeo pelo conteúdo: MP4 do Android e QuickTime do iPhone, imagem, som, codec e duração',()=>{
 const a=conferirVideo(video());assert.equal(a.recipiente,'mp4');assert.equal(a.duracaoMs,5000);assert.equal(a.temSom,true);assert.equal(a.codecImagem,'avc1');assert.equal(a.codecSom,'mp4a');assert.equal(avisoDoVideo(a),'');
 const i=conferirVideo(video({brand:'qt  '}));assert.equal(i.recipiente,'mov');
 const mudo=conferirVideo(video({som:false}));assert.equal(mudo.temSom,false);assert.match(avisoDoVideo(mudo),/sem som/);
 assert.match(avisoDoVideo(conferirVideo(video({codecImagem:'hvc1'}))),/não H.264/);
 assert.throws(()=>conferirVideo(video({imagem:false})),/não pôde ser lido|sem imagem|não tem imagem/);
 assert.throws(()=>conferirVideo(video({ms:500})),/curto/);assert.throws(()=>conferirVideo(new Uint8Array(10)),/vazio/);
 assert.throws(()=>conferirVideo(Uint8Array.from([...video()].map((v,k)=>k>=4&&k<8?0:v))),/não é um vídeo/);
});

test('teleprompter: tempo de leitura, velocidade e posição (atraso inicial e fim do texto)',()=>{
 const roteiro='palavra '.repeat(130).trim();assert.equal(contarPalavras(roteiro),130);assert.equal(contarPalavras('  '),0);
 const leitura=tempoDeLeituraMs(roteiro,130);assert.equal(leitura,60000);assert.equal(tempoDeLeituraMs('',130),0);
 const v=velocidadeRolagem(2000,400,leitura);assert.ok(Math.abs(v-(2000-140)/60)<1e-9);assert.equal(velocidadeRolagem(100,400,leitura),0);
 assert.equal(posicaoRolagem(1000,v,2000,400),0);assert.ok(Math.abs(posicaoRolagem(31500,v,2000,400)-30*v)<1e-6);assert.equal(posicaoRolagem(999999,v,2000,400),1860);assert.equal(posicaoRolagem(5000,0,2000,400),0);
});

test('índice de vídeos: acrescenta, ignora entradas estragadas e apaga',()=>{
 const g:VideoGravado={id:'abcdef12-3456-4789-8abc-def012345678',nome:'Aula 1',arquivo:'Aula 1 abcdef12.mov',recipiente:'mov',duracaoMs:5000,bytes:900000,temSom:true,criadoEm:10};
 const h={...g,id:'bbbbbbbb-3456-4789-8abc-def012345678',arquivo:'Aula 2 bbbbbbbb.mp4',recipiente:'mp4' as const,nome:'Aula 2',criadoEm:20};
 let l=acrescentarVideo([],g);l=acrescentarVideo(l,h);assert.throws(()=>acrescentarVideo(l,g),/repetido/);assert.throws(()=>acrescentarVideo(l,{...g,id:'cccccccc-1',arquivo:'../x.mov'}));
 assert.throws(()=>acrescentarVideo([],{...g,id:'dddddddd-1',arquivo:'x dddddddd.mp4'}));
 const texto=JSON.stringify({versao:1,videos:[...JSON.parse(escreverIndiceVideos(l)).videos,{id:'x'},null]});
 assert.deepEqual(lerIndiceVideos(texto).map(x=>x.id),[h.id,g.id]);assert.deepEqual(lerIndiceVideos('{'),[]);assert.deepEqual(removerVideo(l,h.id).map(x=>x.id),[g.id]);
});

test('Criar meu PDF Animado: o vídeo vira mídia da página aceita pelo leitor (MP4 e QuickTime)',async()=>{
 const bytes=video(),mov=video({brand:'qt  '});
 const m=midiaDaPagina({nome:'Aula 1'},2,bytes);assert.equal(m.kind,'video');assert.equal(m.pageIndex,2);assert.equal(m.title,'Meu vídeo · Aula 1');
 const lote=await buildPageMediaBatch(5,[m,midiaDaPagina({nome:'iPhone'},3,mov)],digest);
 assert.equal(lote.videoClips.length,2);assert.equal(lote.audioTracks.length,0);
 const manifest={pageCount:5,videoClips:lote.videoClips};assert.deepEqual(selectPageMedia(manifest,2).map(x=>x.kind),['video']);assert.equal(selectPageMedia(manifest,2)[0].title,'Meu vídeo · Aula 1');
 assert.throws(()=>midiaDaPagina({nome:'x'},-1,bytes));assert.throws(()=>midiaDaPagina({nome:'x'},0,new Uint8Array(LIMITE_MIDIA_PAGINA_BYTES+1)),/64 MB/);
 assert.equal(cabeNoPdf([{bytes:new Uint8Array(100)}],128*1024*1024-100),true);assert.equal(cabeNoPdf([{bytes:new Uint8Array(101)}],128*1024*1024-100),false);
});

test('Animar: o vídeo vira faixa de vídeo válida na linha do tempo e aparece no tempo certo',()=>{
 const c=clipeVideoAnimar({nome:'Abertura',duracaoMs:4000},'id-1','file:///doc/animation-media-1.mov',1000.4);
 assert.equal(c.kind,'VIDEO');assert.equal(c.startMs,1000);assert.equal(c.title,'Meu vídeo · Abertura');
 assert.deepEqual(validateTimedAudio(6000,[c]),[c]);assert.throws(()=>validateTimedAudio(4000,[c]));
 assert.equal(foregroundVideo([c],2000)?.id,'id-1');assert.equal(foregroundVideo([c],5500),null);
 assert.throws(()=>clipeVideoAnimar({nome:'x',duracaoMs:10},'i','https://a/x.mp4',0));
});

test('Reprodutor: o vídeo entra na biblioteca como vídeo com a extensão real',()=>{
 const id='abcdef12-3456-4789-8abc-def012345678';
 const r=libraryItem(id,nomeNaBiblioteca({nome:'Aula 1',recipiente:'mov'}),'video/mp4')!;assert.equal(r.kind,'video');assert.equal(r.file,id+'.mov');
 const a=libraryItem(id,nomeNaBiblioteca({nome:'Aula 1',recipiente:'mp4'}),'video/mp4')!;assert.equal(a.file,id+'.mp4');
 assert.doesNotThrow(()=>validateLibrary({version:1,revision:1,items:[{...r,durationMs:5000}]}));
});
