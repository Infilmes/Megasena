import React,{useRef,useState,useEffect} from 'react';
import {View,Pressable,StyleSheet,StatusBar,Modal,Platform,Linking,useWindowDimensions} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useEvent} from 'expo';
import {useVideoPlayer,VideoView,VideoAirPlayButton,createVideoPlayer,type VideoThumbnail} from 'expo-video';
import {Image as NativeImage} from 'expo-image';
import {useAudioPlayer,useAudioPlayerStatus,createAudioPlayer} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import {Directory,File,FileMode,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import {strFromU8} from 'fflate';
import {emptyLibrary,loadLibrary,commitLibrary,libraryItem,moveLibraryItem,type LibrarySnapshot,type LibraryItem,type LibraryStore} from './mediaLibrary';
import {suportaDuracao,medirItem} from './mediaDuration';
import {leitorEmBlocos} from './midiaFormatos';
import {gravarCapa} from './midiaCapa';
import {executarAcao,acoesPara,rotuloDaAcao,type AcaoArquivo} from './compartilhar';
import {Tela,Cabecalho,TituloTela,Secao,Palco,Botao,Redondo,Grade,Deslizante,BarraInferior,Icone,T,cor,por,type NomeIcone} from './pmi/kit';
import {medidasDe} from './pmi/formato';
import {Acao,Progresso,Gaveta,ItemMidia} from './pmi/reprodutor';
import {StudioDrawer,NotificationsPanel} from './StudioHome';
import {avisar,avisosAtuais,assinarAvisos,lerTodos,naoLidos,type Aviso} from './studioNotifications';
import {retirarPedido} from './studioHandoff';
import {formatoDoItem,tipoDoItem,tituloDoItem,rotuloVelocidade,interpretarPedido} from './mediaStudioModel';
import {mediaRows} from './approvedStudioModel';
import type {StudioRoute} from './studioNavigation';
import {MAX_SUBTITLE_BYTES,parseLocalSubtitles,subtitlesAt,type SubtitleCue} from './mediaSubtitles';
import {PLAYBACK_RATES,indexAfterEnd,nextRepeat,parsePlayerPrefs,repeatLabel,serializePlayerPrefs,stepIndex,type RepeatMode} from './mediaPlaylist';
import {cuesToSrt,evenCues,segmentsToCues} from './mediaSubtitleGen';
import {transcreverArquivo,type TrabalhoLegenda} from './mediaSubtitleNative';
import {GravarVideoBiblioteca} from './GravarVideoBotoes';
import {nomeNaBiblioteca,type VideoGravado} from './gravadorVideo';
import EnviarTV from './EnviarTV';
type Item=LibraryItem&{uri:string};
// Duração e capa lidas do próprio arquivo, em partes (serve para arquivos grandes).
async function medirNoArquivo(row:LibraryItem,f:File):Promise<LibraryItem>{if(!suportaDuracao(row)||!f.exists||!Number.isSafeInteger(f.size)||f.size<=0)return row;let h:ReturnType<File['open']>|null=null;try{h=f.open(FileMode.ReadOnly);const handle=h;const {item,capa}=medirItem(row,leitorEmBlocos(f.size,(pos,n)=>{handle.offset=pos;return handle.readBytesSync(n)}));if(capa&&!row.cover){const nome=await gravarCapa(libraryDir(),row.id,capa);if(nome)return {...item,cover:nome}}return item}catch{return row}finally{try{h?.close()}catch{}}}
const espera=(ms:number)=>new Promise(r=>setTimeout(r,ms));
// Quando o arquivo não informa a duração, pergunta ao próprio reprodutor do sistema (AVFoundation/ExoPlayer).
async function inspecionarVideo(uri:string,precisaDuracao:boolean){const pl=createVideoPlayer({uri});try{for(let i=0;i<80&&pl.status!=='readyToPlay';i++){if(pl.status==='error')return {};await espera(100)}if(pl.status!=='readyToPlay')return {};const durationMs=precisaDuracao&&pl.duration>0?Math.round(pl.duration*1000):undefined;const t=await pl.generateThumbnailsAsync([Math.min(1,pl.duration/2)],{maxWidth:160,maxHeight:160}).catch(()=>[]);return {thumb:t[0] as VideoThumbnail|undefined,durationMs}}finally{try{pl.release()}catch{}}}
async function duracaoAudioNativa(uri:string){const pl=createAudioPlayer({uri});try{for(let i=0;i<80;i++){if(pl.isLoaded&&pl.duration>0)return Math.round(pl.duration*1000);await espera(100)}return undefined}finally{try{pl.remove()}catch{}}}
async function measuredItem(row:LibraryItem,f:File){return medirNoArquivo(row,f)}
const libraryDir=()=>new Directory(Paths.document,'pdfanimado-media-library-v1');
function mediaStore():LibraryStore{const dir=libraryDir();dir.create({idempotent:true,intermediates:true});return {read:slot=>{const f=new File(dir,'slot-'+slot+'.json');return f.exists?f.textSync():null},write:(slot,text)=>writeText(new File(dir,'slot-'+slot+'.json'),text)}}
function writeText(f:File,text:string){if(!f.exists)f.create();f.writeSync(text)}
const prefsFile=()=>new File(libraryDir(),'player-prefs.json');
const localItems=(snapshot:LibrarySnapshot):Item[]=>snapshot.items.map(i=>({...i,uri:new File(libraryDir(),i.file).uri}));
async function subtitleContents(file:File){
 if(!file.exists||!Number.isSafeInteger(file.size)||file.size<1||file.size>MAX_SUBTITLE_BYTES)throw Error('Arquivo de legenda indisponível ou acima do limite.');
 const bytes=await file.bytes();
 if(!bytes.length||bytes.length>MAX_SUBTITLE_BYTES)throw Error('Arquivo de legenda acima do limite.');
 const sha256=Array.from(new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256,Uint8Array.from(bytes))),b=>b.toString(16).padStart(2,'0')).join('');
 return {bytes,sha256,cues:parseLocalSubtitles(strFromU8(bytes))};
}
import {boundedPlaybackTime as clamp,playbackTimeLabel as format} from './playbackControls';
export default function MediaStudio({onBack,onNavigate}:{onBack:()=>void;onNavigate:(route:StudioRoute)=>void}){
 const [mode,setMode]=useState<'library'|'playlist'>('library'),[drawer,setDrawer]=useState(false),[panel,setPanel]=useState<'speed'|'subtitles'|'audio'|null>(null);
 const [captionFullscreen,setCaptionFullscreen]=useState(false);
 const [repeat,setRepeat]=useState<RepeatMode>('off'),[prefsReady,setPrefsReady]=useState(false),[gerando,setGerando]=useState<TrabalhoLegenda|null>(null);
 const [thumbs,setThumbs]=useState<Record<string,VideoThumbnail>>({});
 const [localSubtitles,setLocalSubtitles]=useState<{itemId:string;cues:SubtitleCue[]}|null>(null);
 const [ready,setReady]=useState(false),[menu,setMenu]=useState<string|null>(null);
 const [avisos,setAvisos]=useState<readonly Aviso[]>(avisosAtuais()),[avisosAbertos,setAvisosAbertos]=useState(false),[legendaPendente,setLegendaPendente]=useState<string|null>(null);
 useEffect(()=>{setAvisos(avisosAtuais());return assinarAvisos(l=>setAvisos(l))},[]);
 const snapshot=useRef<LibrarySnapshot>(emptyLibrary());
 const [items,setItems]=useState<Item[]>([]),[index,setIndex]=useState(-1),[message,setMessage]=useState('Importe arquivos locais de áudio ou vídeo.'),[rate,setRate]=useState(1),[volume,setVolume]=useState(1),[muted,setMuted]=useState(false),[loading,setLoading]=useState(false);
 const video=useVideoPlayer(null,p=>{p.timeUpdateEventInterval=.25;p.allowsExternalPlayback=true});
 const [sharing,setSharing]=useState(false),[tvAberta,setTvAberta]=useState(false),completing=useRef(false);
 const audio=useAudioPlayer(null),audioState=useAudioPlayerStatus(audio),view=useRef<VideoView>(null),generation=useRef(0),alive=useRef(true),serial=useRef<Promise<void>>(Promise.resolve());
 const item=items[index],isVideo=item?.kind==='video';
 const vTime=useEvent(video,'timeUpdate',{currentTime:0,currentLiveTimestamp:null,currentOffsetFromLive:null,bufferedPosition:0});
 const vPlaying=useEvent(video,'playingChange',{isPlaying:false});
 const vStatus=useEvent(video,'statusChange',{status:'idle'});
 const vSource=useEvent(video,'sourceLoad');
 const duration=isVideo?video.duration||0:audioState.duration||0,time=isVideo?vTime.currentTime:audioState.currentTime,playing=isVideo?vPlaying.isPlaying:audioState.playing;
 const hasLocalCaptions=Boolean(isVideo&&localSubtitles&&localSubtitles.itemId===item?.id);
 const subtitleText=hasLocalCaptions&&localSubtitles?subtitlesAt(localSubtitles.cues,time):'';
 const showCaptionFullscreen=captionFullscreen&&hasLocalCaptions;
 useEffect(()=>{if(!hasLocalCaptions)setCaptionFullscreen(false)},[hasLocalCaptions]);
 useEffect(()=>{alive.current=true;try{const loaded=loadLibrary(mediaStore());snapshot.current=loaded;try{const f=prefsFile();const p=parsePlayerPrefs(f.exists?f.textSync():null);setRepeat(p.repeat);setRate(p.rate);setVolume(p.volume)}catch{/* preferências ilegíveis: usa o padrão */}setPrefsReady(true);const lista=localItems(loaded);setItems(lista);setReady(true);if(loaded.items.length)setMessage('Biblioteca local recuperada. Selecione uma mídia.');
  // Pedido digitado no Estúdio ("Reprodutor: …", "toque …"): abre o item pelo nome e, se pedir, gera a legenda pela fala.
  const pedido=retirarPedido('media');if(pedido){const r=interpretarPedido(pedido,lista);setMessage(r.mensagem);if(r.indice>=0){open(lista,r.indice);if(r.legenda)setLegendaPendente(lista[r.indice].id)}}
  void completar()}catch(e){setMessage(String(e))}return()=>{alive.current=false;++generation.current;gerandoRef.current?.cancelar()}},[]);
 // Repetir, velocidade e volume ficam salvos para a próxima vez.
 useEffect(()=>{if(!prefsReady)return;try{writeText(prefsFile(),serializePlayerPrefs({repeat,rate,volume}))}catch{/* sem gravação: segue com o valor em memória */}},[repeat,rate,volume,prefsReady]);
 // Miniatura e duração para toda a biblioteca, um item por vez, sem travar a reprodução.
 async function completar(){if(completing.current)return;completing.current=true;try{for(const row of [...snapshot.current.items]){if(!alive.current)return;const uri=new File(libraryDir(),row.file).uri;let next=row;if(next.durationMs===undefined)next=await medirNoArquivo(next,new File(libraryDir(),row.file));if(row.kind==='video'){const r=await inspecionarVideo(uri,next.durationMs===undefined);if(!alive.current)return;if(r.thumb){const thumb=r.thumb;setThumbs(old=>({...Object.fromEntries(Object.entries(old).filter(([id])=>id!==row.id).slice(-47)),[row.id]:thumb}))}if(next.durationMs===undefined&&r.durationMs&&r.durationMs<=86400000)next={...next,durationMs:r.durationMs}}else if(next.durationMs===undefined){const ms=await duracaoAudioNativa(uri);if(!alive.current)return;if(ms&&ms<=86400000)next={...next,durationMs:ms}}
   if(next!==row&&snapshot.current.items.some(x=>x.id===row.id)){try{saveLibrary(snapshot.current.items.map(x=>x.id===row.id?{...x,durationMs:next.durationMs,cover:next.cover}:x))}catch{/* outra gravação venceu; tenta de novo ao reabrir */}}}}finally{completing.current=false}}
 async function sair(acao:AcaoArquivo,v:Item){if(sharing)return;setSharing(true);try{const r=await executarAcao(acao,{uri:v.uri,nome:v.name});setMessage(r);if(acao!=='compartilhar')avisar({titulo:acao==='fotos'?'Vídeo salvo em Fotos':'Download concluído',texto:v.name+' · '+r,tipo:'sucesso'})}catch(e){setMessage(String(e))}finally{setSharing(false)}}
 function transmitirAndroid(){Linking.sendIntent('android.settings.CAST_SETTINGS').then(()=>setMessage('Escolha a TV ou o aparelho em "Transmitir". O som e a imagem do app vão junto.')).catch(()=>setMessage('Este Android não tem a tela "Transmitir". Use o espelhamento de tela do painel rápido.'))}
 function saveLibrary(next:LibraryItem[]){const saved=commitLibrary(mediaStore(),snapshot.current,next);snapshot.current=saved;const list=localItems(saved);setItems(list);return list}
 async function restoreSubtitles(selected:Item, token:number){
  if(!selected.subtitle)return;
  try{
   const data=await subtitleContents(new File(libraryDir(),selected.subtitle.file));
   if(data.sha256!==selected.subtitle.sha256)throw Error('A legenda salva foi alterada.');
   if(!alive.current||token!==generation.current)return;
   video.subtitleTrack=null;
   setLocalSubtitles({itemId:selected.id,cues:data.cues});
  }catch{if(alive.current&&token===generation.current)setMessage('A legenda local está indisponível. O vídeo pode continuar.');}
 }
 async function useSavedSubtitles(selected:Item){
  if(loading)return;
  const token=generation.current;
  setLoading(true);
  try{await restoreSubtitles(selected,token);}
  finally{if(alive.current&&token===generation.current)setLoading(false);}
 }
 // Grava a legenda ao lado da mídia (conferida pelo SHA-256) e liga ao item; é o que a faz voltar ao reabrir.
 async function keepSubtitles(target:Item,name:string,data:{bytes:Uint8Array;sha256:string;cues:SubtitleCue[]},token:number){
  const ref={file:target.id+'-subtitle-'+Crypto.randomUUID()+'.txt',name:name.slice(0,240),sha256:data.sha256};
  const dest=new File(libraryDir(),ref.file);
  if(dest.exists)throw Error('O arquivo de legenda anterior foi preservado.');
  dest.create();
  await dest.write(data.bytes);
  if((await subtitleContents(dest)).sha256!==ref.sha256)throw Error('Gravação local da legenda incompleta.');
  if(!alive.current||token!==generation.current)return false;
  saveLibrary(snapshot.current.items.map(row=>row.id===target.id?{...row,subtitle:ref}:row));
  video.subtitleTrack=null;
  setLocalSubtitles({itemId:target.id,cues:data.cues});
  return true;
 }
 const gerandoRef=useRef<TrabalhoLegenda|null>(null);
 // Cria a legenda ouvindo o áudio do próprio arquivo com o reconhecimento de fala do aparelho (português do Brasil).
 async function generateSubtitles(){
  if(!item||item.kind!=='video'||loading||gerando)return;
  const target=item,token=generation.current,durMs=Math.round((duration||0)*1000)||target.durationMs||0;
  video.pause();setLoading(true);setMessage('Preparando a legenda pela fala do vídeo…');
  try{
   const job=await transcreverArquivo(target.uri,msg=>{if(alive.current&&token===generation.current)setMessage(msg)});gerandoRef.current=job;setGerando(job);
   const r=await job.resultado;
   if(!alive.current||token!==generation.current)return;
   let cues=segmentsToCues(r.segments),aprox=false;
   if(!cues.length&&r.text.trim()){cues=evenCues(r.text,durMs);aprox=true}
   const srt=cuesToSrt(cues);
   const bytes=new TextEncoder().encode(srt);
   if(bytes.length>MAX_SUBTITLE_BYTES)throw Error('Legenda gerada acima do limite.');
   const sha256=Array.from(new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256,bytes)),b=>b.toString(16).padStart(2,'0')).join('');
   const name=target.name.replace(/\.[^.]+$/,'')+' (gerada).srt';
   if(!await keepSubtitles(target,name,{bytes,sha256,cues:parseLocalSubtitles(srt)},token))return;
   setMessage('Legenda gerada e salva: '+cues.length+' linhas'+(aprox?' (tempos aproximados: o aparelho não informou o tempo de cada fala).':'.'));
   avisar({titulo:'Legenda gerada',texto:name+' · '+cues.length+' linhas, salva junto do vídeo.',tipo:'sucesso'});
  }catch(e){const msg=e instanceof Error?e.message:String(e);if(!/cancel/i.test(msg))avisar({titulo:'Legenda pela fala não concluída',texto:target.name+': '+msg,tipo:'erro'});if(alive.current&&token===generation.current)setMessage(msg)}
  finally{gerandoRef.current=null;if(alive.current){setGerando(null);if(token===generation.current)setLoading(false)}}
 }
 async function importSubtitles(){
  if(!item||item.kind!=='video'||loading)return;
  const token=generation.current;
  setLoading(true);
  try{
   const picked=await DocumentPicker.getDocumentAsync({type:'*/*',copyToCacheDirectory:true});
   if(picked.canceled||!alive.current||token!==generation.current)return;
   const selected=picked.assets[0];
   if(!selected.uri.startsWith('file:///')||! /\.(srt|vtt)$/i.test(selected.name))throw Error('Escolha um arquivo local SRT ou WebVTT.');
   const data=await subtitleContents(new File(selected.uri));
   if(!alive.current||token!==generation.current)return;
   if(!await keepSubtitles(item,selected.name,data,token))return;
   setMessage('Legenda local ativa: '+selected.name.slice(0,240));
  }catch(error){if(alive.current&&token===generation.current)setMessage(String(error));}
  finally{if(alive.current&&token===generation.current)setLoading(false);}
 }
 useEffect(()=>{video.volume=volume;video.muted=muted;video.playbackRate=rate;audio.volume=volume;audio.muted=muted;audio.setPlaybackRate(rate)},[volume,muted,rate,video,audio]);
 // "Repetir: esta" usa o laço do próprio reprodutor; "todas"/"desligado" decidem a próxima ao terminar.
 useEffect(()=>{video.loop=repeat==='one';audio.loop=repeat==='one'},[repeat,video,audio,index]);
 const fim=useRef({items,index,repeat,loading});fim.current={items,index,repeat,loading};
 function terminou(){const {items:list,index:i,repeat:r,loading:busy}=fim.current;if(busy||r==='one')return;const n=indexAfterEnd(i,list.length,r);if(n<0){setMessage('Fim da playlist.');return}open(list,n)}
 useEffect(()=>{const sub=video.addListener('playToEnd',()=>{if(fim.current.items[fim.current.index]?.kind==='video')terminou()});return()=>sub.remove()},[video]);
 const audioAcabou=Boolean(audioState.didJustFinish);
 useEffect(()=>{if(audioAcabou&&fim.current.items[fim.current.index]?.kind==='audio')terminou()},[audioAcabou]);
 function open(list:Item[],next:number){
  if(next<0||next>=list.length)return;const selectedFile=new File(list[next].uri);if(!selectedFile.exists){setMessage('Arquivo local indisponível: '+list[next].name);return;}const token=++generation.current;setLocalSubtitles(null);setLoading(true);setIndex(next);setMessage(list[next].name);video.pause();audio.pause();
  serial.current=serial.current.catch(()=>{}).then(async()=>{if(!alive.current||token!==generation.current)return;const selected=list[next];try{
    if(selected.kind==='video'){audio.replace(null);await video.replaceAsync({uri:selected.uri});if(alive.current&&token===generation.current){video.play();void video.generateThumbnailsAsync([0],{maxWidth:160,maxHeight:160}).then(values=>{if(!alive.current||token!==generation.current||!values[0]||!snapshot.current.items.some(i=>i.id===selected.id))return;setThumbs(old=>Object.fromEntries([...Object.entries(old).filter(([id])=>id!==selected.id).slice(-23),[selected.id,values[0]]]))}).catch(()=>{});await restoreSubtitles(selected,token)}}
    else{await video.replaceAsync(null);if(!alive.current||token!==generation.current)return;audio.replace({uri:selected.uri});audio.play()}
  }catch(e){if(alive.current&&token===generation.current)setMessage(String(e))}finally{if(alive.current&&token===generation.current)setLoading(false)}});
 }
 async function pick(){if(!ready||loading)return;setLoading(true);const copied:File[]=[];let committed=false,started=false,saveAttempted=false;try{const result=await DocumentPicker.getDocumentAsync({type:['audio/*','video/*'],multiple:true,copyToCacheDirectory:true});if(result.canceled||!alive.current)return;
  const incoming:LibraryItem[]=[];
  for(const a of result.assets){if(!a.uri.startsWith('file:///'))continue;const row=libraryItem(Crypto.randomUUID(),a.name,a.mimeType);if(!row)continue;const src=new File(a.uri),dest=new File(libraryDir(),row.file);if(!src.exists||!Number.isSafeInteger(src.size)||src.size<=0||dest.exists)throw Error('Arquivo local inválido: '+a.name);const size=src.size;copied.push(dest);await src.copy(dest);if(!dest.exists||dest.size!==size)throw Error('Cópia local incompleta: '+a.name);incoming.push(await measuredItem(row,dest))}
  if(!incoming.length){setMessage('Nenhum arquivo local de áudio ou vídeo reconhecido.');return}
  const first=snapshot.current.items.length;saveAttempted=true;const list=saveLibrary([...snapshot.current.items,...incoming]);committed=true;avisar({titulo:incoming.length===1?'Mídia importada':incoming.length+' mídias importadas',texto:incoming.map(x=>x.name).join(', ').slice(0,400),tipo:'sucesso'});started=true;open(list,first);void completar();
 }catch(e){if(alive.current)setMessage(String(e))}finally{if(!committed&&!saveAttempted)for(const f of copied){try{if(f.exists)f.delete()}catch{}}if(alive.current&&!started)setLoading(false)}}
 function seek(t:number){const n=clamp(t,duration);if(isVideo)video.currentTime=n;else void audio.seekTo(n)}
 function toggle(){if(playing){if(isVideo)video.pause();else audio.pause()}else{if(isVideo)video.play();else audio.play()}}
 function remove(i:number){if(!ready||loading||!items[i])return;try{const active=items[index]?.id,removed=items[i].id;const next=saveLibrary(snapshot.current.items.filter(x=>x.id!==removed));setMenu(null);if(active===removed){++generation.current;video.pause();audio.pause();setIndex(-1);setLoading(false);setMessage('Item removido da playlist. Arquivo original preservado.');if(next.length)open(next,Math.min(i,next.length-1))}else{setIndex(next.findIndex(x=>x.id===active))}}catch(e){setMessage(String(e))}}
 async function measureExisting(id:string){if(!ready||loading)return;const row=snapshot.current.items.find(x=>x.id===id);if(!row||!suportaDuracao(row))return;setLoading(true);try{const next=await measuredItem(row,new File(libraryDir(),row.file));if(!alive.current)return;if(next.durationMs===undefined){setMessage('Duração não confirmada neste formato ou limite. Arquivo preservado.');return}saveLibrary(snapshot.current.items.map(x=>x.id===id?next:x));setMessage('Duração medida no arquivo local: '+(next.durationMs<1000?next.durationMs+' ms':format(next.durationMs/1000)))}catch(e){if(alive.current)setMessage(String(e))}finally{if(alive.current)setLoading(false)}}
 function move(i:number,delta:-1|1){if(!ready||loading||!items[i])return;try{const active=items[index]?.id;const next=saveLibrary(moveLibraryItem(snapshot.current.items,items[i].id,delta));setIndex(next.findIndex(x=>x.id===active))}catch(e){setMessage(String(e))}}
 function go(route:StudioRoute){video.pause();audio.pause();setDrawer(false);onNavigate(route)}
 function enterFullscreen(){if(hasLocalCaptions){setCaptionFullscreen(true);return}void view.current?.enterFullscreen()}
 // Vídeo gravado em "Gravar vídeo meu": copia para a pasta da biblioteca e abre na hora.
 async function adicionarGravado(g:VideoGravado,uri:string){if(!ready||loading)throw Error('Aguarde a biblioteca terminar.');const row=libraryItem(Crypto.randomUUID(),nomeNaBiblioteca(g),'video/mp4');if(!row)throw Error('Vídeo não reconhecido.');const src=new File(uri),dest=new File(libraryDir(),row.file);if(!src.exists||dest.exists)throw Error('Arquivo do vídeo indisponível.');src.copySync(dest);if(!dest.exists||dest.size!==src.size){try{dest.delete()}catch{}throw Error('Cópia local incompleta.')}const first=snapshot.current.items.length;try{const list=saveLibrary([...snapshot.current.items,{...row,durationMs:g.duracaoMs}]);open(list,first);setMessage('Vídeo seu na biblioteca: '+g.nome+'.');avisar({titulo:'Vídeo salvo',texto:'"'+g.nome+'" entrou na Biblioteca do Reprodutor.',tipo:'sucesso'});void completar()}catch(e){try{dest.delete()}catch{}throw e}}
 // Legenda pedida pelo Estúdio: começa quando o vídeo pedido termina de abrir.
 useEffect(()=>{if(legendaPendente&&item?.id===legendaPendente&&isVideo&&!loading&&!gerando){setLegendaPendente(null);setPanel('subtitles');void generateSubtitles()}},[legendaPendente,item?.id,isVideo,loading,gerando]);
 const pendentes=naoLidos(avisos);
 // ---------------- composição: celular, tablet e computador (pmi/kit) ----------------
 const {width:ww}=useWindowDimensions(),ins=useSafeAreaInsets(),m=medidasDe(ww-ins.left-ins.right);
 const celular=m.formato==='celular',emPe=ww<400;
 const anteriorI=stepIndex(index,items.length,-1,repeat),proximoI=stepIndex(index,items.length,1,repeat);
 const parado=!item||loading;
 const capa=item?(item.kind==='video'&&thumbs[item.id]?thumbs[item.id]:item.cover?{uri:new File(libraryDir(),item.cover).uri}:null):null;
 const pilula=(rot:string,fn:()=>void,disabled=false,testID?:string,visivel?:string,ativo=false)=><Acao key={rot} testID={testID} nome={rot} texto={visivel} onPress={fn} desligado={disabled} teal={ativo}/>;
 const legendaNaTela=(baixo:number)=>subtitleText!==''&&<View pointerEvents="none" style={{position:'absolute',bottom:baixo,left:m.d(12),right:m.d(12),alignItems:'center'}}><T testID="legenda-na-tela" c="#fff" tam={por(m,15,17,24)} peso="600" style={{textAlign:'center',backgroundColor:'rgba(0,0,0,0.82)',paddingHorizontal:m.d(9),paddingVertical:m.d(4),borderRadius:m.d(6)}}>{subtitleText}</T></View>;
 const lt=m.d(por(m,40,40,44));
 const palco=<Palco proporcao={por(m,1.79,1.54,1.9)}>
  {isVideo&&!showCaptionFullscreen?<VideoView ref={view} player={video} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} fullscreenOptions={{enable:!hasLocalCaptions}}/>
  :capa?<NativeImage source={capa} contentFit="cover" style={StyleSheet.absoluteFill}/>:null}
  {!item&&<View style={{flex:1,alignItems:'center',justifyContent:'center',gap:m.d(10),padding:m.d(24)}}><Icone nome="video" t={m.d(por(m,36,42,60))} cor="#bdf4f4"/><T c="#e6fbfc" tam={por(m,14,15,20)} style={{textAlign:'center'}}>{items.length?'Escolha uma mídia na Biblioteca.':'Abra um áudio ou vídeo, ou grave um vídeo seu.'}</T></View>}
  {item&&!isVideo&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center',gap:m.d(10),padding:m.d(24),backgroundColor:capa?'#0006':'transparent'}]}><Icone nome="onda" t={m.d(por(m,40,48,70))} cor="#bdf4f4"/><T c="#fff" tam={por(m,16,18,26)} peso="700" style={{textAlign:'center'}}>{tituloDoItem(item.name)}</T></View>}
  {!showCaptionFullscreen&&legendaNaTela(m.d(12))}
  {item&&!playing&&!loading&&<Pressable accessibilityRole="button" accessibilityLabel="Reproduzir mídia" onPress={toggle} style={{position:'absolute',left:0,right:lt*1.6,top:lt*1.6,bottom:0}}/>}
  {loading&&!!item&&<T c="#fff" tam={13} style={{position:'absolute',top:m.d(14),left:m.d(14)}}>Abrindo…</T>}
  {isVideo&&vStatus?.status==='error'&&<T c="#fff" tam={13} style={{position:'absolute',top:m.d(14),left:m.d(14),right:lt*1.8}}>Formato não suportado ou erro ao reproduzir.</T>}
  <Pressable accessibilityRole="button" accessibilityLabel="Tela cheia no vídeo" accessibilityState={{disabled:!isVideo||loading}} disabled={!isVideo||loading} onPress={enterFullscreen} style={[{position:'absolute',right:m.d(10),top:m.d(10),width:lt,height:lt,borderRadius:lt/2,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(8,52,66,0.55)',borderWidth:1,borderColor:'rgba(255,255,255,0.45)'},(!isVideo||loading)&&{opacity:.45}]}><Icone nome="cantos" t={lt*.52} cor="#fff"/></Pressable></Palco>;
 const transmitir=Platform.OS==='ios'
  ?<View accessibilityLabel="AirPlay: transmitir para TV ou caixa de som" style={{overflow:'hidden'}}><View pointerEvents="none"><Acao emPe={emPe} nome="Transmitir" icone="transmitir" onPress={()=>{}}/></View><VideoAirPlayButton tint="transparent" activeTint="transparent" prioritizeVideoDevices={isVideo} style={StyleSheet.absoluteFill}/></View>
  :<Acao emPe={emPe} testID="reprodutor-transmitir" nome="Transmitir" icone="transmitir" onPress={()=>setTvAberta(true)}/>;
 const telaCheia=<Acao emPe={emPe} nome="Tela cheia" icone="cantos" onPress={enterFullscreen} desligado={!isVideo||loading}/>;
 const repetir=<Acao emPe={emPe} testID="reprodutor-repetir" nome={repeatLabel(repeat)} icone="girar" onPress={()=>setRepeat(nextRepeat)} teal={repeat!=='off'}/>;
 const seletor=(nome:string,texto:string,icone:NomeIcone,qual:'subtitles'|'audio'|'speed',desligado:boolean,testID?:string)=><Acao emPe={emPe} testID={testID} nome={nome} texto={texto} icone={icone} desligado={desligado} aberto={panel===qual} onPress={()=>setPanel(v=>v===qual?null:qual)}/>;
 const seletores=[seletor('Legendas','Legendas','texto','subtitles',!isVideo,'reprodutor-legendas'),seletor('Áudio','Áudio','som','audio',false),seletor('Velocidade '+rate+'×','Velocidade '+rotuloVelocidade(rate),'relogio','speed',false)].map((x,i)=>React.cloneElement(x,{key:i}));
 const som=<><Acao nome={muted?'Ativar som':'Silenciar'} texto={muted?'Ativar som':'Mudo'} icone={muted?'mudo':'som'} teal={muted} onPress={()=>setMuted(v=>!v)}/><Deslizante testID="reprodutor-volume" rotulo={'Volume '+Math.round(volume*100)+'%'} valor={volume} onMudar={v=>{setVolume(v);if(v>0&&muted)setMuted(false)}}/></>;
 const linha={flexDirection:'row' as const,alignItems:'center' as const,gap:m.d(por(m,8,9,10))},t=por(m,40,43,52);
 const Reproducao=<Secao testID="reprodutor-reproducao" icone="video" titulo="Reprodução" style={celular?undefined:{flex:m.formato==='tablet'?60:68.7}}>
  {palco}
  <Progresso testID="reprodutor-posicao" rotulo="Posição da mídia" tempo={clamp(time,duration)} duracao={duration} formatar={format} onIr={seek} desligado={parado||!duration}/>
  <View style={[linha,{justifyContent:'center'}]}><Redondo t={t*.92} icone="voltar" rotulo="Anterior" desligado={anteriorI<0||loading} onPress={()=>open(items,anteriorI)}/><Acao nome="−10 s" icone="girar" espelhar desligado={parado} onPress={()=>seek(time-10)}/><Redondo testID="reprodutor-tocar" t={t*1.12} icone={playing?'pausar':'tocar'} rotulo={playing?'Pausar':'Reproduzir'} teal desligado={parado} onPress={toggle}/><Acao nome="+10 s" icone="girar" desligado={parado} onPress={()=>seek(time+10)}/><Redondo t={t*.92} icone="avancar" rotulo="Próximo" desligado={proximoI<0||loading} onPress={()=>open(items,proximoI)}/></View>
  {celular?<><View style={linha}>{som}</View><Grade cols={3}>{telaCheia}{transmitir}{repetir}</Grade><Grade cols={3}>{seletores}</Grade></>
   :<><View style={linha}>{som}{telaCheia}{transmitir}</View><Grade cols={m.formato==='tablet'&&ww<900?2:4}>{seletores}{repetir}</Grade></>}
  {panel==='speed'&&<Gaveta>{PLAYBACK_RATES.map(v=>pilula(v+'×'+(v===rate?' selecionado':''),()=>setRate(v),false,undefined,rotuloVelocidade(v),v===rate))}</Gaveta>}
  {isVideo&&panel==='subtitles'&&<Gaveta>
   {pilula('Importar legenda SRT ou VTT',()=>void importSubtitles(),loading)}
   {gerando?pilula('Cancelar geração da legenda',()=>gerando.cancelar()):pilula('Gerar legenda pela fala',()=>void generateSubtitles(),loading,'legenda-gerar-fala')}
   {item?.subtitle&&pilula('Usar '+item.subtitle.name,()=>void useSavedSubtitles(item),loading)}
   {pilula('Desativar legendas',()=>{setLocalSubtitles(null);video.subtitleTrack=null},loading)}
   {video.availableSubtitleTracks.map((track,i)=>pilula(track.label||track.language||'Legenda incorporada '+(i+1),()=>{setLocalSubtitles(null);video.subtitleTrack=track},loading))}</Gaveta>}
  {panel==='audio'&&<Gaveta>{pilula('Volume máximo',()=>{setVolume(1);setMuted(false)})}{isVideo&&video.availableAudioTracks.length>0?video.availableAudioTracks.map((x,i)=>pilula(x.label||(x.language&&x.language!=='und'?x.language:'Áudio '+(i+1)),()=>{video.audioTrack=x},false,undefined,undefined,video.audioTrack===x)):<T tam={por(m,13,13,16)} c={cor.apoio} style={{flexShrink:1}}>{isVideo?'Este vídeo tem uma única faixa de áudio.':'As faixas de áudio aparecem aqui quando um vídeo está aberto.'}</T>}</Gaveta>}
  <T testID="reprodutor-mensagem" accessibilityLiveRegion="polite" tam={por(m,13,13,16)} c={cor.apoio} style={{textAlign:'center'}}>{message}</T></Secao>;
 const Lista=<Secao testID="reprodutor-biblioteca" icone="pasta" titulo="Biblioteca e playlist" style={celular?undefined:{flex:m.formato==='tablet'?40:31.3}}>
  <View accessibilityRole="tablist"><Grade cols={2}>{(['library','playlist'] as const).map(x=><Botao key={x} aba rotulo={x==='library'?'Biblioteca':'Playlist'} icone={x==='library'?'pasta':'camadas'} teal={mode===x} onPress={()=>setMode(x)}/>)}</Grade></View>
  {!items.length&&<T tam={por(m,13.5,13.5,17)} c={cor.apoio} style={{textAlign:'center',padding:m.d(14)}}>Nada por aqui ainda. Abra arquivos de áudio ou vídeo, ou grave um vídeo seu.</T>}
  {mediaRows(items,mode).map(({item:v,index:i})=>{const atual=i===index,dur=v.durationMs!==undefined?(v.durationMs<1000?v.durationMs+' ms':format(v.durationMs/1000)):atual&&duration>0?format(duration):'',fmt=formatoDoItem(v.file,v.name),tipo=tipoDoItem(v.kind);
   return <ItemMidia key={v.id} testID={'midia-'+v.name} nome={(atual?'Em reprodução: ':'')+v.name+', '+tipo+' '+fmt+(dur?', '+dur:'')} titulo={tituloDoItem(v.name)} detalhe={tipo+' • '+fmt} duracao={dur} audio={v.kind==='audio'} arte={v.kind==='video'&&thumbs[v.id]?thumbs[v.id]:v.cover?{uri:new File(libraryDir(),v.cover).uri}:null} atual={atual} desligado={loading} aberta={menu===v.id} onAbrir={()=>open(items,i)} onOpcoes={()=>setMenu(menu===v.id?null:v.id)}
    opcoes={<>{suportaDuracao(v)&&v.durationMs===undefined&&pilula('Medir duração local',()=>void measureExisting(v.id),loading)}{acoesPara(v.name).map(a=>pilula(rotuloDaAcao[a],()=>void sair(a,v),sharing))}{mode==='playlist'&&<>{pilula('Subir',()=>move(i,-1),loading||i===0)}{pilula('Descer',()=>move(i,1),loading||i===items.length-1)}</>}{pilula('Remover da playlist',()=>remove(i),loading)}</>}/>})}
  <Acao testID="reprodutor-importar" nome="Importar arquivos locais" texto="Abrir arquivo" icone="mais" teal onPress={()=>void pick()} desligado={loading||!ready}/>
  <Grade cols={2}><GravarVideoBiblioteca desligado={loading||!ready} aoGravar={adicionarGravado}/><Botao rotulo="Menu" icone="menu" onPress={()=>setDrawer(true)}/></Grade></Secao>;
 return <Tela testID="reprodutor-rolagem" sobre={<><StatusBar barStyle="dark-content"/>
   <Modal visible={showCaptionFullscreen} onRequestClose={()=>setCaptionFullscreen(false)} supportedOrientations={['portrait','landscape']} presentationStyle="fullScreen"><View style={{flex:1,backgroundColor:'#000',paddingTop:ins.top}}>{showCaptionFullscreen&&<><View style={{flex:1,justifyContent:'center'}}><VideoView player={video} style={{width:'100%',height:'100%',backgroundColor:'#000'}} nativeControls={false} fullscreenOptions={{enable:false}}/>{legendaNaTela(m.d(20))}</View>
    <View style={{padding:m.d(12),paddingBottom:ins.bottom+m.d(12),gap:m.d(8),backgroundColor:'#dff1f6'}}><Progresso rotulo="Posição da mídia em tela cheia" tempo={clamp(time,duration)} duracao={duration} formatar={format} onIr={seek} desligado={!duration}/><View style={[linha,{justifyContent:'center',flexWrap:'wrap'}]}>{pilula('−10 s',()=>seek(time-10))}{pilula(playing?'Pausar':'Reproduzir',toggle,false,undefined,undefined,true)}{pilula('+10 s',()=>seek(time+10))}{pilula('Fechar tela cheia',()=>setCaptionFullscreen(false))}</View></View></>}</View></Modal>
   <StudioDrawer visible={drawer} onClose={()=>setDrawer(false)} onNavigate={go}/><EnviarTV visible={tvAberta} item={item} inicioMs={Math.round(time*1000)} onClose={()=>setTvAberta(false)} onEnviado={()=>{try{video.pause()}catch{}try{audio.pause()}catch{}}} onEspelhar={()=>{setTvAberta(false);transmitirAndroid()}}/><NotificationsPanel visible={avisosAbertos} avisos={avisos} onClose={()=>setAvisosAbertos(false)}/></>}>
  <Cabecalho onVoltar={()=>{video.pause();audio.pause();onBack()}} onSino={()=>{setAvisosAbertos(true);lerTodos()}} novos={pendentes}/>
  <TituloTela icone="video" titulo="Reprodutor de áudio e vídeo" sub="Assista, ouça e gerencie seus conteúdos multimídia."/>
  {celular?<>{Reproducao}{Lista}</>:<View style={{flexDirection:'row',gap:m.vao}}>{Reproducao}{Lista}</View>}
  <View style={{flexGrow:1}}/><BarraInferior ativa="studio" sempre onIr={go}/></Tela>;
}
