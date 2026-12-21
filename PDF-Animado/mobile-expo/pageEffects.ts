// Efeitos clássicos de entrada (mantidos na mesma ordem e com os mesmos quadros).
export const pageEffectKinds=['zoom','parallax','reveal','slide','fade'] as const;
// Folhear 3D: a página nova gira em torno da lombada (borda esquerda) até ficar plana.
export const pageTurnKinds=['flip3d'] as const;
export const allPageEffectKinds=[...pageEffectKinds,...pageTurnKinds] as const;
export type PageEffectKind=typeof allPageEffectKinds[number];
export type PageEffect={pageIndex:number;kind:PageEffectKind;durationMs:number};
const pageOK=(page:number,count:number)=>Number.isSafeInteger(page)&&page>=0&&page<count;
export function validatePageEffects(raw:unknown,count:number):PageEffect[]{
 if(!Number.isSafeInteger(count)||count<1||count>100000||!Array.isArray(raw)||raw.length>count)throw Error('Efeitos de página inválidos.');
 const seen=new Set<number>();for(const e of raw){if(!e||typeof e!=='object'||Object.keys(e).sort().join(',')!=='durationMs,kind,pageIndex'||!pageOK(e.pageIndex,count)||seen.has(e.pageIndex)||!(allPageEffectKinds as readonly string[]).includes(e.kind)||!Number.isSafeInteger(e.durationMs)||e.durationMs<150||e.durationMs>1000)throw Error('Efeito de página inválido.');seen.add(e.pageIndex)}
 return raw as PageEffect[];
}
export function pageEffectFor(raw:unknown,count:number,page:number){if(raw===undefined)return null;try{return validatePageEffects(raw,count).find(x=>x.pageIndex===page)??null}catch{return null}}
/** Duração padrão: o folhear precisa de mais tempo para o giro ser percebido. */
export const defaultPageEffectDuration=(kind:PageEffectKind)=>kind==='flip3d'?700:450;
export function updatePageEffect(raw:PageEffect[],count:number,page:number,kind:PageEffectKind|null,durationMs=kind?defaultPageEffectDuration(kind):450){if(!pageOK(page,count))throw Error('Página inválida.');const next=validatePageEffects(raw,count).filter(x=>x.pageIndex!==page);if(kind!==null)next.push({pageIndex:page,kind,durationMs});return validatePageEffects(next.sort((a,b)=>a.pageIndex-b.pageIndex),count)}
export function verifyPageEffects(raw:unknown,count:number,expected:PageEffect[]){if(JSON.stringify(validatePageEffects(raw??[],count))!==JSON.stringify(validatePageEffects(expected,count)))throw Error('Efeitos de página não restaurados.')}
/** Movimento reduzido: todo efeito (inclusive o folhear 3D) vira um fade curto, sem giro. */
export function effectivePageEffect(effect:PageEffect,reduced:boolean):PageEffect{return reduced?{...effect,kind:'fade',durationMs:Math.min(200,effect.durationMs)}:effect}
export function pageEffectFrame(kind:PageEffectKind,p:number){const t=Math.max(0,Math.min(1,Number.isFinite(p)?p:1)),q=1-t;
 if(t===1||kind==='flip3d')return {opacity:1,scale:1,x:0,y:0,cover:0};
 return {opacity:kind==='fade'?t:1,scale:kind==='zoom'?1-.08*q:kind==='parallax'?1+.035*q:1,x:kind==='slide'?-48*q:0,y:kind==='parallax'?18*q:0,cover:kind==='reveal'?q:0};
}
/** Ângulo inicial do folhear (graus). Não começa exatamente de perfil (90°) para não sumir no 1º quadro. */
export const PAGE_TURN_START_DEG=-88;
/** Quadro do folhear 3D em p∈[0,1]: giro em torno da lombada com sombra que some. Termina exatamente plano. */
export function pageTurnFrame(p:number){const t=Math.max(0,Math.min(1,Number.isFinite(p)?p:1));
 if(t===1)return {rotateY:0,shade:0,lift:1};
 const e=1-Math.pow(1-t,3); // mesma curva (cubic out) usada na tela
 return {rotateY:PAGE_TURN_START_DEG*(1-e),shade:.45*(1-e),lift:1+.02*Math.sin(Math.PI*e)};
}
/** Pontos para Animated.interpolate (progresso 0..1 → giro/sombra), amostrados da mesma função. */
export function pageTurnKeyframes(steps=8){const n=Math.max(2,Math.floor(steps)),input:number[]=[],rotate:string[]=[],shade:number[]=[],lift:number[]=[];
 for(let i=0;i<=n;i++){const p=i/n,f=pageTurnFrame(p);input.push(p);rotate.push(f.rotateY.toFixed(3)+'deg');shade.push(f.shade);lift.push(f.lift)}
 return {input,rotate,shade,lift};
}
/** Velocidades oferecidas na tela (ms). Ficam dentro do limite validado (150–1000). */
export const pageEffectSpeeds=['rapido','normal','lento'] as const;
export type PageEffectSpeed=typeof pageEffectSpeeds[number];
export const pageEffectSpeedLabel:Record<PageEffectSpeed,string>={rapido:'Rápido',normal:'Normal',lento:'Lento'};
export function pageEffectSpeedMs(kind:PageEffectKind,speed:PageEffectSpeed){const base=defaultPageEffectDuration(kind);return speed==='normal'?base:speed==='rapido'?Math.max(150,Math.round(base*.6)):Math.min(1000,Math.round(base*1.6))}
export function pageEffectSpeedOf(effect:PageEffect|null):PageEffectSpeed|null{if(!effect)return null;return pageEffectSpeeds.find(s=>pageEffectSpeedMs(effect.kind,s)===effect.durationMs)??null}
/** Muda só a duração do efeito já escolhido para a página. */
export function setPageEffectDuration(raw:PageEffect[],count:number,page:number,durationMs:number){const current=validatePageEffects(raw,count).find(x=>x.pageIndex===page);if(!current)throw Error('Escolha primeiro um efeito para esta página.');return updatePageEffect(raw,count,page,current.kind,durationMs)}
/** Transição do documento inteiro: aplica o mesmo efeito (ou nenhum) a todas as páginas. */
export function applyPageEffectToAll(count:number,kind:PageEffectKind|null,durationMs=kind?defaultPageEffectDuration(kind):450):PageEffect[]{if(!Number.isSafeInteger(count)||count<1||count>100000)throw Error('Quantidade de páginas inválida.');if(kind===null)return [];return validatePageEffects(Array.from({length:count},(_,pageIndex)=>({pageIndex,kind,durationMs})),count)}
/** Efeito que vale para todas as páginas, ou null quando as páginas diferem. */
export function uniformPageEffect(raw:PageEffect[],count:number):PageEffectKind|'none'|null{const list=validatePageEffects(raw,count);if(!list.length)return 'none';if(list.length!==count)return null;const k=list[0].kind;return list.every(x=>x.kind===k)?k:null}
export const pageEffectLabel:Record<PageEffectKind,string>={zoom:'Zoom',parallax:'Parallax',reveal:'Revelar',slide:'Deslizar',fade:'Fade',flip3d:'Folhear 3D'};
