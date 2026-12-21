import test from 'node:test';
import assert from 'node:assert/strict';
import {indexAfterEnd,nextRepeat,parsePlayerPrefs,repeatLabel,serializePlayerPrefs,stepIndex,PLAYBACK_RATES} from './mediaPlaylist.ts';
import {cuesToSrt,evenCues,segmentsToCues} from './mediaSubtitleGen.ts';
import {parseLocalSubtitles,subtitlesAt} from './mediaSubtitles.ts';
import {moveLibraryItem,type LibraryItem} from './mediaLibrary.ts';

test('repetir alterna desligado → todas → esta → desligado, com rótulo em português',()=>{
 assert.equal(nextRepeat('off'),'all');assert.equal(nextRepeat('all'),'one');assert.equal(nextRepeat('one'),'off');
 assert.equal(repeatLabel('all'),'Repetir: todas');assert.equal(repeatLabel('one'),'Repetir: esta');
});

test('próximo/anterior: para nas pontas sem repetir e dá a volta com "repetir todas"',()=>{
 assert.equal(stepIndex(0,3,1,'off'),1);assert.equal(stepIndex(2,3,1,'off'),-1);assert.equal(stepIndex(0,3,-1,'off'),-1);
 assert.equal(stepIndex(2,3,1,'all'),0);assert.equal(stepIndex(0,3,-1,'all'),2);
 assert.equal(stepIndex(1,3,1,'one'),2);assert.equal(stepIndex(-1,3,1,'all'),-1);assert.equal(stepIndex(0,0,1,'all'),-1);
});

test('ao terminar: abre a seguinte, repete a mesma ou para no fim',()=>{
 assert.equal(indexAfterEnd(0,3,'off'),1);assert.equal(indexAfterEnd(2,3,'off'),-1);
 assert.equal(indexAfterEnd(2,3,'all'),0);assert.equal(indexAfterEnd(1,3,'one'),1);
 assert.equal(indexAfterEnd(0,1,'all'),0);assert.equal(indexAfterEnd(5,3,'all'),-1);
});

test('reordenar a playlist mantém os itens e respeita as pontas',()=>{
 const it=(id:string):LibraryItem=>({id,name:id,kind:'audio',file:id+'.mp3'});
 const list=[it('a'),it('b'),it('c')];
 assert.deepEqual(moveLibraryItem(list,'c',-1).map(x=>x.id),['a','c','b']);
 assert.deepEqual(moveLibraryItem(list,'a',-1).map(x=>x.id),['a','b','c']);
 assert.deepEqual(moveLibraryItem(list,'a',1).map(x=>x.id),['b','a','c']);
});

test('preferências: velocidade de 0,5x a 2x, volume 0–1 e repetir são validados',()=>{
 assert.deepEqual(PLAYBACK_RATES,[.5,.75,1,1.25,1.5,2]);
 assert.deepEqual(parsePlayerPrefs(serializePlayerPrefs({repeat:'all',rate:.5,volume:.3})),{repeat:'all',rate:.5,volume:.3});
 assert.deepEqual(parsePlayerPrefs('{"repeat":"x","rate":7,"volume":2}'),{repeat:'off',rate:1,volume:1});
 assert.deepEqual(parsePlayerPrefs('lixo'),{repeat:'off',rate:1,volume:1});
 assert.deepEqual(parsePlayerPrefs(null),{repeat:'off',rate:1,volume:1});
});

test('legenda gerada: palavras com tempo viram linhas curtas, SRT válido e lido pelo mesmo leitor',()=>{
 const seg=(s:number,e:number,t:string)=>({startTimeMillis:s,endTimeMillis:e,segment:t});
 const cues=segmentsToCues([seg(0,300,'Olá'),seg(320,700,'pessoal.'),seg(800,1100,'Hoje'),seg(1150,1500,'vamos'),seg(1550,1900,'ler'),seg(4000,4400,'Fim'),seg(4000,4400,'Fim')]);
 assert.deepEqual(cues.map(c=>c.text),['Olá pessoal.','Hoje vamos ler','Fim']);
 assert.ok(cues.every((c,i)=>c.endMs>c.startMs&&(i===0||cues[i-1].endMs<=c.startMs)));
 const srt=cuesToSrt(cues);
 const back=parseLocalSubtitles(srt);
 assert.equal(back.length,3);assert.equal(subtitlesAt(back,1.2),'Hoje vamos ler');assert.equal(subtitlesAt(back,4.1),'Fim');assert.equal(subtitlesAt(back,3),'');
 const longas=segmentsToCues(Array.from({length:30},(_,i)=>seg(i*200,i*200+180,'palavra')));
 assert.ok(longas.length>1&&longas.every(c=>c.text.length<=42&&c.endMs-c.startMs<=5000+700));
});

test('legenda sem tempos do aparelho: distribui o texto pela duração; vazio recusa',()=>{
 const c=evenCues('um dois três quatro cinco seis sete oito nove dez onze doze treze catorze quinze',10000);
 assert.ok(c.length>=2);assert.equal(c[0].startMs,0);assert.equal(c[c.length-1].endMs,10000);
 assert.equal(parseLocalSubtitles(cuesToSrt(c)).length,c.length);
 assert.deepEqual(evenCues('',5000),[]);assert.deepEqual(evenCues('a',0),[]);
 assert.throws(()=>cuesToSrt([]));
 assert.equal(cuesToSrt([{startMs:3723004,endMs:3724000,text:'x'}]),'1\n01:02:03,004 --> 01:02:04,000\nx\n');
});

test('gerar legenda: Android abaixo do 13 recebe aviso claro; iOS e Android 13+ seguem',async()=>{
 const {bloqueioLegendaGerada,modoReconhecimento}=await import('./mediaSubtitleGen.ts');
 assert.match(bloqueioLegendaGerada('android',32)!,/Android 13/);
 assert.equal(bloqueioLegendaGerada('android',33),null);assert.equal(bloqueioLegendaGerada('android',35),null);
 assert.equal(bloqueioLegendaGerada('ios','18.2'),null);assert.match(bloqueioLegendaGerada('android','x')!,/Android 13/);
 assert.deepEqual(modoReconhecimento(true,['en-US','pt-BR']),{noAparelho:true,aviso:null});
 assert.deepEqual(modoReconhecimento(true,['pt_BR']),{noAparelho:true,aviso:null});
 assert.deepEqual(modoReconhecimento(true,null),{noAparelho:true,aviso:null});
 const semPt=modoReconhecimento(true,['en-US']);assert.equal(semPt.noAparelho,false);assert.match(semPt.aviso!,/internet/);
 const sem=modoReconhecimento(false,null);assert.equal(sem.noAparelho,false);assert.match(sem.aviso!,/internet/);
});
