// Linha do tempo da tela "Criar meu PDF Animado": reprodução página a página.
// Cada página fica PAGE_PLAYBACK_MS na prévia (regra dos quatro segundos da proprietária).
export const PAGE_PLAYBACK_MS=4000;
const pageOK=(count:number)=>Number.isSafeInteger(count)&&count>=1&&count<=100000;
export function playbackTotalMs(count:number,pageMs=PAGE_PLAYBACK_MS){if(!pageOK(count)||!(pageMs>0))throw Error('Linha do tempo inválida.');return count*pageMs}
/** Posição global (ms) para a página ativa (1..count) e o tempo já decorrido dentro dela. */
export function playbackPositionMs(page:number,withinMs:number,count:number,pageMs=PAGE_PLAYBACK_MS){const total=playbackTotalMs(count,pageMs);const p=Number.isSafeInteger(page)?Math.min(count,Math.max(1,page)):1;return Math.min(total,(p-1)*pageMs+Math.min(pageMs,Math.max(0,Number.isFinite(withinMs)?withinMs:0)))}
/** Página (1..count) e tempo dentro dela para uma posição global. */
export function playbackPageAt(positionMs:number,count:number,pageMs=PAGE_PLAYBACK_MS){const total=playbackTotalMs(count,pageMs);const t=Math.min(total,Math.max(0,Number.isFinite(positionMs)?positionMs:0));const page=Math.min(count,Math.floor(t/pageMs)+1);return {page,withinMs:t-(page-1)*pageMs,ended:t>=total}}
/** Avanço de um tique: devolve a próxima página e se a reprodução terminou. */
export function playbackStep(page:number,withinMs:number,deltaMs:number,count:number,pageMs=PAGE_PLAYBACK_MS){return playbackPageAt(playbackPositionMs(page,withinMs,count,pageMs)+Math.max(0,deltaMs),count,pageMs)}
export function formatClock(ms:number){const s=Math.max(0,Math.floor((Number.isFinite(ms)?ms:0)/1000)),h=Math.floor(s/3600),m=Math.floor(s/60)%60,ss=s%60;const two=(n:number)=>String(n).padStart(2,'0');return (h?h+':':'')+two(m)+':'+two(ss)}
