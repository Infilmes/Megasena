import { EmbeddedNarrationPlayer, completeVoices, reviewVoices, type Publication } from './embeddedNarration.ts';
const section=document.createElement('section');section.className='card';section.id='embedded-narration';
const heading=document.createElement('h2');heading.className='section-title';heading.textContent='Narração incorporada offline';
const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Abra um PDF com narração completa.';
const select=document.createElement('select');select.setAttribute('aria-label','Narrador incorporado');select.disabled=true;
const play=document.createElement('button');play.textContent='Ouvir página';play.className='btn-secondary';play.disabled=true;
const pause=document.createElement('button');pause.textContent='Pausar';pause.className='btn-secondary';
const rewind=document.createElement('button');rewind.textContent='Voltar 15 s';rewind.className='btn-secondary';
const rate=document.createElement('select');rate.setAttribute('aria-label','Velocidade da narração');
for(const value of [0.75,1,1.25,1.5,2]){const option=document.createElement('option');option.value=String(value);option.textContent=value+'×';rate.append(option)}rate.value='1';
const audio=document.createElement('audio');audio.controls=true;audio.preload='metadata';audio.style.width='100%';
section.append(heading,status,select,play,pause,rewind,rate,audio);
document.querySelector('.viewer-shell aside')?.append(section);
const player=new EmbeddedNarrationPlayer(audio,s=>status.textContent=s);
let publication:Publication|null=null,pageIndex=0,reviewMode=false;
let tracks:ReturnType<typeof completeVoices>=[];
function updatePlay(){play.disabled=!tracks.some(group=>group[0].voiceId===select.value&&group.some(t=>t.pageIndex===pageIndex));}
window.addEventListener('pdfanimado:reader-state',event=>{
  const detail=(event as CustomEvent<{publication:Publication|null;pageIndex:number}>).detail;
  pageIndex=detail.pageIndex;
  if(publication===detail.publication){updatePlay();return;} // visual navigation never stops audio
  publication=detail.publication;player.setPublication(publication);
  select.replaceChildren();
  reviewMode=publication?.manifest.reviewOnly===true&&publication.manifest.releaseApproved===false;
  const voices=publication?(reviewMode?reviewVoices(publication):completeVoices(publication)):[];tracks=voices;
  play.textContent=reviewMode?'Ouvir trecho aprovado (revisão)':'Ouvir página';
  for(const tracks of voices){const o=document.createElement('option');o.value=tracks[0].voiceId;o.textContent=tracks[0].voiceName;select.append(o)}
  select.disabled=voices.length===0;updatePlay();
  if(voices.length){player.selectVoice(select.value,reviewMode);status.textContent=reviewMode?'Revisão privada: apenas trechos aprovados; cobertura integral não confirmada.':'Narração incorporada disponível.'}
  else status.textContent='Nenhum narrador com cobertura integral neste documento.';
});
select.addEventListener('change',()=>{player.selectVoice(select.value,reviewMode);updatePlay()});
play.addEventListener('click',()=>{window.speechSynthesis?.cancel();void player.playPage(pageIndex)});
pause.addEventListener('click',()=>player.pause());rewind.addEventListener('click',()=>player.rewind15());
rate.addEventListener('change',()=>player.setRate(Number(rate.value)));
document.getElementById('speak-btn')?.addEventListener('click',()=>player.pause());
window.addEventListener('pagehide',()=>player.dispose());
