import React,{useRef,useState,useEffect} from 'react';
import {View,Text,Pressable,ScrollView,StyleSheet,SafeAreaView,Modal,Platform,Linking} from 'react-native';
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
import {Brand,BottomNavigation,palette} from './ApprovedGlass';
import {StudioDrawer} from './StudioHome';
import {mediaRows} from './approvedStudioModel';
import type {StudioRoute} from './studioNavigation';
import {MAX_SUBTITLE_BYTES,parseLocalSubtitles,subtitlesAt,type SubtitleCue} from './mediaSubtitles';
import {PLAYBACK_RATES,indexAfterEnd,nextRepeat,parsePlayerPrefs,repeatLabel,serializePlayerPrefs,stepIndex,type RepeatMode} from './mediaPlaylist';
import {cuesToSrt,evenCues,segmentsToCues} from './mediaSubtitleGen';
import {transcreverArquivo,type TrabalhoLegenda} from './mediaSubtitleNative';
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
 const snapshot=useRef<LibrarySnapshot>(emptyLibrary());
 const [items,setItems]=useState<Item[]>([]),[index,setIndex]=useState(-1),[message,setMessage]=useState('Importe arquivos locais de áudio ou vídeo.'),[rate,setRate]=useState(1),[volume,setVolume]=useState(1),[muted,setMuted]=useState(false),[loading,setLoading]=useState(false);
 const video=useVideoPlayer(null,p=>{p.timeUpdateEventInterval=.25;p.allowsExternalPlayback=true});
 const [sharing,setSharing]=useState(false),completing=useRef(false);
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
 useEffect(()=>{alive.current=true;try{const loaded=loadLibrary(mediaStore());snapshot.current=loaded;try{const f=prefsFile();const p=parsePlayerPrefs(f.exists?f.textSync():null);setRepeat(p.repeat);setRate(p.rate);setVolume(p.volume)}catch{/* preferências ilegíveis: usa o padrão */}setPrefsReady(true);setItems(localItems(loaded));setReady(true);if(loaded.items.length)setMessage('Biblioteca local recuperada. Selecione uma mídia.');void completar()}catch(e){setMessage(String(e))}return()=>{alive.current=false;++generation.current;gerandoRef.current?.cancelar()}},[]);
 // Repetir, velocidade e volume ficam salvos para a próxima vez.
 useEffect(()=>{if(!prefsReady)return;try{writeText(prefsFile(),serializePlayerPrefs({repeat,rate,volume}))}catch{/* sem gravação: segue com o valor em memória */}},[repeat,rate,volume,prefsReady]);
 // Miniatura e duração para toda a biblioteca, um item por vez, sem travar a reprodução.
 async function completar(){if(completing.current)return;completing.current=true;try{for(const row of [...snapshot.current.items]){if(!alive.current)return;const uri=new File(libraryDir(),row.file).uri;let next=row;if(next.durationMs===undefined)next=await medirNoArquivo(next,new File(libraryDir(),row.file));if(row.kind==='video'){const r=await inspecionarVideo(uri,next.durationMs===undefined);if(!alive.current)return;if(r.thumb){const thumb=r.thumb;setThumbs(old=>({...Object.fromEntries(Object.entries(old).filter(([id])=>id!==row.id).slice(-47)),[row.id]:thumb}))}if(next.durationMs===undefined&&r.durationMs&&r.durationMs<=86400000)next={...next,durationMs:r.durationMs}}else if(next.durationMs===undefined){const ms=await duracaoAudioNativa(uri);if(!alive.current)return;if(ms&&ms<=86400000)next={...next,durationMs:ms}}
   if(next!==row&&snapshot.current.items.some(x=>x.id===row.id)){try{saveLibrary(snapshot.current.items.map(x=>x.id===row.id?{...x,durationMs:next.durationMs,cover:next.cover}:x))}catch{/* outra gravação venceu; tenta de novo ao reabrir */}}}}finally{completing.current=false}}
 async function sair(acao:AcaoArquivo,v:Item){if(sharing)return;setSharing(true);try{setMessage(await executarAcao(acao,{uri:v.uri,nome:v.name}))}catch(e){setMessage(String(e))}finally{setSharing(false)}}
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
  }catch(e){if(alive.current&&token===generation.current)setMessage(e instanceof Error?e.message:String(e))}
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
  const first=snapshot.current.items.length;saveAttempted=true;const list=saveLibrary([...snapshot.current.items,...incoming]);committed=true;started=true;open(list,first);void completar();
 }catch(e){if(alive.current)setMessage(String(e))}finally{if(!committed&&!saveAttempted)for(const f of copied){try{if(f.exists)f.delete()}catch{}}if(alive.current&&!started)setLoading(false)}}
 function seek(t:number){const n=clamp(t,duration);if(isVideo)video.currentTime=n;else void audio.seekTo(n)}
 function toggle(){if(playing){if(isVideo)video.pause();else audio.pause()}else{if(isVideo)video.play();else audio.play()}}
 function remove(i:number){if(!ready||loading||!items[i])return;try{const active=items[index]?.id,removed=items[i].id;const next=saveLibrary(snapshot.current.items.filter(x=>x.id!==removed));setMenu(null);if(active===removed){++generation.current;video.pause();audio.pause();setIndex(-1);setLoading(false);setMessage('Item removido da playlist. Arquivo original preservado.');if(next.length)open(next,Math.min(i,next.length-1))}else{setIndex(next.findIndex(x=>x.id===active))}}catch(e){setMessage(String(e))}}
 async function measureExisting(id:string){if(!ready||loading)return;const row=snapshot.current.items.find(x=>x.id===id);if(!row||!suportaDuracao(row))return;setLoading(true);try{const next=await measuredItem(row,new File(libraryDir(),row.file));if(!alive.current)return;if(next.durationMs===undefined){setMessage('Duração não confirmada neste formato ou limite. Arquivo preservado.');return}saveLibrary(snapshot.current.items.map(x=>x.id===id?next:x));setMessage('Duração medida no arquivo local: '+(next.durationMs<1000?next.durationMs+' ms':format(next.durationMs/1000)))}catch(e){if(alive.current)setMessage(String(e))}finally{if(alive.current)setLoading(false)}}
 function move(i:number,delta:-1|1){if(!ready||loading||!items[i])return;try{const active=items[index]?.id;const next=saveLibrary(moveLibraryItem(snapshot.current.items,items[i].id,delta));setIndex(next.findIndex(x=>x.id===active))}catch(e){setMessage(String(e))}}
 function go(route:StudioRoute){video.pause();audio.pause();setDrawer(false);onNavigate(route)}
 function enterFullscreen(){if(hasLocalCaptions){setCaptionFullscreen(true);return}void view.current?.enterFullscreen()}
 const button=(label:string,fn:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={fn} style={[s.button,disabled&&{opacity:.4}]}><Text style={s.white}>{label}</Text></Pressable>;
 return <SafeAreaView style={s.root}><ScrollView contentContainerStyle={s.body}>
 <View style={s.row}>{button('Menu',()=>setDrawer(true))}<Brand compact/>{button('Voltar',()=>{video.pause();audio.pause();onBack()})}</View><Text style={s.title}>Reprodutor de áudio e vídeo</Text><Text style={s.white}>Assista, ouça e gerencie seus conteúdos multimídia.</Text>
 {button('Importar arquivos locais',()=>void pick(),loading||!ready)}
 <View style={s.panel}>{isVideo&&!showCaptionFullscreen&&<View style={s.videoPane}><VideoView ref={view} player={video} style={s.video} nativeControls fullscreenOptions={{enable:!hasLocalCaptions}}/>{subtitleText!==''&&<View pointerEvents="none" style={s.subtitleOverlay}><Text style={s.subtitleText}>{subtitleText}</Text></View>}</View>}
 {item&&!isVideo&&<View style={s.cover}><Text style={s.title}>Áudio</Text><Text style={s.white}>{item.name}</Text></View>}
 <Text style={s.white}>{message}</Text>
 {isVideo&&vStatus?.status==='error'&&<Text style={s.white}>Formato não suportado ou erro ao reproduzir.</Text>}
 <Text accessibilityLabel={'Posição '+format(time)+' de '+format(duration)} style={s.white}>{format(time)} / {format(duration)}</Text>
 <Slider accessibilityLabel="Posição da mídia" minimumValue={0} maximumValue={duration>0?duration:1} value={clamp(time,duration)} disabled={!item||loading||!duration} onSlidingComplete={seek}/>
 <View style={s.row}>{button('Anterior',()=>open(items,stepIndex(index,items.length,-1,repeat)),stepIndex(index,items.length,-1,repeat)<0||loading)}{button('−10 s',()=>seek(time-10),!item||loading)}{button(playing?'Pausar':'Reproduzir',toggle,!item||loading)}{button('+10 s',()=>seek(time+10),!item||loading)}{button('Próximo',()=>open(items,stepIndex(index,items.length,1,repeat)),stepIndex(index,items.length,1,repeat)<0||loading)}</View>
 </View><View style={s.row}>{button('Legendas',()=>setPanel(v=>v==='subtitles'?null:'subtitles'),!isVideo)}{button('Áudio',()=>setPanel(v=>v==='audio'?null:'audio'),!isVideo)}{button('Velocidade '+rate+'×',()=>setPanel(v=>v==='speed'?null:'speed'))}{button(repeatLabel(repeat),()=>setRepeat(nextRepeat))}</View>{panel==='speed'&&<View style={s.row}>{PLAYBACK_RATES.map(v=><React.Fragment key={v}>{button(v+'×'+(v===rate?' selecionado':''),()=>setRate(v))}</React.Fragment>)}</View>}
 <Text style={s.white}>Volume {Math.round(volume*100)}%</Text><Slider accessibilityLabel="Volume" minimumValue={0} maximumValue={1} value={volume} onValueChange={setVolume}/>
 <View style={s.row}>{button(muted?'Ativar som':'Silenciar',()=>setMuted(v=>!v))}{button('Tela cheia',enterFullscreen,!isVideo||loading)}{Platform.OS==='ios'?<View style={[s.button,s.airplay]} accessibilityLabel="AirPlay: transmitir para TV ou caixa de som"><VideoAirPlayButton tint={palette.ink} activeTint="#0F766E" prioritizeVideoDevices={isVideo} style={{width:28,height:28}}/><Text style={s.white}>AirPlay</Text></View>:button('Transmitir',transmitirAndroid)}</View>
 {isVideo&&panel==='subtitles'&&<>
  <Text style={s.title}>Legendas</Text>
  <View style={s.row}>
   {button('Importar legenda SRT ou VTT',()=>void importSubtitles(),loading)}
   {gerando?button('Cancelar geração da legenda',()=>gerando.cancelar()):button('Gerar legenda pela fala',()=>void generateSubtitles(),loading)}
   {item?.subtitle&&button('Usar '+item.subtitle.name,()=>void useSavedSubtitles(item),loading)}
   {button('Desativar legendas',()=>{setLocalSubtitles(null);video.subtitleTrack=null},loading)}
   {video.availableSubtitleTracks.map((track,i)=><React.Fragment key={i}>
    {button(track.label||track.language||'Legenda incorporada '+(i+1),()=>{setLocalSubtitles(null);video.subtitleTrack=track},loading)}
   </React.Fragment>)}
  </View>
 </>}{isVideo&&panel==='audio'&&<><Text style={s.title}>Faixas de áudio</Text><View style={s.row}>{video.availableAudioTracks.map((t,i)=><React.Fragment key={i}>{button(t.label||t.language||'Áudio '+(i+1),()=>{video.audioTrack=t})}</React.Fragment>)}</View></>}
 <View style={s.segment}>{(['library','playlist'] as const).map(m=><Pressable key={m} accessibilityRole="tab" accessibilityState={{selected:mode===m}} onPress={()=>setMode(m)} style={[s.segmentTab,mode===m&&s.active]}><Text style={[s.white,mode===m&&{color:'#fff'}]}>{m==='library'?'Biblioteca':'Playlist'}</Text></Pressable>)}</View>{mediaRows(items,mode).map(({item:v,index:i})=><View key={v.id} style={s.item}>{v.kind==='video'&&thumbs[v.id]?<NativeImage source={thumbs[v.id]} contentFit="cover" style={s.thumb} accessibilityLabel={'Quadro real de '+v.name}/>:v.cover?<NativeImage source={{uri:new File(libraryDir(),v.cover).uri}} contentFit="cover" style={s.thumb} accessibilityLabel={'Capa de '+v.name}/>:<View style={[s.thumb,s.thumbVazia]} accessibilityLabel={(v.kind==='audio'?'Áudio ':'Vídeo ')+v.name}><Text style={s.thumbIcone}>{v.kind==='audio'?'♪':'▶'}</Text></View>}{button((i===index?'Em reprodução: ':'')+v.name,()=>open(items,i),loading)}<Text style={s.white}>{v.kind==='audio'?'Áudio':'Vídeo'}{v.durationMs!==undefined?' · '+(v.durationMs<1000?v.durationMs+' ms':format(v.durationMs/1000)):i===index&&duration>0?' · '+format(duration):''}</Text>{button(menu===v.id?'Fechar opções':'Opções',()=>setMenu(menu===v.id?null:v.id),loading)}{menu===v.id&&<View style={s.row}>{suportaDuracao(v)&&v.durationMs===undefined&&button('Medir duração local',()=>void measureExisting(v.id),loading)}{acoesPara(v.name).map(a=><React.Fragment key={a}>{button(rotuloDaAcao[a],()=>void sair(a,v),sharing)}</React.Fragment>)}{mode==='playlist'&&<>{button('Subir',()=>move(i,-1),loading||i===0)}{button('Descer',()=>move(i,1),loading||i===items.length-1)}</>}{button('Remover da playlist',()=>remove(i),loading)}</View>}</View>)}
 </ScrollView><Modal visible={showCaptionFullscreen} onRequestClose={()=>setCaptionFullscreen(false)} supportedOrientations={['portrait','landscape']} presentationStyle="fullScreen"><SafeAreaView style={s.fullscreen}>{showCaptionFullscreen&&<><View style={s.fullscreenStage}><VideoView player={video} style={s.fullscreenVideo} nativeControls={false} fullscreenOptions={{enable:false}}/>{subtitleText!==''&&<View pointerEvents="none" style={s.subtitleOverlay}><Text style={s.subtitleText}>{subtitleText}</Text></View>}</View><View style={s.fullscreenControls}><Text style={s.white}>{format(time)} / {format(duration)}</Text><Slider accessibilityLabel="Posição da mídia em tela cheia" minimumValue={0} maximumValue={duration>0?duration:1} value={clamp(time,duration)} disabled={!duration} onSlidingComplete={seek}/><View style={s.row}>{button('−10 s',()=>seek(time-10))}{button(playing?'Pausar':'Reproduzir',toggle)}{button('+10 s',()=>seek(time+10))}{button('Fechar tela cheia',()=>setCaptionFullscreen(false))}</View></View></>}</SafeAreaView></Modal><BottomNavigation active="studio" onNavigate={go}/><StudioDrawer visible={drawer} onClose={()=>setDrawer(false)} onNavigate={go}/></SafeAreaView>
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:palette.background},body:{padding:12,gap:10},row:{flexDirection:'row',flexWrap:'wrap',gap:7,alignItems:'center'},title:{color:palette.ink,fontSize:23,fontWeight:'800'},white:{color:palette.ink,fontWeight:'500'},button:{backgroundColor:palette.panel,borderWidth:1,borderColor:'#fff',padding:10,borderRadius:15},fullscreen:{flex:1,backgroundColor:'#000'},fullscreenStage:{flex:1,position:'relative',justifyContent:'center'},fullscreenVideo:{width:'100%',height:'100%',backgroundColor:'#000'},fullscreenControls:{padding:12,gap:8,backgroundColor:palette.background},videoPane:{position:'relative'},video:{width:'100%',aspectRatio:16/9,backgroundColor:'#000',borderRadius:20},subtitleOverlay:{position:'absolute',bottom:42,left:12,right:12,alignItems:'center'},subtitleText:{color:'#fff',backgroundColor:'#000d',fontWeight:'600',textAlign:'center',padding:4},cover:{padding:30,alignItems:'center',borderRadius:20,backgroundColor:'#c7e8ef'},panel:{padding:8,gap:8,backgroundColor:palette.panel,borderRadius:24,borderWidth:1,borderColor:'#fff'},segment:{flexDirection:'row',padding:5,borderRadius:23,backgroundColor:palette.panel,borderWidth:1,borderColor:'#fff'},segmentTab:{flex:1,padding:10,borderRadius:20,alignItems:'center'},active:{backgroundColor:palette.active},thumb:{width:80,height:48,borderRadius:8},thumbVazia:{backgroundColor:'#c7e8ef',alignItems:'center',justifyContent:'center'},thumbIcone:{color:palette.ink,fontSize:22,fontWeight:'800'},airplay:{flexDirection:'row',alignItems:'center',gap:4,paddingVertical:4},item:{backgroundColor:palette.panel,borderWidth:1,borderColor:'#fff',borderRadius:18,padding:8,gap:6}});
