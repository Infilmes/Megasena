import {validateTimedAudio,type TimedAudio} from './timedAudio.ts';
import {PERSONAGENS,type Personagem} from './telaoCena.ts';
import {validarCenaCriada,type CenaCriada} from './telaoCriado.ts';
// Port of TimelineEngine.kt: deterministic millisecond animation.
export const properties=['x','y','scale','rotation','opacity'] as const;
export type Property=typeof properties[number];
export type Easing='linear'|'in'|'out'|'inout';
export type Curve=[number,number,number,number];
export type Key={time:number;value:number;ease:Easing;curve?:Curve};
export const effectTypes=['brilho','desfoque','vinheta','particulas'] as const;
export type EffectType=typeof effectTypes[number];
export type Effect={type:EffectType;amount:number};
export type Book3D={turns:number};
export type LayerKind='text'|'image'|'effect'|'book3d'|'depth3d'|'telao3d';
/** 3D a olho nu: foto (image) + mapa de profundidade em PNG cinza (map, file:///), intensidade e movimento automático. */
export const depthMotions=['orbita','balanco','aproximar'] as const;
export type Depth3D={amount:number;motion:typeof depthMotions[number];map:string};
/** Telão 3D: bicho 3D original (gato ou dragão) que sai da caixa do telão; a cena é calculada pelo tempo da camada. */
/** Telão 3D criado pela pessoa ("Criar meu Telão 3D"): a cena vai inteira aqui e a folha de imagens dos elementos em `image`. */
export type Telao3D={personagem:Personagem;criado?:undefined}|{criado:CenaCriada;personagem?:undefined};
export type Layer={id:string;name:string;text:string;image?:string;kind?:LayerKind;effect?:Effect;book?:Book3D;depth3d?:Depth3D;telao3d?:Telao3D;visible:boolean;/** Travada no editor do Animar: protege contra edição; não muda a reprodução. */locked?:boolean;start:number;end:number;tracks:Partial<Record<Property,Key[]>>};
export const aspects=['9:16','16:9','1:1','4:5'] as const;
export type Aspect=typeof aspects[number];
export const fpsOptions=[24,25,30,60] as const;
export type Settings={fps:number;background:string;aspect:Aspect};
export const defaultSettings=():Settings=>({fps:30,background:'#12334b',aspect:'9:16'});
/** posicao:'quadro' = x/y em fração do quadro (±1 na borda). Sem o campo = formato antigo (x×150 px, y×200 px), convertido por migrarPosicao. */
export type Timeline={duration:number;layers:Layer[];media?:TimedAudio[];settings?:Settings;posicao?:'quadro'};
export const blank=():Timeline=>({duration:10000,layers:[],posicao:'quadro'});
/** Caixa que o formato antigo assumia: palco de 330 px de altura (padrão do AnimationStage) com a proporção do projeto (9:16 sem Ajustes). */
export const CAIXA_ANTIGA_ALTURA=330;
export function caixaAntiga(t:Timeline){const [a,b]=(t.settings?.aspect??'9:16').split(':').map(Number);return {largura:CAIXA_ANTIGA_ALTURA*a/b,altura:CAIXA_ANTIGA_ALTURA}}
/** Converte uma linha do tempo do formato antigo (pixels) para a posição proporcional, sem mudar o enquadramento visual
 *  na caixa antiga. Idempotente: a marca posicao:'quadro' impede converter duas vezes. */
export function migrarPosicao(t:Timeline):Timeline{if(t.posicao==='quadro')return t;const c=caixaAntiga(t),fx=150/(c.largura/2),fy=200/(c.altura/2);
 const conv=(keys:Key[]|undefined,f:number)=>keys?.map(k=>({...k,value:k.value*f}));
 return {...t,posicao:'quadro',layers:t.layers.map(l=>l.tracks.x||l.tracks.y?{...l,tracks:{...l.tracks,...(l.tracks.x?{x:conv(l.tracks.x,fx)}:{}),...(l.tracks.y?{y:conv(l.tracks.y,fy)}:{})}}:l)}}
