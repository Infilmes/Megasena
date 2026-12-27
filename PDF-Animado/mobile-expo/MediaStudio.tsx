import React,{useRef,useState,useEffect} from 'react';
import {View,Text,Pressable,ScrollView,StyleSheet,SafeAreaView,Modal,Platform,Linking,Image,ImageBackground,useWindowDimensions,type ImageSourcePropType} from 'react-native';
import {useEvent} from 'expo';
import {useVideoPlayer,VideoView,VideoAirPlayButton,createVideoPlayer,type VideoThumbnail} from 'expo-video';
import {Image as NativeImage} from 'expo-image';
import {useAudioPlayer,useAudioPlayerStatus,createAudioPlayer} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import Slider from '@react-native-community/slider';
import {Directory,File,FileMode,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import {strFromU8} from 'fflate';
import {emptyLibrary,loadLibrary,commitLibrary,libraryItem,moveLibraryItem,type LibrarySnapshot,type LibraryItem,type LibraryStore} from './mediaLibrary';
import {suportaDuracao,medirItem} from './mediaDuration';
import {leitorEmBlocos} from './midiaFormatos';
import {gravarCapa} from './midiaCapa';
import {executarAcao,acoesPara,rotuloDaAcao,type AcaoArquivo} from './compartilhar';
import {BottomNavigation,palette} from './ApprovedGlass';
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
 const button=(label:string,fn:()=>void,disabled=false,testID?:string)=><Pressable testID={testID} accessibilityRole="button" disabled={disabled} onPress={fn} style={[s.button,disabled&&{opacity:.4}]}><Text style={s.white}>{label}</Text></Pressable>;
 // Vídeo gravado em "Gravar vídeo meu": copia para a pasta da biblioteca e abre na hora.
 async function adicionarGravado(g:VideoGravado,uri:string){if(!ready||loading)throw Error('Aguarde a biblioteca terminar.');const row=libraryItem(Crypto.randomUUID(),nomeNaBiblioteca(g),'video/mp4');if(!row)throw Error('Vídeo não reconhecido.');const src=new File(uri),dest=new File(libraryDir(),row.file);if(!src.exists||dest.exists)throw Error('Arquivo do vídeo indisponível.');src.copySync(dest);if(!dest.exists||dest.size!==src.size){try{dest.delete()}catch{}throw Error('Cópia local incompleta.')}const first=snapshot.current.items.length;try{const list=saveLibrary([...snapshot.current.items,{...row,durationMs:g.duracaoMs}]);open(list,first);setMessage('Vídeo seu na biblioteca: '+g.nome+'.');avisar({titulo:'Vídeo salvo',texto:'"'+g.nome+'" entrou na Biblioteca do Reprodutor.',tipo:'sucesso'});void completar()}catch(e){try{dest.delete()}catch{}throw e}}
 // Legenda pedida pelo Estúdio: começa quando o vídeo pedido termina de abrir.
 useEffect(()=>{if(legendaPendente&&item?.id===legendaPendente&&isVideo&&!loading&&!gerando){setLegendaPendente(null);setPanel('subtitles');void generateSubtitles()}},[legendaPendente,item?.id,isVideo,loading,gerando]);
 const pendentes=naoLidos(avisos);
 // Layout adaptável (mesma regra do Estúdio/Ilustrar): unidades da tela aprovada (941 de largura) vezes u;
 // em pé, uma coluna que cresce em tablet; deitada (tablet/monitor/TV), duas colunas.
 const {width:ww,height:wh}=useWindowDimensions();const deitada=ww/wh>1.05;
 const u=deitada?Math.min(ww/(941*2+60),wh/1180):Math.min(ww/941,1.7);const d=(n:number)=>n*u;
 const ico=(src:ImageSourcePropType,t:number,tint?:string)=><Image source={src} resizeMode="contain" style={{width:d(t),height:d(t),tintColor:tint}}/>;
 const desl=(x:boolean)=>x?{opacity:.38}:null;
 const redondo=(rot:string,src:ImageSourcePropType,fn:()=>void,disabled:boolean,t=86,testID?:string)=><Pressable testID={testID} accessibilityRole="button" accessibilityLabel={rot} accessibilityState={{disabled}} disabled={disabled} onPress={fn} style={({pressed})=>[s.vidro,{width:d(t),height:d(t),borderRadius:d(t/2),alignItems:'center',justifyContent:'center'},pressed&&s.pressed,desl(disabled)]}>{ico(src,t*.52)}</Pressable>;
 const anteriorI=stepIndex(index,items.length,-1,repeat),proximoI=stepIndex(index,items.length,1,repeat);
 const capa=item?(item.kind==='video'&&thumbs[item.id]?thumbs[item.id]:item.cover?{uri:new File(libraryDir(),item.cover).uri}:null):null;
 const Topo=<View style={[s.linha,{justifyContent:'space-between',paddingHorizontal:d(40),paddingTop:d(18)}]}>
  {redondo('Menu',P.menu,()=>setDrawer(true),false,96)}
  <Image source={P.marca} resizeMode="contain" accessibilityLabel="PDF Animado — O PDF que ganha vida." style={{width:d(520),height:d(158)}}/>
  <View>{redondo(pendentes?'Notificações, '+pendentes+' novas':'Notificações',P.sino,()=>{setAvisosAbertos(true);lerTodos()},false,96,'reprodutor-avisos')}{pendentes>0&&<View pointerEvents="none" style={[s.ponto,{width:d(24),height:d(24),borderRadius:d(12),right:d(2),top:d(2)}]}/>}</View></View>;
 const Cabecalho=<View style={[s.linha,{paddingHorizontal:d(60),paddingVertical:d(10)}]}>
  <Image source={P.cabecalho} resizeMode="contain" style={{width:d(214),height:d(204)}}/>
  <View style={{width:2,height:d(140),backgroundColor:'#c3d8e1',marginHorizontal:d(32)}}/>
  <View style={{flex:1}}><Text accessibilityRole="header" style={[s.titulo,{fontSize:d(48),lineHeight:d(52)}]}>{'Reprodutor de\náudio e vídeo'}</Text><Text style={[s.sub,{fontSize:d(26),lineHeight:d(32),marginTop:d(14)}]}>Assista, ouça e gerencie seus conteúdos multimídia.</Text></View></View>;
 const Palco=<View style={[s.palco,{height:d(322),borderRadius:d(32)}]}>
  {isVideo&&!showCaptionFullscreen?<VideoView ref={view} player={video} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} fullscreenOptions={{enable:!hasLocalCaptions}}/>
  :capa?<NativeImage source={capa} contentFit="cover" style={StyleSheet.absoluteFill}/>:null}
  {!item&&<View style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center',padding:d(40)}]}><Text style={[s.branco,{fontSize:d(26),textAlign:'center'}]}>{items.length?'Escolha uma mídia na Biblioteca abaixo.':'Importe um áudio ou vídeo, ou grave um vídeo seu.'}</Text></View>}
  {item&&!isVideo&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center',backgroundColor:capa?'#0006':'transparent'}]}>{ico(P.volume,70,"#ffffff")}<Text numberOfLines={2} style={[s.branco,{fontSize:d(28),fontWeight:'700',marginTop:d(10),textAlign:'center',paddingHorizontal:d(40)}]}>{tituloDoItem(item.name)}</Text></View>}
  {subtitleText!==''&&<View pointerEvents="none" style={[s.subtitleOverlay,{bottom:d(70)}]}><Text testID="legenda-na-tela" style={[s.subtitleText,{fontSize:d(26)}]}>{subtitleText}</Text></View>}
  {item&&!playing&&!loading&&<Pressable accessibilityRole="button" accessibilityLabel="Reproduzir mídia" onPress={toggle} style={[s.centro,{width:d(122),height:d(122),borderRadius:d(61),left:'50%',top:'50%',marginLeft:-d(61),marginTop:-d(61)-d(18)}]}><View style={{marginLeft:d(10),width:0,height:0,borderTopWidth:d(26),borderBottomWidth:d(26),borderLeftWidth:d(42),borderTopColor:'transparent',borderBottomColor:'transparent',borderLeftColor:'#fff'}}/></Pressable>}
  {loading&&!!item&&<Text style={[s.branco,{position:'absolute',top:d(24),left:d(28),fontSize:d(22)}]}>Abrindo…</Text>}
  {isVideo&&vStatus?.status==='error'&&<Text style={[s.branco,{position:'absolute',top:d(24),left:d(28),right:d(180),fontSize:d(22)}]}>Formato não suportado ou erro ao reproduzir.</Text>}
  <View style={[s.linha,{position:'absolute',top:d(20),right:d(22),gap:d(16)}]}>
   {Platform.OS==='ios'?<View accessibilityLabel="AirPlay: transmitir para TV ou caixa de som" style={[s.escuro,{width:d(72),height:d(62),borderRadius:d(18)}]}><VideoAirPlayButton tint="#ffffff" activeTint="#5eead4" prioritizeVideoDevices={isVideo} style={{width:d(44),height:d(44)}}/></View>
   :<Pressable accessibilityRole="button" testID="reprodutor-transmitir" accessibilityLabel="Transmitir" onPress={()=>setTvAberta(true)} style={[s.escuro,{width:d(72),height:d(62),borderRadius:d(18)}]}>{ico(P.transmitir,40)}</Pressable>}
   <Pressable accessibilityRole="button" accessibilityLabel="Tela cheia" accessibilityState={{disabled:!isVideo||loading}} disabled={!isVideo||loading} onPress={enterFullscreen} style={[s.escuro,{width:d(72),height:d(62),borderRadius:d(18)},desl(!isVideo||loading)]}>{ico(P.telaCheia,38)}</Pressable></View>
  <View style={[s.linha,{position:'absolute',left:d(30),right:d(30),bottom:d(14),gap:d(14)}]}>
   <Text accessibilityLabel={'Posição '+format(time)+' de '+format(duration)} style={[s.branco,{fontSize:d(24),fontWeight:'600'}]}>{format(time)}</Text>
   <Slider style={{flex:1,height:d(50)}} accessibilityLabel="Posição da mídia" minimumValue={0} maximumValue={duration>0?duration:1} value={clamp(time,duration)} disabled={!item||loading||!duration} onSlidingComplete={seek} minimumTrackTintColor="#2fd0d6" maximumTrackTintColor="rgba(255,255,255,0.45)" thumbTintColor="#e6fbfc"/>
   <Text style={[s.branco,{fontSize:d(24),fontWeight:'600'}]}>{format(duration)}</Text></View></View>;
 const Controles=<View style={[s.linha,{justifyContent:'center',gap:d(42),paddingVertical:d(16)}]}>
  {redondo('Anterior',P.anterior,()=>open(items,anteriorI),anteriorI<0||loading,82)}
  {redondo('−10 s',P.voltar10,()=>seek(time-10),!item||loading,82)}
  <Pressable testID="reprodutor-tocar" accessibilityRole="button" accessibilityLabel={playing?'Pausar':'Reproduzir'} accessibilityState={{disabled:!item||loading}} disabled={!item||loading} onPress={toggle} style={({pressed})=>[s.tocar,{width:d(118),height:d(118),borderRadius:d(59)},pressed&&{opacity:.8},desl(!item||loading)]}>
   {playing?<View style={[s.linha,{gap:d(16)}]}><View style={{width:d(15),height:d(50),borderRadius:d(5),backgroundColor:'#fff'}}/><View style={{width:d(15),height:d(50),borderRadius:d(5),backgroundColor:'#fff'}}/></View>
   :<View style={{marginLeft:d(10),width:0,height:0,borderTopWidth:d(26),borderBottomWidth:d(26),borderLeftWidth:d(42),borderTopColor:'transparent',borderBottomColor:'transparent',borderLeftColor:'#fff'}}/>}</Pressable>
  {redondo('+10 s',P.avancar10,()=>seek(time+10),!item||loading,82)}
  {redondo('Próximo',P.proximo,()=>open(items,proximoI),proximoI<0||loading,82)}</View>;
 const seletor=(rot:string,src:ImageSourcePropType,texto:React.ReactNode,qual:'subtitles'|'audio'|'speed',disabled:boolean,testID?:string)=><Pressable testID={testID} accessibilityRole="button" accessibilityLabel={rot} accessibilityState={{disabled,expanded:panel===qual}} disabled={disabled} onPress={()=>setPanel(v=>v===qual?null:qual)} style={({pressed})=>[s.vidro,s.linha,{flex:1,height:d(80),borderRadius:d(40),paddingHorizontal:d(20),gap:d(14)},panel===qual&&s.aberto,pressed&&s.pressed,desl(disabled)]}>{ico(src,52)}<View style={{flex:1}}>{texto}</View><View style={panel===qual?{transform:[{rotate:'180deg'}]}:null}>{ico(P.seta,30)}</View></Pressable>;
 const pilula=(rot:string,fn:()=>void,disabled=false,testID?:string,visivel?:string,ativo=false)=><Pressable key={rot} testID={testID} accessibilityRole="button" accessibilityLabel={rot} accessibilityState={{disabled,selected:ativo}} disabled={disabled} onPress={fn} style={({pressed})=>[s.vidro,{paddingHorizontal:d(26),paddingVertical:d(16),borderRadius:d(30)},ativo&&s.ativo,pressed&&s.pressed,desl(disabled)]}><Text style={[s.tinta,{fontSize:d(24),fontWeight:'600'},ativo&&{color:'#fff'}]}>{visivel??rot}</Text></Pressable>;
 const Seletores=<View style={{paddingHorizontal:d(36),gap:d(14)}}><View style={[s.linha,{gap:d(14)}]}>
  {seletor('Legendas',P.cc,<Text style={[s.tinta,{fontSize:d(25)}]}>Legendas</Text>,'subtitles',!isVideo,'reprodutor-legendas')}
  {seletor('Áudio',P.audio,<Text style={[s.tinta,{fontSize:d(25)}]}>Áudio</Text>,'audio',!isVideo)}
  {seletor('Velocidade '+rate+'×',P.velocidade,<Text style={[s.tinta,{fontSize:d(23),lineHeight:d(28)}]}>{'Velocidade\n'+rotuloVelocidade(rate)}</Text>,'speed',false)}</View>
  {panel==='speed'&&<View style={[s.vidro,s.gaveta,{borderRadius:d(30),padding:d(18),gap:d(12)}]}>{PLAYBACK_RATES.map(v=>pilula(v+'×'+(v===rate?' selecionado':''),()=>setRate(v),false,undefined,rotuloVelocidade(v),v===rate))}</View>}
  {isVideo&&panel==='subtitles'&&<View style={[s.vidro,s.gaveta,{borderRadius:d(30),padding:d(18),gap:d(12)}]}>
   {pilula('Importar legenda SRT ou VTT',()=>void importSubtitles(),loading)}
   {gerando?pilula('Cancelar geração da legenda',()=>gerando.cancelar()):pilula('Gerar legenda pela fala',()=>void generateSubtitles(),loading,'legenda-gerar-fala')}
   {item?.subtitle&&pilula('Usar '+item.subtitle.name,()=>void useSavedSubtitles(item),loading)}
   {pilula('Desativar legendas',()=>{setLocalSubtitles(null);video.subtitleTrack=null},loading)}
   {video.availableSubtitleTracks.map((track,i)=>pilula(track.label||track.language||'Legenda incorporada '+(i+1),()=>{setLocalSubtitles(null);video.subtitleTrack=track},loading))}</View>}
  {isVideo&&panel==='audio'&&<View style={[s.vidro,s.gaveta,{borderRadius:d(30),padding:d(18),gap:d(12)}]}>{video.availableAudioTracks.length?video.availableAudioTracks.map((t,i)=>pilula(t.label||t.language||'Áudio '+(i+1),()=>{video.audioTrack=t},false,undefined,undefined,video.audioTrack===t)):<Text style={[s.tinta,{fontSize:d(23)}]}>Este vídeo tem uma única faixa de áudio.</Text>}</View>}
  <View style={[s.linha,{gap:d(20),paddingHorizontal:d(50),paddingTop:d(6)}]}>
   <Pressable accessibilityRole="button" accessibilityLabel={muted?'Ativar som':'Silenciar'} onPress={()=>setMuted(v=>!v)} style={({pressed})=>[{padding:d(8),borderRadius:d(30)},pressed&&s.pressed,muted&&s.aberto]}>{ico(P.mudo,44)}</Pressable>
   <Slider style={{flex:1,height:d(50)}} accessibilityLabel={'Volume '+Math.round(volume*100)+'%'} minimumValue={0} maximumValue={1} value={volume} onValueChange={v=>{setVolume(v);if(v>0&&muted)setMuted(false)}} minimumTrackTintColor="#20b9c0" maximumTrackTintColor="#d3e3ea" thumbTintColor="#e6fbfc"/>
   <Pressable accessibilityRole="button" accessibilityLabel="Volume máximo" onPress={()=>{setVolume(1);setMuted(false)}} style={({pressed})=>[{padding:d(8),borderRadius:d(30)},pressed&&s.pressed]}>{ico(P.volume,48)}</Pressable></View>
  <View style={[s.linha,{flexWrap:'wrap',gap:d(12),justifyContent:'center'}]}>
   {pilula('Importar arquivos locais',()=>void pick(),loading||!ready,'reprodutor-importar','＋ Importar arquivos')}
   <GravarVideoBiblioteca desligado={loading||!ready} aoGravar={adicionarGravado}/>
   {pilula(repeatLabel(repeat),()=>setRepeat(nextRepeat),false,'reprodutor-repetir',undefined,repeat!=='off')}</View>
  <Text testID="reprodutor-mensagem" accessibilityLiveRegion="polite" style={[s.tinta,{fontSize:d(22),textAlign:'center'}]}>{message}</Text></View>;
 const aba=(m:'library'|'playlist')=>{const on=mode===m;return <Pressable key={m} accessibilityRole="tab" accessibilityLabel={m==='library'?'Biblioteca':'Playlist'} accessibilityState={{selected:on}} onPress={()=>setMode(m)} style={[s.linha,{flex:1,height:d(78),borderRadius:d(39),justifyContent:'center',gap:d(22)},on&&s.abaAtiva]}>{ico(m==='library'?P.pasta:P.lista,48,on?'#ffffff':'#0b2233')}<Text style={[s.tinta,{fontSize:d(30),fontWeight:on?'700':'500'},on&&{color:'#fff'}]}>{m==='library'?'Biblioteca':'Playlist'}</Text></Pressable>};
 const Lista=<View style={[s.vidro,{marginHorizontal:d(32),borderRadius:d(40),padding:d(14),gap:d(14)}]}>
  <View style={[s.linha,{borderRadius:d(39),backgroundColor:'rgba(255,255,255,0.55)',padding:d(4)}]}>{aba('library')}{aba('playlist')}</View>
  {!items.length&&<Text style={[s.tinta,{fontSize:d(24),textAlign:'center',padding:d(20)}]}>Nada por aqui ainda. Importe arquivos de áudio ou vídeo, ou grave um vídeo seu.</Text>}
  {mediaRows(items,mode).map(({item:v,index:i})=>{const atual=i===index;const dur=v.durationMs!==undefined?(v.durationMs<1000?v.durationMs+' ms':format(v.durationMs/1000)):atual&&duration>0?format(duration):'';const fmt=formatoDoItem(v.file,v.name),tipo=tipoDoItem(v.kind);
   return <View key={v.id} style={[s.item,{borderRadius:d(30),padding:d(12)},atual&&s.itemAtual]}><View style={s.linha}>
    <Pressable testID={'midia-'+v.name} accessibilityRole="button" accessibilityLabel={(atual?'Em reprodução: ':'')+v.name+', '+tipo+' '+fmt+(dur?', '+dur:'')} accessibilityState={{disabled:loading,selected:atual}} disabled={loading} onPress={()=>open(items,i)} style={({pressed})=>[s.linha,{flex:1,gap:d(28)},pressed&&{opacity:.7}]}>
     <View style={[s.miniatura,{width:d(252),height:d(98),borderRadius:d(18)}]}>
      {v.kind==='video'&&thumbs[v.id]?<NativeImage source={thumbs[v.id]} contentFit="cover" style={StyleSheet.absoluteFill}/>:v.cover?<NativeImage source={{uri:new File(libraryDir(),v.cover).uri}} contentFit="cover" style={StyleSheet.absoluteFill}/>:<View style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center'}]}>{ico(v.kind==='audio'?P.itemAudio:P.itemVideo,56,"#7ee8ee")}</View>}
      {(v.kind==='video'&&thumbs[v.id]||v.cover)&&<View pointerEvents="none" style={{position:'absolute',left:'50%',top:'50%',marginLeft:-d(12),marginTop:-d(18),width:0,height:0,borderTopWidth:d(18),borderBottomWidth:d(18),borderLeftWidth:d(30),borderTopColor:'transparent',borderBottomColor:'transparent',borderLeftColor:'rgba(255,255,255,0.92)'}}/>}
      {!!dur&&<View style={[s.duracao,{right:d(10),bottom:d(8),borderRadius:d(14),paddingHorizontal:d(10),paddingVertical:d(2)}]}><Text style={[s.branco,{fontSize:d(20),fontWeight:'600'}]}>{dur}</Text></View>}</View>
     <View style={{flex:1}}><Text numberOfLines={2} style={[s.tinta,{fontSize:d(29),fontWeight:'800'}]}>{(atual?'▶ ':'')+tituloDoItem(v.name)}</Text>
      <View style={[s.linha,{gap:d(12),marginTop:d(10)}]}>{ico(v.kind==='audio'?P.itemAudio:P.itemVideo,34)}<Text style={[s.sub,{fontSize:d(22)}]}>{tipo}  •  {fmt}</Text></View></View></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={menu===v.id?'Fechar opções':'Opções'} accessibilityState={{disabled:loading,expanded:menu===v.id}} disabled={loading} onPress={()=>setMenu(menu===v.id?null:v.id)} style={({pressed})=>[{padding:d(14),borderRadius:d(24)},pressed&&s.pressed]}>{ico(P.opcoes,44)}</Pressable></View>
    {menu===v.id&&<View style={[s.linha,{flexWrap:'wrap',gap:d(10),paddingTop:d(12)}]}>{suportaDuracao(v)&&v.durationMs===undefined&&pilula('Medir duração local',()=>void measureExisting(v.id),loading)}{acoesPara(v.name).map(a=>pilula(rotuloDaAcao[a],()=>void sair(a,v),sharing))}{mode==='playlist'&&<>{pilula('Subir',()=>move(i,-1),loading||i===0)}{pilula('Descer',()=>move(i,1),loading||i===items.length-1)}</>}{pilula('Remover da playlist',()=>remove(i),loading)}</View>}</View>})}</View>;
 const Esquerda=<>{Topo}{Cabecalho}<View style={[s.vidro,{marginHorizontal:d(32),borderRadius:d(40),padding:d(8)}]}>{Palco}{Controles}</View></>;
 return <ImageBackground source={P.fundo} resizeMode="cover" style={s.root}><SafeAreaView style={{flex:1}}>
 {deitada?<ScrollView contentContainerStyle={[s.linha,{alignItems:'flex-start',justifyContent:'center',gap:d(40),paddingBottom:d(30)}]}><View style={{width:d(941)}}>{Esquerda}</View><View style={{width:d(941),gap:d(18),paddingTop:d(40)}}>{Seletores}{Lista}</View></ScrollView>
 :<ScrollView contentContainerStyle={{alignItems:'center',paddingBottom:d(30)}}><View style={{width:d(941),gap:d(18)}}>{Esquerda}{Seletores}{Lista}</View></ScrollView>}
 <Modal visible={showCaptionFullscreen} onRequestClose={()=>setCaptionFullscreen(false)} supportedOrientations={['portrait','landscape']} presentationStyle="fullScreen"><SafeAreaView style={s.fullscreen}>{showCaptionFullscreen&&<><View style={s.fullscreenStage}><VideoView player={video} style={s.fullscreenVideo} nativeControls={false} fullscreenOptions={{enable:false}}/>{subtitleText!==''&&<View pointerEvents="none" style={s.subtitleOverlay}><Text testID="legenda-na-tela" style={s.subtitleText}>{subtitleText}</Text></View>}</View><View style={s.fullscreenControls}><Text style={s.white}>{format(time)} / {format(duration)}</Text><Slider accessibilityLabel="Posição da mídia em tela cheia" minimumValue={0} maximumValue={duration>0?duration:1} value={clamp(time,duration)} disabled={!duration} onSlidingComplete={seek}/><View style={s.row}>{button('−10 s',()=>seek(time-10))}{button(playing?'Pausar':'Reproduzir',toggle)}{button('+10 s',()=>seek(time+10))}{button('Fechar tela cheia',()=>setCaptionFullscreen(false))}</View></View></>}</SafeAreaView></Modal>
 <BottomNavigation active="studio" onNavigate={go}/><StudioDrawer visible={drawer} onClose={()=>setDrawer(false)} onNavigate={go}/><EnviarTV visible={tvAberta} item={item} inicioMs={Math.round(time*1000)} onClose={()=>setTvAberta(false)} onEnviado={()=>{try{video.pause()}catch{}try{audio.pause()}catch{}}} onEspelhar={()=>{setTvAberta(false);transmitirAndroid()}}/><NotificationsPanel visible={avisosAbertos} avisos={avisos} onClose={()=>setAvisosAbertos(false)}/></SafeAreaView></ImageBackground>
}
const P={
 fundo:require('./assets/approved/estudio-pecas/fundo.jpg'),marca:require('./assets/approved/reprodutor-pecas/marca.png'),cabecalho:require('./assets/approved/reprodutor-pecas/cabecalho.png'),
 menu:require('./assets/approved/reprodutor-pecas/menu.png'),sino:require('./assets/approved/reprodutor-pecas/sino.png'),
 transmitir:require('./assets/approved/reprodutor-pecas/transmitir.png'),telaCheia:require('./assets/approved/reprodutor-pecas/tela-cheia.png'),
 anterior:require('./assets/approved/reprodutor-pecas/anterior.png'),voltar10:require('./assets/approved/reprodutor-pecas/voltar10.png'),avancar10:require('./assets/approved/reprodutor-pecas/avancar10.png'),proximo:require('./assets/approved/reprodutor-pecas/proximo.png'),
 cc:require('./assets/approved/reprodutor-pecas/cc.png'),audio:require('./assets/approved/reprodutor-pecas/audio.png'),velocidade:require('./assets/approved/reprodutor-pecas/velocidade.png'),seta:require('./assets/approved/reprodutor-pecas/seta.png'),
 mudo:require('./assets/approved/reprodutor-pecas/mudo.png'),volume:require('./assets/approved/reprodutor-pecas/volume.png'),
 pasta:require('./assets/approved/reprodutor-pecas/pasta.png'),lista:require('./assets/approved/reprodutor-pecas/lista.png'),
 itemVideo:require('./assets/approved/reprodutor-pecas/item-video.png'),itemAudio:require('./assets/approved/reprodutor-pecas/item-audio.png'),opcoes:require('./assets/approved/reprodutor-pecas/opcoes.png'),
};
const sombra={shadowColor:'#2b7d8c',shadowOpacity:.16,shadowRadius:10,shadowOffset:{width:0,height:4},elevation:3};
const s=StyleSheet.create({root:{flex:1,backgroundColor:palette.background},linha:{flexDirection:'row',alignItems:'center'},
 vidro:{backgroundColor:'rgba(244,251,254,0.78)',borderWidth:1.5,borderColor:'#ffffff',...sombra},pressed:{backgroundColor:'rgba(0,140,150,0.16)'},aberto:{borderColor:'#5fd3d8',backgroundColor:'rgba(225,248,250,0.95)'},
 ativo:{backgroundColor:'#0c9aa2',borderColor:'#8ff3f3'},abaAtiva:{backgroundColor:'#11a7ae',borderWidth:1.5,borderColor:'#8ff3f3',shadowColor:'#00c2c8',shadowOpacity:.45,shadowRadius:10,elevation:5},
 gaveta:{flexDirection:'row',flexWrap:'wrap',alignItems:'center'},titulo:{color:'#0b2233',fontWeight:'900',letterSpacing:-.5},sub:{color:'#2a4253'},tinta:{color:'#0b2233'},branco:{color:'#ffffff'},
 palco:{backgroundColor:'#0d2433',overflow:'hidden'},escuro:{backgroundColor:'rgba(8,30,44,0.62)',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'rgba(255,255,255,0.18)'},
 centro:{position:'absolute',backgroundColor:'rgba(255,255,255,0.16)',borderWidth:3,borderColor:'rgba(255,255,255,0.85)',alignItems:'center',justifyContent:'center'},
 tocar:{backgroundColor:'#0f9ba3',borderWidth:2,borderColor:'#8ff3f3',alignItems:'center',justifyContent:'center',shadowColor:'#00a9b1',shadowOpacity:.5,shadowRadius:12,shadowOffset:{width:0,height:5},elevation:6},
 ponto:{position:'absolute',backgroundColor:'#14c3c9',borderWidth:2,borderColor:'#fff'},
 item:{backgroundColor:'rgba(255,255,255,0.7)',borderWidth:1.5,borderColor:'#ffffff'},itemAtual:{borderColor:'#5fd3d8'},miniatura:{backgroundColor:'#10293a',overflow:'hidden'},duracao:{position:'absolute',backgroundColor:'rgba(6,20,30,0.72)'},
 row:{flexDirection:'row',flexWrap:'wrap',gap:7,alignItems:'center'},white:{color:palette.ink,fontWeight:'500'},button:{backgroundColor:palette.panel,borderWidth:1,borderColor:'#fff',padding:10,borderRadius:15},
 fullscreen:{flex:1,backgroundColor:'#000'},fullscreenStage:{flex:1,position:'relative',justifyContent:'center'},fullscreenVideo:{width:'100%',height:'100%',backgroundColor:'#000'},fullscreenControls:{padding:12,gap:8,backgroundColor:palette.background},
 subtitleOverlay:{position:'absolute',bottom:42,left:12,right:12,alignItems:'center'},subtitleText:{color:'#fff',backgroundColor:'#000d',fontWeight:'600',textAlign:'center',padding:4}});
