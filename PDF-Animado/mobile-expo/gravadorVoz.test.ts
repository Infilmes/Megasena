import test from 'node:test';
import assert from 'node:assert/strict';
import {PRESET_GRAVACAO,proximaFase,podeFazer,nomeGravacao,limparNome,arquivoDaGravacao,relogio,nivelDoMedidor,conferirGravacao,lerIndice,escreverIndice,acrescentarGravacao,removerGravacao,renomearGravacao,clipeAnimar,MINHA_VOZ,type Gravacao} from './gravadorVoz.ts';
import {attachNarration,isGeneratedNarration,isPageNarration,ownVoiceTitle} from './pdfAnimadoNarration.ts';
import {wav16} from './vozTexto.ts';
import {validateTimedAudio} from './timedAudio.ts';

const wav=(ms:number,rate=44100)=>wav16(Float32Array.from({length:Math.round(rate*ms/1000)},(_,i)=>Math.sin(i/7)*.2),rate);
/** AAC cru em ADTS (o que o Android grava): quadros de 1024 amostras a 44,1 kHz. */
function adts(frames:number){const len=20,out=new Uint8Array(frames*len);for(let f=0;f<frames;f++){const o=f*len;out[o]=0xff;out[o+1]=0xf1;out[o+2]=(1<<6)|(4<<2);out[o+3]=(1<<6)|((len>>11)&3);out[o+4]=(len>>3)&0xff;out[o+5]=((len&7)<<5)|0x1f;out[o+6]=0xfc}return out}

test('preset grava WAV PCM 16 bits mono no iPhone e AAC ADTS no Android, com medidor',()=>{
 assert.equal(PRESET_GRAVACAO.ios.outputFormat,'lpcm');assert.equal(PRESET_GRAVACAO.ios.extension,'.wav');assert.equal(PRESET_GRAVACAO.ios.linearPCMBitDepth,16);assert.equal(PRESET_GRAVACAO.ios.linearPCMIsFloat,false);
 assert.equal(PRESET_GRAVACAO.android.outputFormat,'aac_adts');assert.equal(PRESET_GRAVACAO.android.extension,'.aac');assert.equal(PRESET_GRAVACAO.numberOfChannels,1);assert.equal(PRESET_GRAVACAO.isMeteringEnabled,true);
});

test('fases: gravar, pausar, continuar, parar, ouvir, regravar e salvar só quando valem',()=>{
 let f=proximaFase('pronto','gravar');assert.equal(f,'gravando');f=proximaFase(f,'pausar');assert.equal(f,'pausado');f=proximaFase(f,'continuar');assert.equal(f,'gravando');
 f=proximaFase(f,'parar');assert.equal(f,'gravado');f=proximaFase(f,'ouvir');assert.equal(f,'tocando');f=proximaFase(f,'pararOuvir');assert.equal(f,'gravado');
 assert.equal(proximaFase(f,'regravar'),'pronto');assert.equal(proximaFase(f,'salvar'),'pronto');assert.equal(proximaFase('pausado','regravar'),'pronto');
 assert.throws(()=>proximaFase('pronto','salvar'));assert.throws(()=>proximaFase('gravando','ouvir'));assert.equal(podeFazer('gravando','salvar'),false);assert.equal(podeFazer('pausado','parar'),true);
});

test('nome, arquivo, relógio e medidor',()=>{
 assert.equal(nomeGravacao(new Date(2026,11,21,9,5)),'Minha voz 21-12-2026 09h05');assert.equal(nomeGravacao(new Date(2026,0,2,14,30),'  Página  3 '),'Página 3 02-01-2026 14h30');
 assert.equal(limparNome('   ','Sugestão'),'Sugestão');assert.equal(limparNome(' Capítulo\n 1 ','x'),'Capítulo 1');
 assert.equal(arquivoDaGravacao('Narração: página 1/2','abcdef12-3456-4789-8abc-def012345678','wav'),'Narracao pagina 12 abcdef12.wav');assert.throws(()=>arquivoDaGravacao('x','../..','wav'));
 assert.equal(relogio(65400),'1:05');assert.equal(relogio(-3),'0:00');assert.equal(nivelDoMedidor(undefined),0);assert.equal(nivelDoMedidor(0),1);assert.equal(nivelDoMedidor(-30),.5);assert.equal(nivelDoMedidor(-160),0);
});

