// Regras da playlist do Reprodutor: repetir (desligado, todas, esta), próxima/anterior e o que tocar ao terminar.
// Também lê e grava as preferências do reprodutor (repetir, velocidade e volume) com validação.
export type RepeatMode='off'|'all'|'one';
export const REPEAT_MODES:readonly RepeatMode[]=['off','all','one'];
export const PLAYBACK_RATES:readonly number[]=[.5,.75,1,1.25,1.5,2];
export const repeatLabel=(m:RepeatMode)=>m==='off'?'Repetir: desligado':m==='all'?'Repetir: todas':'Repetir: esta';
export const nextRepeat=(m:RepeatMode):RepeatMode=>REPEAT_MODES[(REPEAT_MODES.indexOf(m)+1)%REPEAT_MODES.length];

/** Índice ao tocar Próximo (+1) ou Anterior (−1). Com "repetir todas" a lista dá a volta; sem item válido, −1. */
export function stepIndex(index:number,length:number,delta:-1|1,mode:RepeatMode){
 if(!Number.isSafeInteger(length)||length<1||!Number.isSafeInteger(index)||index<0||index>=length)return -1;
 const next=index+delta;
 if(next>=0&&next<length)return next;
 return mode==='all'?(next+length)%length:-1;
}

/** O que fazer quando a mídia atual chega ao fim: repetir a mesma, abrir outra ou parar (−1). */
export function indexAfterEnd(index:number,length:number,mode:RepeatMode){
 if(!Number.isSafeInteger(length)||length<1||!Number.isSafeInteger(index)||index<0||index>=length)return -1;
 if(mode==='one')return index;
 return stepIndex(index,length,1,mode);
}

export type PlayerPrefs={repeat:RepeatMode;rate:number;volume:number};
export const defaultPrefs=():PlayerPrefs=>({repeat:'off',rate:1,volume:1});
/** Lê preferências salvas; qualquer valor fora do permitido volta ao padrão, sem derrubar a tela. */
export function parsePlayerPrefs(text:string|null|undefined):PlayerPrefs{
 const base=defaultPrefs();
 if(!text||text.length>4096)return base;
 let raw:unknown;try{raw=JSON.parse(text)}catch{return base}
 if(!raw||typeof raw!=='object')return base;
 const r=raw as Partial<PlayerPrefs>;
 return {
  repeat:REPEAT_MODES.includes(r.repeat as RepeatMode)?r.repeat as RepeatMode:base.repeat,
  rate:PLAYBACK_RATES.includes(r.rate as number)?r.rate as number:base.rate,
  volume:typeof r.volume==='number'&&Number.isFinite(r.volume)&&r.volume>=0&&r.volume<=1?r.volume:base.volume,
 };
}
export const serializePlayerPrefs=(p:PlayerPrefs)=>JSON.stringify(parsePlayerPrefs(JSON.stringify(p)));