export function animationExample(): Timeline {
  const id = 'sample-title';
  const duration = 3000;
  const layer: Layer = {id, name:'Título de exemplo', text:'PDF Animado', visible:true, start:0, end:duration, tracks:{}};
  return preset({duration,layers:[layer],posicao:'quadro'},id,'Entrada',0);
}
export function validate(t:Timeline){if(!Number.isSafeInteger(t.duration)||t.duration<100||t.duration>3600000||!Array.isArray(t.layers)||t.layers.length>200||new Set(t.layers.map(l=>l.id)).size!==t.layers.length)throw Error('Linha do tempo inválida');validateTimedAudio(t.duration,t.media??[]);if(t.posicao!==undefined&&t.posicao!=='quadro')throw Error('Formato de posição inválido.');if(t.settings!==undefined)validateSettings(t.settings);for(const l of t.layers){validateExtras(l);if(!l.id||!Number.isSafeInteger(l.start)||!Number.isSafeInteger(l.end)||l.start<0||l.end<=l.start||l.end>t.duration||typeof l.text!=='string'||(l.image&&!l.image.startsWith('file:///')))throw Error('Camada inválida');for(const p of properties){const keys=l.tracks[p]??[];if(keys.length>10000||new Set(keys.map(k=>k.time)).size!==keys.length)throw Error('Chaves repetidas');for(const k of keys){if(!Number.isSafeInteger(k.time)||k.time<0||k.time>t.duration||!Number.isFinite(k.value)||(p==='scale'&&k.value<=0)||(p==='opacity'&&(k.value<0||k.value>1))||!['linear','in','out','inout'].includes(k.ease)||(k.curve&&(k.curve.length!==4||k.curve.some(x=>!Number.isFinite(x)||x<0||x>1))))throw Error('Chave inválida')}}}return t}
export function ease(x:number,e:Easing){x=Math.max(0,Math.min(1,x));return e==='in'?x**3:e==='out'?1-(1-x)**3:e==='inout'?x<.5?4*x**3:1-(-2*x+2)**3/2:x}
export function curve(x:number,c:Curve){if(x<=0||x>=1)return Math.min(1,Math.max(0,x));const cubic=(t:number,a:number,b:number)=>3*(1-t)**2*t*a+3*(1-t)*t*t*b+t**3;let lo=0,hi=1;for(let i=0;i<28;i++){const mid=(lo+hi)/2;if(cubic(mid,c[0],c[2])<x)lo=mid;else hi=mid}return cubic((lo+hi)/2,c[1],c[3])}
export function evaluate(keys:Key[]|undefined,time:number,fallback:number){const a=[...(keys??[])].sort((x,y)=>x.time-y.time);if(!a.length)return fallback;if(time<=a[0].time)return a[0].value;if(time>=a[a.length-1].time)return a[a.length-1].value;const i=a.findIndex(k=>k.time>=time),l=a[i-1],r=a[i],x=(time-l.time)/(r.time-l.time);return l.value+(r.value-l.value)*(l.curve?curve(x,l.curve):ease(x,l.ease))}
export function pose(l:Layer,time:number){const get=(p:Property,d:number)=>evaluate(l.tracks[p],time,d);return {x:get('x',0),y:get('y',0),scale:get('scale',1),rotation:get('rotation',0),opacity:get('opacity',1),visible:l.visible&&time>=l.start&&time<l.end}}
export function edit(t:Timeline,id:string,f:(l:Layer)=>Layer){if(!t.layers.some(l=>l.id===id))throw Error('Camada ausente');return validate({...t,layers:t.layers.map(l=>l.id===id?f(l):l)})}
export function put(t:Timeline,id:string,p:Property,k:Key){return edit(t,id,l=>({...l,tracks:{...l.tracks,[p]:[...(l.tracks[p]??[]).filter(x=>x.time!==k.time),k].sort((a,b)=>a.time-b.time)}}))}
export function removeKey(t:Timeline,id:string,p:Property,time:number){return edit(t,id,l=>({...l,tracks:{...l.tracks,[p]:(l.tracks[p]??[]).filter(k=>k.time!==time)}}))}
export function preset(t:Timeline,id:string,name:'Entrada'|'Fade'|'Girar'|'Zoom',start:number){const l=t.layers.find(x=>x.id===id);if(!l||start<l.start||start>=l.end)throw Error('Cursor fora da camada');const end=Math.min(l.end,start+1000),v=pose(l,start);const [p,a,b]:[Property,number,number]=name==='Entrada'?['x',v.x-.25,v.x]:name==='Fade'?['opacity',0,v.opacity]:name==='Girar'?['rotation',v.rotation,v.rotation+360]:['scale',v.scale*.65,v.scale];return edit(t,id,l=>({...l,tracks:{...l.tracks,[p]:[...(l.tracks[p]??[]).filter(k=>k.time<start||k.time>end),{time:start,value:a,ease:'inout'},{time:end,value:b,ease:'linear'}].sort((x,y)=>x.time-y.time)}}))}
export function reorder(t:Timeline,id:string,delta:number){const a=[...t.layers],i=a.findIndex(l=>l.id===id);if(i<0)throw Error('Camada ausente');a.splice(Math.max(0,Math.min(a.length-1,i+delta)),0,a.splice(i,1)[0]);return validate({...t,layers:a})}
export function duplicate(t:Timeline,id:string,newId:string){const a=[...t.layers],i=a.findIndex(l=>l.id===id);if(i<0)throw Error('Camada ausente');a.splice(i+1,0,{...a[i],id:newId,name:a[i].name+' (cópia)'});return validate({...t,layers:a})}
export function resize(t:Timeline,duration:number){const r=duration/t.duration;return validate({...t,duration,layers:t.layers.map(l=>({...l,start:Math.min(duration-1,Math.round(l.start*r)),end:Math.min(duration,Math.max(Math.round(l.start*r)+1,Math.round(l.end*r))),tracks:Object.fromEntries(properties.filter(p=>l.tracks[p]).map(p=>[p,[...new Map(l.tracks[p]!.map(k=>[Math.round(k.time*r),{...k,time:Math.round(k.time*r)}])).values()]]))}))})}