test('duração vem do cabeçalho do arquivo gravado (WAV do iPhone e AAC ADTS do Android); vazio e curto são recusados',()=>{
 const w=conferirGravacao(wav(2500));assert.equal(w.formato,'wav');assert.equal(w.duracaoMs,2500);
 const a=conferirGravacao(adts(431));assert.equal(a.formato,'aac');assert.equal(a.duracaoMs,Math.floor(431*1024*1000/44100));
 assert.throws(()=>conferirGravacao(new Uint8Array(10)),/vazia/);assert.throws(()=>conferirGravacao(wav(100)),/curta/);assert.throws(()=>conferirGravacao(new Uint8Array(200).fill(7)),/não pôde ser lido/);
});

test('índice de gravações: acrescenta, ignora entradas estragadas, renomeia e apaga',()=>{
 const g:Gravacao={id:'abcdef12-3456-4789-8abc-def012345678',nome:'Minha voz',arquivo:'Minha voz abcdef12.wav',formato:'wav',duracaoMs:2500,bytes:220544,criadoEm:10};
 const h={...g,id:'bbbbbbbb-3456-4789-8abc-def012345678',arquivo:'Outra bbbbbbbb.aac',formato:'aac' as const,nome:'Outra',criadoEm:20};
 let l=acrescentarGravacao([],g);l=acrescentarGravacao(l,h);assert.throws(()=>acrescentarGravacao(l,g),/repetida/);assert.throws(()=>acrescentarGravacao(l,{...g,id:'cccccccc-1',arquivo:'../x.wav'}));
 const texto=JSON.stringify({versao:1,gravacoes:[...JSON.parse(escreverIndice(l)).gravacoes,{id:'x'},null,{...g}]});
 assert.deepEqual(lerIndice(texto).map(x=>x.id),[h.id,g.id]);assert.deepEqual(lerIndice('{estragado'),[]);assert.deepEqual(lerIndice(null),[]);
 assert.equal(renomearGravacao(l,g.id,' Nova ').find(x=>x.id===g.id)!.nome,'Nova');assert.deepEqual(removerGravacao(l,h.id).map(x=>x.id),[g.id]);
});

test('Animar: a gravação vira faixa de narração válida na linha do tempo',()=>{
 const c=clipeAnimar({nome:'Abertura',duracaoMs:4200,formato:'wav'},'id-1','file:///doc/animation-media-1.wav',1234.6);
 assert.equal(c.kind,'NARRATION');assert.equal(c.startMs,1235);assert.equal(c.sourceOutMs,4200);assert.equal(c.title,'Minha voz · Abertura');
 assert.deepEqual(validateTimedAudio(10000,[c]),[c]);assert.throws(()=>validateTimedAudio(5000,[c]));
 assert.throws(()=>clipeAnimar({nome:'x',duracaoMs:10,formato:'wav'},'i','file:///a.aac',0));assert.throws(()=>clipeAnimar({nome:'x',duracaoMs:10,formato:'wav'},'i','https://a/x.wav',0));
});

test('PDF Animado: a própria voz vira a narração da página e substitui a narração anterior daquela página',()=>{
 const tts=attachNarration([],1,107,wav(800,24000));assert.equal(isGeneratedNarration(tts[0]),true);
 const minha=attachNarration(tts,1,MINHA_VOZ,wav(1500));assert.equal(minha.length,1);assert.equal(minha[0].title,ownVoiceTitle(1));assert.equal(isGeneratedNarration(minha[0]),false);assert.equal(isPageNarration(minha[0]),true);
 const android=attachNarration(minha,1,MINHA_VOZ,adts(100));assert.equal(android.length,1);assert.equal(android[0].bytes.length,2000);
 const volta=attachNarration(android,1,103,wav(800,24000));assert.equal(volta.length,1);assert.equal(volta[0].title,'Narração · Voz Homem, conversa 2 · página 2');
 assert.throws(()=>attachNarration([],0,MINHA_VOZ,new Uint8Array(200).fill(1)));assert.throws(()=>attachNarration([],0,107,adts(50)));
});
