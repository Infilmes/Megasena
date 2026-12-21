// Gera legenda a partir do reconhecimento de fala do próprio aparelho (trechos com início e fim em ms).
// O resultado vira SRT, que é gravado e lido pelo mesmo caminho das legendas importadas (mediaSubtitles.ts).
import type {SubtitleCue} from './mediaSubtitles';
export type SpeechSegment={startTimeMillis:number;endTimeMillis:number;segment:string};
const MAX_CHARS=42,MAX_MS=5000,GAP_MS=900,MIN_MS=700;

/** Agrupa palavras em linhas curtas: quebra em pausa longa, frase terminada, texto ou tempo demais. */
export function segmentsToCues(segments:readonly SpeechSegment[]):SubtitleCue[]{
 const ok=segments.filter(s=>s&&typeof s.segment==='string'&&s.segment.trim()&&Number.isFinite(s.startTimeMillis)&&Number.isFinite(s.endTimeMillis)&&s.startTimeMillis>=0)
  .map(s=>({start:Math.round(s.startTimeMillis),end:Math.max(Math.round(s.endTimeMillis),Math.round(s.startTimeMillis)+1),text:s.segment.trim().replace(/\s+/g,' ')}))
  .sort((a,b)=>a.start-b.start);
 // Resultados finais repetidos (reconhecimento contínuo) trazem o mesmo trecho duas vezes.
 const unique:typeof ok=[];for(const s of ok){const prev=unique[unique.length-1];if(prev&&prev.start===s.start&&prev.text===s.text)continue;unique.push(s)}
 const cues:SubtitleCue[]=[];let cur:{start:number;end:number;words:string[]}|null=null;
 const close=()=>{if(!cur)return;const text=cur.words.join(' ');cues.push({startMs:cur.start,endMs:Math.max(cur.end,cur.start+MIN_MS),text});cur=null};
 for(const s of unique){
  if(cur){const joined=(cur.words.join(' ')+' '+s.text).length;const prevWord=cur.words[cur.words.length-1];
   if(s.start-cur.end>GAP_MS||joined>MAX_CHARS||s.end-cur.start>MAX_MS||/[.!?…]$/.test(prevWord))close()}
  if(!cur)cur={start:s.start,end:s.end,words:[s.text]};else{cur.words.push(s.text);cur.end=Math.max(cur.end,s.end)}
 }
 close();
 // Sem sobreposição: cada linha termina antes da próxima começar.
 for(let i=0;i<cues.length-1;i++)if(cues[i].endMs>cues[i+1].startMs)cues[i].endMs=Math.max(cues[i].startMs+1,cues[i+1].startMs);
 return cues;
}

/** Quando o aparelho devolve só o texto, sem tempos: distribui as palavras pela duração (tempos aproximados). */
export function evenCues(text:string,durationMs:number):SubtitleCue[]{
 const words=text.trim().split(/\s+/).filter(Boolean);
 if(!words.length||!Number.isFinite(durationMs)||durationMs<=0)return [];
 const lines:string[]=[];let line='';
 for(const w of words){if(line&&(line+' '+w).length>MAX_CHARS){lines.push(line);line=w}else line=line?line+' '+w:w}
 if(line)lines.push(line);
 const per=durationMs/lines.length;
 return lines.map((t,i)=>({startMs:Math.round(i*per),endMs:Math.max(Math.round(i*per)+1,Math.round((i+1)*per)),text:t}));
}

function srtTime(ms:number){const t=Math.max(0,Math.round(ms));const h=Math.floor(t/3600000),m=Math.floor(t/60000)%60,s=Math.floor(t/1000)%60,r=t%1000;
 return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')+','+String(r).padStart(3,'0')}
export function cuesToSrt(cues:readonly SubtitleCue[]){
 if(!cues.length)throw Error('Nenhuma fala reconhecida para criar a legenda.');
 return cues.map((c,i)=>(i+1)+'\n'+srtTime(c.startMs)+' --> '+srtTime(c.endMs)+'\n'+c.text).join('\n\n')+'\n';
}

/** Ler arquivo no reconhecimento de fala do Android exige Android 13 (API 33). Devolve a mensagem de bloqueio ou null. */
export function bloqueioLegendaGerada(os:string,versao:number|string):string|null{
 if(os!=='android')return null;
 const api=typeof versao==='number'?versao:Number(versao);
 return Number.isFinite(api)&&api>=33?null:'Gerar legenda pela fala precisa do Android 13 ou mais novo. Neste aparelho, importe um arquivo SRT ou VTT.';
}
const ptBR=(l:string)=>/^pt[-_]BR$/i.test(l.trim());
/** No aparelho quando ele suporta e tem o português do Brasil instalado; senão usa a internet e avisa. */
export function modoReconhecimento(suporta:boolean,instalados:readonly string[]|null):{noAparelho:boolean;aviso:string|null}{
 if(suporta&&(instalados===null||instalados.some(ptBR)))return {noAparelho:true,aviso:null};
 return {noAparelho:false,aviso:suporta
  ?'O português do Brasil não está instalado para reconhecer sem internet neste aparelho. A legenda vai usar a internet; o som do vídeo é enviado ao serviço de fala do sistema.'
  :'Este aparelho não reconhece fala sem internet. A legenda vai usar a internet; o som do vídeo é enviado ao serviço de fala do sistema.'};
}