export function validateSettings(c:Settings){if(!c||typeof c!=='object'||!(fpsOptions as readonly number[]).includes(c.fps)||typeof c.background!=='string'||!/^#[0-9a-fA-F]{6}$/.test(c.background)||!(aspects as readonly string[]).includes(c.aspect))throw Error('Ajustes do projeto inválidos.');return c}
function validateExtras(l:Layer){const kind=l.kind??(l.image?'image':'text');if(l.locked!==undefined&&typeof l.locked!=='boolean')throw Error('Trava da camada inválida.');if(!['text','image','effect','book3d','depth3d','telao3d'].includes(kind))throw Error('Tipo de camada inválido.');
 if(kind==='telao3d'){const c=l.telao3d;if(c&&typeof c==='object'&&Object.keys(c).join()==='criado'){validarCenaCriada(c.criado);if(typeof l.image!=='string'||!l.image.startsWith('file:///'))throw Error('Telão 3D criado sem a folha de imagens.')}else if(!c||typeof c!=='object'||Object.keys(c).join()!=='personagem'||!(PERSONAGENS as readonly string[]).includes(c.personagem as string)||l.image!==undefined)throw Error('Telão 3D inválido.')}else if(l.telao3d!==undefined)throw Error('Telão 3D fora da camada própria.');
 if(kind==='effect'){const e=l.effect;if(!e||!(effectTypes as readonly string[]).includes(e.type)||!Number.isFinite(e.amount)||e.amount<0||e.amount>1)throw Error('Efeito inválido.')}else if(l.effect!==undefined)throw Error('Efeito fora de camada de efeito.');
 if(kind==='book3d'){const b=l.book;if(!b||!Number.isFinite(b.turns)||b.turns<.25||b.turns>10)throw Error('Livro 3D inválido.')}else if(l.book!==undefined)throw Error('Livro 3D fora da camada própria.');
 if(kind==='depth3d'){const d=l.depth3d;if(!d||!l.image||!Number.isFinite(d.amount)||d.amount<0||d.amount>1.5||!(depthMotions as readonly string[]).includes(d.motion)||typeof d.map!=='string'||!d.map.startsWith('file:///'))throw Error('3D a olho nu inválido.')}else if(l.depth3d!==undefined)throw Error('3D a olho nu fora da camada própria.')}
export const layerKind=(l:Layer):LayerKind=>l.kind??(l.image?'image':'text');
export const settingsOf=(t:Timeline):Settings=>t.settings??defaultSettings();
/** Tamanho de um quadro em ms para a taxa do projeto. */
export function frameMs(fps:number){if(!(fpsOptions as readonly number[]).includes(fps))throw Error('Quadros por segundo inválidos.');return 1000/fps}
/** Anda um quadro (dir=+1/-1) a partir do cursor, alinhando à grade de quadros e limitando à duração. */
// O cursor guarda ms inteiros; um tempo a até 0,5 ms de um quadro conta como esse quadro.
function frameIndex(time:number,f:number){const cur=time/f,r=Math.round(cur);return Math.abs(time-r*f)<=.5+1e-9?{at:r,exact:true}:{at:cur,exact:false}}
export function stepFrame(time:number,dir:1|-1,fps:number,duration:number){const f=frameMs(fps),i=frameIndex(time,f),frame=i.exact?i.at+dir:dir>0?Math.floor(i.at)+1:Math.ceil(i.at)-1;return Math.max(0,Math.min(duration,Math.round(frame*f)))}
/** Posição do cursor como mm:ss:qq e número do quadro. */
export function timecode(time:number,fps:number){const fi=frameIndex(time,frameMs(fps)),frame=fi.exact?fi.at:Math.floor(fi.at),total=Math.floor(frame/fps),pad=(n:number)=>String(n).padStart(2,'0');return {frame,label:pad(Math.floor(total/60))+':'+pad(total%60)+':'+pad(frame%fps)}}
/** Divide camada ou faixa de mídia no cursor. A segunda parte recebe newId. Movimento é preservado exatamente (chaves são absolutas). */
export function splitAt(t:Timeline,id:string,at:number,newId:string):Timeline{
 at=Math.round(at);if(t.layers.some(l=>l.id===newId)||(t.media??[]).some(c=>c.id===newId))throw Error('Identificador repetido.');
 const i=t.layers.findIndex(l=>l.id===id);
 if(i>=0){const l=t.layers[i];if(at<=l.start||at>=l.end)throw Error('Posicione o cursor dentro da camada para cortar.');const a=[...t.layers];a.splice(i,1,{...l,end:at},{...l,id:newId,name:l.name+' (parte 2)',start:at});return validate({...t,layers:a})}
 const media=t.media??[],j=media.findIndex(c=>c.id===id);if(j<0)throw Error('Selecione uma camada ou faixa para cortar.');
 const c=media[j],end=c.startMs+c.sourceOutMs-c.sourceInMs;if(at<=c.startMs||at>=end)throw Error('Posicione o cursor dentro da faixa para cortar.');if(media.length>=12)throw Error('Limite de faixas de áudio.');
 const cut=c.sourceInMs+at-c.startMs,m=[...media];m.splice(j,1,{...c,sourceOutMs:cut},{...c,id:newId,title:c.title.slice(0,229)+' (parte 2)',startMs:at,sourceInMs:cut});return validate({...t,media:m});
}
/** Muda a duração sem esticar o conteúdo: corta finais e chaves que passam do novo fim. */
export function setDuration(t:Timeline,duration:number){duration=Math.round(duration);if(!Number.isSafeInteger(duration)||duration<1000||duration>3600000)throw Error('Duração entre 1 s e 60 min.');
 const late=t.layers.find(l=>l.start>=duration);if(late)throw Error('A camada "'+late.name+'" começa depois do novo fim.');
 const clip=(t.media??[]).find(c=>c.startMs+c.sourceOutMs-c.sourceInMs>duration);if(clip)throw Error('A faixa "'+clip.title+'" passa do novo fim; corte-a antes.');
 return validate({...t,duration,layers:t.layers.map(l=>({...l,end:Math.min(l.end,duration),tracks:Object.fromEntries(properties.filter(p=>l.tracks[p]).map(p=>[p,l.tracks[p]!.filter(k=>k.time<=duration)]))}))})}
