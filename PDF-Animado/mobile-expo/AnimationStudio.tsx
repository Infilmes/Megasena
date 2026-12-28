import React,{useEffect,useRef,useState,useMemo} from 'react';
import {Modal,View,Text,TextInput,Pressable,ScrollView,Image,SafeAreaView,StyleSheet,PanResponder,useWindowDimensions,type ImageSourcePropType} from 'react-native';
import Slider from '@react-native-community/slider';
import * as DocumentPicker from 'expo-document-picker';
import {Directory,File,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import {archiveAnimationProject,openAnimationArchive,type ArchiveStore} from './newAnimationProject';
import AnimationStage from './AnimationStage';
import ExportarVideoAnimar from './ExportarVideoAnimar';
import {Brand,palette} from './ApprovedGlass';
import TimelineStrip from './TimelineStrip';
import TimelineAudio,{GravarNarracaoAnimar} from './TimelineAudio';
import {previewMix} from './animationPreviewMix';
import {type TimedAudio} from './timedAudio';
import {mp4Duration} from './timedVideo';
import {animarAudioDuration,animarAudioMimes,animarAudioExt,ANIMAR_AUDIO_MAX} from './animarAudio';
import {effectNames} from './animarEfeitos';
import {retirarPedido} from './studioHandoff';
import {retirarImagem} from './ilustrarEntrega';
import {avisar,avisosAtuais,assinarAvisos,lerTodos,naoLidos,type Aviso} from './studioNotifications';
import {NotificationsPanel} from './StudioHome';
import TelaoCriar from './TelaoCriar';
import {TELAO_ATIVO} from './recursos';
import {validateCover} from './bookCover';
import {depthMotions} from './timelineModel';
import {ease as easeDe,migrarPosicao,animationExample,blank,validate,pose,properties,put,removeKey,reorder,duplicate,resize,edit,curve,splitAt,setDuration,stepFrame,timecode,settingsOf,fpsOptions,aspects,effectTypes,layerKind,type Settings,type EffectType,type Timeline,type Property,type Easing,type Curve,type Layer} from './timelineModel';
import {escolherImagem} from './galeria';
import {nomesPredefinicoes,aplicarPredefinicao,curvasProntas,mudarCurva,moverChave,moverCamada,moverBorda,alternarTrava,apagarCamada,trazerFrente,arrastarNaLista,volumePrevia,type Predefinicao} from './animarMovimentos';
import {iaMotion,exemplosIAMotion,camadaCitada,textoEntreAspas} from './animarIAMotion';
import {calcularProfundidade} from './profundidadeModelo';
import {nomeMovimento} from './olhoNu';
import {NOME_PERSONAGEM,type Personagem} from './telaoCena';
import {acrescentarTelao,acrescentarCriado} from './telaoCamada';
import {gravarSomTelao} from './telaoArquivos';
import {retirarTelao} from './telaoEntrega';
const project=()=>new File(Paths.document,'pdfanimado-animation-v1.json');
const archiveDir=()=>new Directory(Paths.document,'pdfanimado-animation-archives-v1');
function archives():ArchiveStore{const dir=archiveDir();dir.create({idempotent:true,intermediates:true});const file=(id:string)=>new File(dir,id+'.json');return {has:id=>file(id).exists,write:(id,text)=>{const f=file(id);if(f.exists)throw Error('Projeto arquivado já existe.');f.create();f.writeSync(text)},read:id=>file(id).textSync()}}
function archiveIds(){const dir=archiveDir();if(!dir.exists)return [];return dir.list().filter((f):f is File=>f instanceof File&&/^[a-f0-9-]{36}\.json$/.test(f.name)).sort((a,b)=>(b.modificationTime??0)-(a.modificationTime??0)).map(f=>f.name.slice(0,-5))}

let serial=0;const id=()=>Date.now()+'-'+(++serial);
export default function AnimationStudio({onBack,onUse}:{onBack:()=>void;onUse:(timeline:Timeline)=>void}){
 const [exportar,setExportar]=useState(false),[fullscreen,setFullscreen]=useState(false),[previewMuted,setPreviewMuted]=useState(false);
 const [t,setT]=useState<Timeline>(blank),[selected,setSelected]=useState(''),[time,setTime]=useState(0),[playing,setPlaying]=useState(false),[prop,setProp]=useState<Property>('opacity'),[easing,setEasing]=useState<Easing>('linear'),[custom,setCustom]=useState<Curve>([.25,.1,.25,1]),[status,setStatus]=useState(''),[loaded,setLoaded]=useState(false);
 const past=useRef<Timeline[]>([]),future=useRef<Timeline[]>([]),cursor=useRef(0);
 const [savedProjects,setSavedProjects]=useState<string[]>([]),[showArchives,setShowArchives]=useState(false);
 const layer=t.layers.find(l=>l.id===selected);const v=layer?pose(layer,time):null;
 useEffect(()=>{try{const f=project();if(f.exists){const p=migrarPosicao(validate(JSON.parse(f.textSync())));setT(p);setSelected(p.layers[0]?.id??'')}}catch(e){setStatus(String(e))}finally{setLoaded(true)}},[]);
 useEffect(()=>{if(!loaded)return;const p=retirarTelao();if(!p)return;if('criado' in p){const c=p.criado,k=id();change(()=>acrescentarCriado(t,k,c,p.folha,time,p.som));setSelected(k);setStatus('Seu Telão 3D foi acrescentado com o som. Exporte em vídeo ou leve ao PDF Animado.')}else addTelao(p.personagem,p.som)},[loaded]);
 useEffect(()=>{if(!loaded)return;try{const f=project();if(!f.exists)f.create();f.writeSync(JSON.stringify(t))}catch(e){setStatus(String(e))}},[t,loaded]);
 useEffect(()=>{if(!playing)return;const start=Date.now()-cursor.current;const tick=setInterval(()=>{const n=Math.min(t.duration,Date.now()-start);cursor.current=n;setTime(n);if(n>=t.duration)setPlaying(false)},32);return()=>clearInterval(tick)},[playing,t.duration]);
 function seek(n:number){cursor.current=Math.round(n);setTime(cursor.current)}
 function change(f:()=>Timeline){try{const next=validate(f());past.current=[...past.current.slice(-49),t];future.current=[];setT(next);if(time>next.duration)seek(next.duration);if(!next.layers.some(l=>l.id===selected)&&!(next.media??[]).some(c=>c.id===selected))setSelected(next.layers[0]?.id??'');setStatus('Alteração salva localmente.')}catch(e){setStatus(String(e))}}
 function switchProject(antigo:Timeline){const next=migrarPosicao(antigo);setPlaying(false);seek(0);past.current=[];future.current=[];setT(next);setSelected(next.layers[0]?.id??'');setSavedProjects(archiveIds());setShowArchives(false)}
 function newProject(){if(!loaded)return;try{if(t.layers.length||t.media?.length||t.duration!==blank().duration)archiveAnimationProject(t,Crypto.randomUUID(),archives(),validate);switchProject(blank());setStatus('Novo projeto aberto. Projeto anterior arquivado.')}catch(e){setStatus(String(e))}}
 function restoreProject(id:string){if(!loaded)return;try{const next=openAnimationArchive(id,archives(),validate);if(t.layers.length||t.media?.length||t.duration!==blank().duration)archiveAnimationProject(t,Crypto.randomUUID(),archives(),validate);switchProject(next);setStatus('Projeto arquivado recuperado.')}catch(e){setStatus(String(e))}}
 function toggleArchives(){try{setSavedProjects(archiveIds());setShowArchives(v=>!v)}catch(e){setStatus(String(e))}}
 /** Camada travada: bloqueia edição (mostra o aviso) até destravar. */
 function livre(){if(layer?.locked){setStatus('A camada "'+layer.name+'" está travada. Toque em Destravar para editar.');return false}return !!layer}
 function update(f:(l:Layer)=>Layer){if(layer&&livre())change(()=>edit(t,layer.id,f))}
 const [pedidoIA,setPedidoIA]=useState(''),[resumoIA,setResumoIA]=useState<string[]>([]),[curvaNome,setCurvaNome]=useState('Linear'),[todasProps,setTodasProps]=useState(false);
 /** IA Motion: lê o pedido em português no aparelho e grava quadros-chave na camada (selecionada, citada pelo nome ou nova). */
 function criarComIA(){if(!loaded)return;const pedido=pedidoIA.trim();if(!pedido){setStatus('Descreva o movimento, por exemplo: '+exemplosIAMotion[0]+'.');return}setPlaying(false);
  try{let base=t,alvo=camadaCitada(t,pedido)?.id??layer?.id;if(!alvo){alvo=id();base=validate({...t,layers:[...t.layers,{id:alvo,name:'Texto animado',text:textoEntreAspas(pedido)??'Seu texto',visible:true,start:0,end:t.duration,tracks:{}}]})}
   const r=iaMotion(base,alvo,pedido,time),alvoFinal=alvo;change(()=>r.timeline);setSelected(alvoFinal);seek(r.inicio);setResumoIA([...r.resumo,...(r.comprimido?['Ajustado para caber no tempo da camada.']:[]),...r.naoEntendido.map(x=>'Não entendi: "'+x+'"')]);setStatus('IA Motion criou os quadros-chave ('+(r.inicio/1000).toFixed(2)+' s a '+(r.fim/1000).toFixed(2)+' s). Toque em Reproduzir.')}
  catch(e){setResumoIA([]);setStatus(e instanceof Error?e.message:String(e))}}
 // Texto pedido no campo do Estúdio vira uma camada de texto quando o projeto termina de carregar.
 useEffect(()=>{if(!loaded)return;const pedido=retirarPedido('animation');if(!pedido)return;const k=id(),texto=pedido.trim().slice(0,20000);change(()=>({...t,layers:[...t.layers,{id:k,name:'Texto do Estúdio',text:texto,visible:true,start:0,end:t.duration,tracks:{}}]}));setSelected(k);setStatus('Texto do Estúdio adicionado como camada.')},[loaded]);
 // Imagem gerada no Ilustrar (botão Animar) entra como camada de imagem.
 useEffect(()=>{if(!loaded)return;const img=retirarImagem();if(!img)return;const k=id();change(()=>({...t,layers:[...t.layers,{id:k,name:'Ilustração',text:'',image:img.uri,visible:true,start:0,end:t.duration,tracks:{}}]}));setSelected(k);setStatus('Ilustração adicionada como camada de imagem.')},[loaded]);
 function add(image?:string){const k=id();change(()=>({...t,layers:[...t.layers,{id:k,name:image?'Imagem':'Texto',text:image?'':'Novo texto',image,visible:true,start:0,end:t.duration,tracks:{}}]}));setSelected(k)}
 function addEffect(type:EffectType='brilho'){const k=id();change(()=>({...t,layers:[...t.layers,{id:k,name:'Efeito '+effectNames[type],text:'',kind:'effect',effect:{type,amount:.5},visible:true,start:Math.min(Math.round(time),t.duration-1),end:t.duration,tracks:{}}]}));setSelected(k)}
 async function pickImageCopy(prefix:string,type:string|string[]=['image/png','image/jpeg']){const p=await escolherImagem({type,copyToCacheDirectory:true});if(p.canceled)return null;const uri=p.assets[0].uri;if(!uri.startsWith('file:///'))throw Error('Imagem não local');const original=new File(uri),local=new File(Paths.document,prefix+id()+'-'+original.name.replace(/[^a-zA-Z0-9.]/g,'_'));await original.copy(local);return local.uri}
 function ebookCover():{uri?:string;title:string}{try{const f=new File(Paths.document,'pdfanimado-ebook-draft-v1.json');if(!f.exists)return {title:'Meu livro'};const d=JSON.parse(f.textSync());const title=typeof d.title==='string'&&d.title.trim()?d.title.trim().slice(0,200):'Meu livro';if(!d.cover)return {title};const c=validateCover(d.cover);return new File(c.uri).exists?{uri:c.uri,title}:{title}}catch{return {title:'Meu livro'}}}
 /** Telão 3D: bicho 3D que sai da tela, do cursor até o fim (uma volta), com o som sintetizado junto. */
 function addTelao(p:Personagem,som?:string|null){try{const k=id(),uri=som===undefined?gravarSomTelao(p):som;change(()=>acrescentarTelao(t,k,p,time,uri));setSelected(k);setStatus('Telão 3D ('+NOME_PERSONAGEM[p]+') acrescentado com o som. Exporte em vídeo ou leve ao PDF Animado.')}catch(e){setStatus(e instanceof Error?e.message:String(e))}}
 async function addBook(){try{let {uri,title}=ebookCover();if(!uri){setStatus('Sem capa no e-book: escolha a imagem da capa.');uri=await pickImageCopy('animation-capa-')??undefined;if(!uri)return}const k=id(),cover=uri;change(()=>({...t,layers:[...t.layers,{id:k,name:'Livro 3D',text:title,image:cover,kind:'book3d',book:{turns:1},visible:true,start:0,end:t.duration,tracks:{}}]}));setSelected(k)}catch(e){setStatus(String(e))}}
 async function olhoNu(){if(!layer?.image)return;const alvo=layer.id,foto=layer.image;try{setStatus('Preparando a profundidade no aparelho…');const r=await calcularProfundidade(foto,(_f,texto)=>setStatus(texto));change(()=>edit(t,alvo,l=>({...l,kind:'depth3d',depth3d:{amount:1,motion:'orbita',map:r.mapaPngUri}})));setStatus('Camada virou 3D a olho nu (profundidade em '+(r.ms/1000).toFixed(1)+' s).')}catch(e){setStatus(e instanceof Error?e.message:String(e))}}
 async function changeCover(){try{const uri=await pickImageCopy('animation-capa-');if(uri)update(l=>({...l,image:uri}))}catch(e){setStatus(String(e))}}
 const fps=settingsOf(t).fps,tc=timecode(time,fps);
 function frame(dir:1|-1){setPlaying(false);seek(stepFrame(time,dir,fps,t.duration))}
 function cut(){if(!selected){setStatus('Selecione uma camada ou faixa para cortar.');return}if(t.layers.find(l=>l.id===selected)?.locked){setStatus('Camada travada. Destrave para cortar.');return}setPlaying(false);const k=(t.media??[]).some(c=>c.id===selected)?Crypto.randomUUID():id();change(()=>splitAt(t,selected,time,k));setSelected(k)}
 function adjust(f:(c:Settings)=>Settings){change(()=>({...t,settings:f(settingsOf(t))}))}
 const [durationText,setDurationText]=useState(''),[colorText,setColorText]=useState('');
 function useInPDF(){setPlaying(false);try{const ok=validate(t);avisar({titulo:'Animação enviada',texto:'A animação seguiu para Criar meu PDF Animado'+(ok.media?.some(c=>c.kind!=='VIDEO')?' com o áudio (WAV, MP3, AAC ou M4A).':'.'),tipo:'sucesso'});onUse(ok)}catch(e){setStatus(String(e))}}
 async function pick(){try{const uri=await pickImageCopy('animation-','image/*');if(uri)add(uri)}catch(e){setStatus(String(e))}}
 async function addTrack(video=false){if(!loaded)return;setPlaying(false);try{const p=await DocumentPicker.getDocumentAsync({type:video?'video/mp4':animarAudioMimes,copyToCacheDirectory:true});if(p.canceled)return;const uri=p.assets[0].uri;if(!uri.startsWith('file:///'))throw Error('Áudio não local.');const src=new File(uri);if(!src.exists||src.size<44||src.size>ANIMAR_AUDIO_MAX)throw Error('Arquivo fora do limite (até 64 MB).');const data=await src.bytes(),info=video?{format:'mp4',ms:mp4Duration(data)}:animarAudioDuration(data),duration=info.ms,key=Crypto.randomUUID(),dest=new File(Paths.document,'animation-media-'+key+(video?'.mp4':animarAudioExt[info.format as keyof typeof animarAudioExt]));if(dest.exists)throw Error('Preserve o original.');await src.copy(dest);if(dest.size!==src.size)throw Error('Cópia de áudio incompleta.');const clip:TimedAudio={id:key,title:p.assets[0].name.slice(0,240),kind:video?'VIDEO':'SOUNDTRACK',localPath:dest.uri,startMs:Math.round(time),sourceDurationMs:duration,sourceInMs:0,sourceOutMs:duration,volume:1,muted:false};change(()=>({...t,duration:Math.max(t.duration,clip.startMs+duration),media:[...(t.media??[]),clip]}))}catch(e){setStatus(String(e))}}
 function editTrack(id:string,update:(clip:TimedAudio)=>TimedAudio){setPlaying(false);change(()=>({...t,media:(t.media??[]).map(c=>c.id===id?update(c):c)}))}
 function key(value:number,c?:Curve){if(layer&&livre())change(()=>put(t,layer.id,prop,{time:Math.round(time),value,ease:easing,curve:c??curvasProntas.find(x=>x.nome===curvaNome)?.curve}))}
 function undo(){const p=past.current.pop();if(p){future.current.push(t);setT(p);setSelected(p.layers[0]?.id??'');seek(Math.min(time,p.duration))}}
 function redo(){const p=future.current.pop();if(p){past.current.push(t);setT(p);setSelected(p.layers[0]?.id??'');seek(Math.min(time,p.duration))}}
 const hasContent = t.layers.length > 0 || (t.media?.length ?? 0) > 0;
 const playLabel = playing ? 'Pausar' : hasContent ? 'Reproduzir' : 'Reproduzir exemplo';
 function togglePlay() {
  if (playing) { setPlaying(false); return; }
  if (!loaded) return;
  if (!hasContent) {
   const sample = animationExample();
   change(() => sample);
   setSelected(sample.layers[0].id);
   seek(0);
   setStatus('Exemplo editável aberto. Toque em Exportar para enviar ao PDF.');
  } else if (time >= t.duration) seek(0);
  setPlaying(true);
 }
 const [previewVol,setPreviewVol]=useState(1);
 const previewTimeline=useMemo(()=>volumePrevia(previewMix(t,previewMuted),previewVol),[t,previewMuted,previewVol]);
 const button=(label:string,fn:()=>void,disabled=false,testID?:string)=><Pressable testID={testID} accessibilityRole="button" onPress={fn} disabled={disabled} style={[s.button,disabled&&{opacity:.4}]}><Text style={s.text}>{label}</Text></Pressable>;
 const range=prop==='opacity'?[0,1,.05]:prop==='scale'?[.1,3,.05]:prop==='rotation'?[-360,360,1]:[-1,1,.05];
 // ---------- Apresentação igual à tela aprovada 07-animar.png (peças em assets/approved/animar-pecas) ----------
 const {width:telaW}=useWindowDimensions(),largura=Math.min(telaW,1300),u=largura/941;
 const d=(n:number)=>n*u,fs=(n:number,min=12)=>Math.max(n*u,min),toque=(n:number,min=40)=>Math.max(n*u,min);
 const [avisos,setAvisos]=useState<readonly Aviso[]>(avisosAtuais()),[avisosAbertos,setAvisosAbertos]=useState(false);
 useEffect(()=>{setAvisos(avisosAtuais());return assinarAvisos(l=>setAvisos(l))},[]);
 const pendentes=naoLidos(avisos);
 const [menuAdd,setMenuAdd]=useState(false),[telaoAberto,setTelaoAberto]=useState(false),[painel,setPainel]=useState<'ia'|'midia'|'narracao'|'ajustes'>('ia');
 const [todasPredef,setTodasPredef]=useState(false),[detalheTransf,setDetalheTransf]=useState(false),[listaCurvas,setListaCurvas]=useState(false),[bezierAberto,setBezierAberto]=useState(false),[volumeAberto,setVolumeAberto]=useState(false);
 const [aviso,setAviso]=useState('');useEffect(()=>{if(!status)return;setAviso(status);const k=setTimeout(()=>setAviso(''),8000);return()=>clearTimeout(k)},[status]);
 const rolagem=useRef<React.ComponentRef<typeof ScrollView>>(null),yPainel=useRef(0),[arrasto,setArrasto]=useState<{id:string;dy:number}|null>(null);
 function abrirPainel(p:typeof painel){setPainel(p);setTimeout(()=>rolagem.current?.scrollTo({y:Math.max(0,yPainel.current-d(20)),animated:true}),60)}
 function abrirAvisos(){setAvisosAbertos(true);lerTodos()}
 /** Telão 3D criado por descrição (qualquer coisa que a pessoa imaginar) entra como camada no cursor, com o som. */
 function receberTelao(tl:Timeline){setTelaoAberto(false);try{const l=tl.layers.find(x=>layerKind(x)==='telao3d');if(!l?.telao3d)throw Error('O Telão 3D não veio com a cena.');const som=tl.media?.[0]?.localPath??null;if(!l.telao3d.criado){addTelao(l.telao3d.personagem!,som);return}const k=id(),cena=l.telao3d.criado,folha=l.image!;change(()=>acrescentarCriado(t,k,cena,folha,time,som));setSelected(k);setStatus('Seu Telão 3D foi acrescentado com o som. Exporte em vídeo ou leve ao PDF Animado.')}catch(e){setStatus(e instanceof Error?e.message:String(e))}}
 function semCamada(){setStatus('Selecione uma camada na lista Camadas (ou crie uma no +).')}
 function predef(p:Predefinicao){if(!layer){semCamada();return}if(time<layer.start||time>=layer.end){setStatus('Leve o cursor para dentro da camada "'+layer.name+'" para aplicar o movimento.');return}if(livre())change(()=>aplicarPredefinicao(t,selected,p,time))}
 function duplicar(){if(!layer){semCamada();return}const k=id();change(()=>duplicate(t,selected,k));setSelected(k)}
 function excluir(){if((t.media??[]).some(c=>c.id===selected)){setPlaying(false);change(()=>({...t,media:(t.media??[]).filter(v=>v.id!==selected)}));return}if(!layer){semCamada();return}if(layer.locked){setStatus('Camada travada. Destrave para excluir.');return}change(()=>apagarCamada(t,selected))}
 const curvaAtual=curvasProntas.find(c=>c.nome===curvaNome)??curvasProntas[0];
 const curvaCurta:Record<string,string>={'Linear':'Linear','Acelerando (ease in)':'Ease In','Freando (ease out)':'Ease Out','Suave (ease in out)':'Ease In Out'};
 const valorCurva=(x:number)=>bezierAberto?curve(x,custom):curvaAtual.curve?curve(x,curvaAtual.curve):easeDe(x,curvaAtual.ease);
 const P=PECAS;
 const miniatura=(l:Layer):ImageSourcePropType|null=>{const k=layerKind(l);if(k==='book3d')return l.image?{uri:l.image}:P.miniaturaLivro;if(k==='effect'||k==='telao3d')return P.miniaturaEfeitos;if(k==='image'||k==='depth3d')return l.image?{uri:l.image}:P.imagemIc;return null};
 const alturaLinha=toque(62,44)+d(10);
 const lista=[...t.layers].reverse();
 const linhaCamada=(l:Layer,i:number)=>{const sel=selected===l.id,mini=miniatura(l),k=layerKind(l),desl=arrasto?.id===l.id?arrasto.dy:0;return <View key={l.id} style={[{gap:d(6)},desl?{transform:[{translateY:desl}],zIndex:5}:null]}>
  <Pressable testID={'camada-'+i} accessibilityRole="button" accessibilityLabel={'Camada '+l.name+(sel?', selecionada':'')+(l.locked?', travada':'')} accessibilityState={{selected:sel}} onPress={()=>setSelected(l.id)} style={[s.camada,{borderRadius:d(20),minHeight:toque(62,44),paddingHorizontal:d(10),gap:d(10)},sel&&s.camadaSel,desl?s.camadaArrastada:null]}>
   <Pressable accessibilityRole="button" accessibilityLabel={(l.visible?'Ocultar ':'Mostrar ')+l.name} onPress={()=>change(()=>edit(t,l.id,x=>({...x,visible:!x.visible})))} hitSlop={10}><Icone src={P.olho} n={34} cor={l.visible?undefined:'#9aa9b3'}/></Pressable>
   <View style={[s.mini,{width:d(76),height:d(52),borderRadius:d(10),minWidth:30,minHeight:22}]}>{mini?<Image source={mini} resizeMode={k==='image'||k==='depth3d'||(k==='book3d'&&!!l.image)?'cover':'contain'} style={{width:'100%',height:'100%'}}/>:<Icone src={P.textoT} n={34}/>}</View>
   <Text numberOfLines={1} style={[s.nome,{fontSize:fs(22,12),flex:1},sel&&{fontWeight:'700'}]}>{l.locked?'🔒 ':''}{l.name}</Text>
   <Alca rotulo={'Arrastar '+l.name+' para mudar a ordem'} tam={toque(30,26)} onMover={dy=>setArrasto({id:l.id,dy})} onSoltar={dy=>{setArrasto(null);const p=Math.round(dy/alturaLinha);if(p)change(()=>arrastarNaLista(t,l.id,p))}} onCancelar={()=>setArrasto(null)} onSubir={()=>change(()=>trazerFrente(t,l.id,1))} onDescer={()=>change(()=>trazerFrente(t,l.id,-1))}/>
  </Pressable>
  {sel&&<View style={[s.linha,{gap:d(8),paddingLeft:d(8),flexWrap:'wrap'}]}>
   <Pressable accessibilityRole="button" accessibilityLabel={'Trazer '+l.name+' para a frente'} disabled={i===0} onPress={()=>change(()=>trazerFrente(t,l.id,1))} style={[s.miniBotao,i===0&&{opacity:.35}]}><Text style={[s.chipTexto,{fontSize:fs(20,12)}]}>▲</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={'Levar '+l.name+' para trás'} disabled={i===lista.length-1} onPress={()=>change(()=>trazerFrente(t,l.id,-1))} style={[s.miniBotao,i===lista.length-1&&{opacity:.35}]}><Text style={[s.chipTexto,{fontSize:fs(20,12)}]}>▼</Text></Pressable>
   <Pressable accessibilityRole="button" onPress={()=>change(()=>alternarTrava(t,l.id))} style={s.miniBotao}><Text style={[s.chipTexto,{fontSize:fs(20,12)}]}>{l.locked?'Destravar':'Travar'}</Text></Pressable>
   <Pressable accessibilityRole="button" disabled={!!l.locked} onPress={()=>change(()=>apagarCamada(t,l.id))} style={[s.miniBotao,!!l.locked&&{opacity:.35}]}><Text style={[s.chipTexto,{fontSize:fs(20,12)}]}>Apagar</Text></Pressable>
  </View>}
 </View>};
 const linhaMidia=(c:TimedAudio)=>{const sel=selected===c.id;return <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={'Faixa '+c.title+(sel?', selecionada':'')} onPress={()=>{setSelected(c.id);abrirPainel('midia')}} style={[s.camada,{borderRadius:d(20),minHeight:toque(62,44),paddingHorizontal:d(10),gap:d(10)},sel&&s.camadaSel]}>
  <Pressable accessibilityRole="button" accessibilityLabel={(c.muted?'Ativar áudio de ':'Silenciar ')+c.title} onPress={()=>editTrack(c.id,v=>({...v,muted:!v.muted}))} hitSlop={10}><Icone src={P.olho} n={34} cor={c.muted?'#9aa9b3':undefined}/></Pressable>
  <View style={[s.mini,{width:d(76),height:d(52),borderRadius:d(10),minWidth:30,minHeight:22}]}><Icone src={c.kind==='VIDEO'?P.midia:c.kind==='NARRATION'?P.microfone:P.trilha} n={34}/></View>
  <Text numberOfLines={1} style={[s.nome,{fontSize:fs(22,12),flex:1}]}>{c.kind==='VIDEO'?'Vídeo':c.kind==='NARRATION'?'Narração':c.kind==='EFFECT'?'Efeito sonoro':'Trilha'}</Text>
 </Pressable>};
 const addItem=(rot:string,src:ImageSourcePropType,fn:()=>void,testID:string)=><Pressable key={rot} testID={testID} accessibilityRole="button" accessibilityLabel={rot} onPress={()=>{setMenuAdd(false);fn()}} style={({pressed})=>[s.menuItem,pressed&&s.apertado]}><Image source={src} resizeMode="contain" style={{width:30,height:30}}/><Text style={s.menuTexto}>{rot}</Text></Pressable>;
 const ferramenta=(rot:string,src:ImageSourcePropType,p:typeof painel,testID:string)=><Pressable key={p} testID={testID} accessibilityRole="button" accessibilityLabel={rot.replace('\n',' ')} accessibilityState={{selected:painel===p}} onPress={()=>abrirPainel(p)} style={({pressed})=>[{flex:1,alignItems:'center',gap:d(10)},pressed&&s.apertado]}><View style={[s.quadrado,{width:toque(80,40),height:toque(80,40),borderRadius:d(22)},painel===p&&s.quadradoAtivo]}><Icone src={src} n={48}/></View><Text style={[s.rotulo,{fontSize:fs(19,9)}]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.75}>{rot}</Text></Pressable>;
 const transf=(rot:string,src:ImageSourcePropType,p:Property,ativo:boolean)=><Pressable key={rot} accessibilityRole="button" accessibilityLabel={rot} accessibilityState={{selected:ativo}} onPress={()=>{if(p==='x'&&(prop==='x'||prop==='y'))setProp(prop==='x'?'y':'x');else setProp(p)}} style={({pressed})=>[{flex:1,alignItems:'center',gap:d(10)},pressed&&s.apertado]}><View style={[s.quadrado,{width:toque(80,40),height:toque(80,40),borderRadius:d(22)},ativo&&s.quadradoAtivo]}><Icone src={src} n={50}/></View><Text style={[s.rotulo,{fontSize:fs(19,10)},ativo&&{color:'#0b8f93',fontWeight:'700'}]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7}>{rot}</Text></Pressable>;
 const preset=(rot:string,nome:Predefinicao,src:ImageSourcePropType|null)=><Pressable key={rot} accessibilityRole="button" accessibilityLabel={nome} onPress={()=>predef(nome)} style={({pressed})=>[{flex:1,alignItems:'center',gap:d(10)},pressed&&s.apertado]}><View style={[s.turquesa,{width:toque(86,40),height:toque(80,38),borderRadius:d(22)}]}>{src?<Icone src={src} n={50}/>:<View style={{width:d(50),height:d(50),minWidth:20,minHeight:20}}><View style={[s.fadeA,{borderRadius:d(8)}]}/><View style={[s.fadeB,{borderRadius:d(8)}]}/></View>}</View><Text style={[s.rotulo,{fontSize:fs(20,10)}]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.75}>{rot}</Text></Pressable>;
 const nomeProp=({x:'Posição X',y:'Posição Y',scale:'Escala',rotation:'Rotação',opacity:'Opacidade'} as const)[prop];
 const altPrevia=Math.max(d(365),150);
 const H=40;const pontos=Array.from({length:H+1},(_,i)=>valorCurva(i/H));

 return <Escala.Provider value={u}><View style={s.raiz}><Image source={P.fundo} resizeMode="cover" style={StyleSheet.absoluteFill}/><SafeAreaView style={{flex:1}}>
 <ScrollView ref={rolagem} scrollEnabled={!arrasto} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[s.corpo,{width:largura,alignSelf:'center',padding:d(22),gap:d(22),paddingBottom:d(60)}]}>
  {/* Topo: voltar, marca, sino */}
  <View style={[s.linha,{justifyContent:'space-between'}]}><Redondo src={P.voltar} rot="Voltar" fn={onBack} testID="animar-voltar"/><Image source={P.logo} accessibilityLabel="PDF Animado" resizeMode="contain" style={{width:d(420),height:d(112),flexShrink:1}}/><Redondo src={P.sino} rot={pendentes?'Notificações, '+pendentes+' novas':'Notificações'} fn={abrirAvisos} testID="animar-sino">{pendentes>0&&<View style={[s.ponto,{width:toque(22,11),height:toque(22,11),borderRadius:toque(11,6)}]}/>}</Redondo></View>
  {/* Cabeçalho */}
  <View style={[s.linha,{gap:d(14)}]}><Image source={P.claquete} resizeMode="contain" accessibilityIgnoresInvertColors style={{width:d(170),height:d(170)}}/><View style={{flex:1}}><Text accessibilityRole="header" style={[s.titulo,{fontSize:fs(64,26),fontWeight:'900'}]}>Animar</Text><Text style={[s.sub,{fontSize:fs(28,13)}]}>Dê movimento e vida às suas criações.</Text></View>
   <View style={{alignItems:'flex-end',gap:d(10)}}><Pressable testID="animar-novo-projeto" accessibilityRole="button" accessibilityLabel="Novo projeto" disabled={!loaded} onPress={newProject} style={({pressed})=>[s.turquesa,s.pilula,{paddingHorizontal:d(34),minHeight:toque(80,40),borderRadius:toque(40,20),gap:d(14)},pressed&&s.apertado,!loaded&&{opacity:.5}]}><Text style={[s.branco,{fontSize:fs(40,18),fontWeight:'400'}]}>+</Text><Text style={[s.branco,{fontSize:fs(28,13)}]}>Novo projeto</Text></Pressable>
    <Pressable testID="animar-arquivados" accessibilityRole="button" disabled={!loaded} onPress={toggleArchives} hitSlop={6}><Text style={[s.link,{fontSize:fs(20,11)}]}>{showArchives?'Fechar arquivos':'Projetos arquivados'}</Text></Pressable></View></View>
  {showArchives&&<Vidro estilo={{gap:d(10)}}>{savedProjects.length===0?<Text style={[s.sub,{fontSize:fs(22,12)}]}>Nenhum projeto arquivado.</Text>:savedProjects.map((pid,i)=><Botao key={pid} rot={'Abrir projeto '+(i+1)+' · '+pid.slice(0,8)} fn={()=>restoreProject(pid)}/>)}</Vidro>}

  {/* Camadas + prévia */}
  <View style={[s.linha,{alignItems:'flex-start',gap:d(16)}]}>
   <Vidro estilo={{flex:.355,minWidth:128,padding:d(14),gap:d(10)}}>
    <View style={[s.linha,{gap:d(10),paddingHorizontal:d(6)}]}><Image source={P.camadas} resizeMode="contain" style={{width:d(42),height:d(42),minWidth:12,minHeight:12}}/><Text style={[s.titulo,{fontSize:fs(27,13),flex:1}]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8}>Camadas</Text><Pressable testID="animar-camadas-mais" accessibilityRole="button" accessibilityLabel="Adicionar camada" onPress={()=>setMenuAdd(true)} hitSlop={12} style={({pressed})=>[s.redondo,{width:toque(52,28),height:toque(52,28),borderRadius:toque(26,14)},pressed&&s.apertado]}><Icone src={P.mais} n={30}/></Pressable></View>
    {lista.map(linhaCamada)}
    {(t.media??[]).map(linhaMidia)}
    {lista.length===0&&!t.media?.length&&<Text style={[s.sub,{fontSize:fs(20,11),padding:d(8)}]}>Toque no + para criar a primeira camada: texto, imagem, efeitos ou Livro 3D.</Text>}
    {lista.length>1&&<Text style={[s.sub,{fontSize:fs(17,10),paddingHorizontal:d(6)}]}>Topo da lista = na frente. Segure ⋮⋮ e arraste para mudar a ordem.</Text>}
   </Vidro>
   <Vidro estilo={{flex:.655,padding:d(10),gap:d(12)}}>
    <View style={{borderRadius:d(26),overflow:'hidden',backgroundColor:'#0d2a3f'}}>
     {!fullscreen&&(hasContent?<AnimationStage timeline={previewTimeline} time={time} playing={playing} height={altPrevia}/>:<Pressable accessibilityRole="button" accessibilityLabel="Reproduzir exemplo" onPress={togglePlay}><Image source={P.previa} resizeMode="cover" style={{width:'100%',height:altPrevia}}/></Pressable>)}
     <Pressable accessibilityRole="button" accessibilityLabel="Tela cheia da prévia" onPress={()=>setFullscreen(true)} hitSlop={8} style={[s.telaCheia,{top:d(14),right:d(14),width:toque(56,32),height:toque(56,32),borderRadius:d(14)}]}><Image source={P.telaCheia} resizeMode="contain" style={{width:'62%',height:'62%',tintColor:'#ffffff'}}/></Pressable>
    </View>
    <View style={[s.linha,{justifyContent:'space-between',flexWrap:'wrap',columnGap:d(8),rowGap:6,paddingHorizontal:d(6)}]}>
     <Text style={[s.tempo,{fontSize:fs(19,11)}]} accessibilityLabel={'Tempo '+(time/1000).toFixed(2)+' de '+t.duration/1000+' segundos'}>{relogioCurto(time)} / {relogioCurto(t.duration)}</Text>
     <View style={[s.linha,{gap:Math.max(d(14),4)}]}>
      <Pressable testID="animar-quadro-anterior" accessibilityRole="button" accessibilityLabel="Quadro anterior" disabled={time<=0} onPress={()=>frame(-1)} hitSlop={6} style={[s.redondo,{width:toque(52,28),height:toque(52,28),borderRadius:toque(26,14)},time<=0&&{opacity:.45}]}><Icone src={P.anterior} n={26}/></Pressable>
      <Pressable testID="animar-play" accessibilityRole="button" accessibilityLabel={playLabel} disabled={!loaded} onPress={togglePlay} hitSlop={6} style={({pressed})=>[s.turquesa,{width:toque(64,36),height:toque(64,36),borderRadius:toque(32,18)},pressed&&s.apertado]}>{playing?<View style={[s.linha,{gap:d(8)}]}><View style={[s.pausa,{width:d(8),height:d(26),minWidth:4,minHeight:13}]}/><View style={[s.pausa,{width:d(8),height:d(26),minWidth:4,minHeight:13}]}/></View>:<Image source={P.play} resizeMode="contain" style={{width:'48%',height:'48%',marginLeft:'8%'}}/>}</Pressable>
      <Pressable testID="animar-proximo-quadro" accessibilityRole="button" accessibilityLabel="Próximo quadro" disabled={time>=t.duration} onPress={()=>frame(1)} hitSlop={6} style={[s.redondo,{width:toque(52,28),height:toque(52,28),borderRadius:toque(26,14)},time>=t.duration&&{opacity:.45}]}><Icone src={P.proximo} n={26}/></Pressable>
     </View>
     <View style={[s.linha,s.duplo,{borderRadius:toque(30,18),padding:d(4),gap:d(4)}]}>
      <Pressable testID="animar-volume" accessibilityRole="button" accessibilityLabel="Volume da prévia" accessibilityState={{expanded:volumeAberto}} onPress={()=>setVolumeAberto(v=>!v)} hitSlop={6} style={{width:toque(52,28),height:toque(52,28),alignItems:'center',justifyContent:'center'}}><Icone src={P.volume} n={36} cor={previewMuted?'#9aa9b3':undefined}/></Pressable>
      <Pressable testID="animar-tela-cheia" accessibilityRole="button" accessibilityLabel="Tela cheia" onPress={()=>setFullscreen(true)} hitSlop={6} style={{width:toque(52,28),height:toque(52,28),alignItems:'center',justifyContent:'center'}}><Icone src={P.telaCheia2} n={34}/></Pressable>
     </View>
    </View>
    {volumeAberto&&<View style={[s.linha,{gap:d(10),paddingHorizontal:d(6)}]}>
     <Text style={[s.tempo,{fontSize:fs(19,11)}]}>{previewMuted?'Mudo':Math.round(previewVol*100)+'%'}</Text>
     <Slider testID="animar-volume-slider" style={{flex:1}} accessibilityLabel="Volume da prévia em porcentagem" minimumValue={0} maximumValue={1} step={.05} value={previewVol} disabled={!t.media?.length} minimumTrackTintColor="#14a9a8" onValueChange={n=>{setPreviewVol(n);if(previewMuted&&n>0)setPreviewMuted(false)}}/>
     <Pressable accessibilityRole="button" disabled={!t.media?.length} onPress={()=>setPreviewMuted(v=>!v)} style={[s.miniBotao,!t.media?.length&&{opacity:.4}]}><Text style={[s.chipTexto,{fontSize:fs(19,11)}]}>{previewMuted?'Ativar som':'Silenciar'}</Text></Pressable>
    </View>}
    {volumeAberto&&!t.media?.length&&<Text style={[s.sub,{fontSize:fs(18,11),paddingHorizontal:d(6)}]}>Sem áudio no projeto. Adicione em Mais Ferramentas › Adicionar Mídia ou Narração.</Text>}
   </Vidro>
  </View>

  {/* Camada selecionada: nome, texto e ajustes próprios do tipo */}
  {layer&&v&&<Vidro estilo={{gap:d(12)}}>
   <Text style={[s.titulo,{fontSize:fs(24,14)}]}>Camada selecionada</Text>
   <TextInput style={[s.campo,{fontSize:fs(22,14)}]} value={layer.name} onChangeText={name=>update(l=>({...l,name}))} accessibilityLabel="Nome da camada" placeholder="Nome da camada"/>
   {(!layer.image||layerKind(layer)==='book3d')&&layerKind(layer)!=='effect'&&<TextInput style={[s.campo,{fontSize:fs(22,14)}]} value={layer.text} onChangeText={text=>update(l=>({...l,text}))} accessibilityLabel="Texto da camada" placeholder="Texto da camada" multiline/>}
   {layerKind(layer)==='effect'&&layer.effect&&<><Text style={[s.sub,{fontSize:fs(20,12)}]}>Efeito</Text><View style={[s.linha,{flexWrap:'wrap',gap:d(8)}]}>{effectTypes.map(e=><Botao key={e} rot={effectNames[e]} ativo={layer.effect!.type===e} fn={()=>update(l=>({...l,name:'Efeito '+effectNames[e],effect:{...l.effect!,type:e}}))}/>)}</View><Text style={[s.sub,{fontSize:fs(20,12)}]}>Intensidade {Math.round(layer.effect.amount*100)}% (a opacidade anima a intensidade)</Text><Slider accessibilityLabel="Intensidade do efeito" minimumValue={0} maximumValue={1} step={.05} value={layer.effect.amount} minimumTrackTintColor="#14a9a8" onSlidingComplete={n=>update(l=>({...l,effect:{...l.effect!,amount:Math.round(n*100)/100}}))}/></>}
   {layerKind(layer)==='book3d'&&layer.book&&<><Text style={[s.sub,{fontSize:fs(20,12)}]}>Livro 3D · voltas durante a camada: {layer.book.turns}</Text><Slider accessibilityLabel="Voltas do livro" minimumValue={.5} maximumValue={6} step={.5} value={layer.book.turns} minimumTrackTintColor="#14a9a8" onSlidingComplete={n=>update(l=>({...l,book:{turns:Math.round(n*2)/2}}))}/><Botao rot="Trocar capa" fn={()=>void changeCover()}/></>}
   {layerKind(layer)==='image'&&layer.image&&<Botao rot="3D a olho nu (profundidade no aparelho)" fn={()=>void olhoNu()} testID="animar-olho-nu"/>}
   {layerKind(layer)==='depth3d'&&layer.depth3d&&<><Text style={[s.sub,{fontSize:fs(20,12)}]}>3D a olho nu</Text><View style={[s.linha,{flexWrap:'wrap',gap:d(8)}]}>{depthMotions.map(m=><Botao key={m} rot={nomeMovimento[m]} ativo={layer.depth3d!.motion===m} fn={()=>update(l=>({...l,depth3d:{...l.depth3d!,motion:m}}))}/>)}</View><Text style={[s.sub,{fontSize:fs(20,12)}]}>Intensidade: {layer.depth3d.amount.toFixed(1)}</Text><Slider accessibilityLabel="Intensidade do 3D a olho nu" minimumValue={.2} maximumValue={1.5} step={.1} value={layer.depth3d.amount} minimumTrackTintColor="#14a9a8" onSlidingComplete={n=>update(l=>({...l,depth3d:{...l.depth3d!,amount:Math.round(n*10)/10}}))}/><Botao rot="Voltar a imagem plana" fn={()=>update(l=>{const {depth3d:_d,kind:_k,...plana}=l;return plana})}/></>}
   <Text style={[s.sub,{fontSize:fs(20,12)}]}>Início {(layer.start/1000).toFixed(2)} s · fim {(layer.end/1000).toFixed(2)} s</Text>
   <Slider accessibilityLabel="Início" minimumValue={0} maximumValue={Math.max(1,layer.end-1)} value={layer.start} minimumTrackTintColor="#14a9a8" onSlidingComplete={n=>update(l=>({...l,start:Math.min(l.end-1,Math.round(n))}))}/>
   <Slider accessibilityLabel="Fim" minimumValue={layer.start+1} maximumValue={t.duration} value={layer.end} minimumTrackTintColor="#14a9a8" onSlidingComplete={n=>update(l=>({...l,end:Math.max(l.start+1,Math.round(n))}))}/>
  </Vidro>}

  {/* Linha do tempo */}
  <Vidro estilo={{gap:d(12)}}>
   <View style={[s.linha,{gap:d(14)}]}><Icone src={P.linhaTempo} n={44}/><Text style={[s.titulo,{fontSize:fs(28,15),flex:1}]} numberOfLines={1}>Linha do tempo</Text>
    <View style={[s.linha,{gap:d(18)}]}>
     <Pressable testID="animar-desfazer" accessibilityRole="button" accessibilityLabel="Desfazer" disabled={!past.current.length} onPress={undo} hitSlop={8} style={!past.current.length&&{opacity:.35}}><Icone src={P.desfazer} n={40}/></Pressable>
     <Pressable testID="animar-refazer" accessibilityRole="button" accessibilityLabel="Refazer" disabled={!future.current.length} onPress={redo} hitSlop={8} style={!future.current.length&&{opacity:.35}}><Icone src={P.refazer} n={40}/></Pressable>
     <View style={{width:1,height:d(40),minHeight:18,backgroundColor:'#c9d7df'}}/>
     <Pressable testID="animar-cortar" accessibilityRole="button" accessibilityLabel="Cortar no cursor" disabled={!selected} onPress={cut} hitSlop={8} style={!selected&&{opacity:.35}}><Icone src={P.cortar} n={42}/></Pressable>
     <Pressable testID="animar-duplicar" accessibilityRole="button" accessibilityLabel="Duplicar" disabled={!layer} onPress={duplicar} hitSlop={8} style={!layer&&{opacity:.35}}><Icone src={P.duplicar} n={42}/></Pressable>
     <Pressable testID="animar-excluir" accessibilityRole="button" accessibilityLabel="Excluir" disabled={!selected} onPress={excluir} hitSlop={8} style={!selected&&{opacity:.35}}><Icone src={P.lixeira} n={42}/></Pressable>
    </View></View>
   <TimelineStrip escala={Math.min(1.6,u/.414)} timeline={t} time={time} selected={selected} onSelect={setSelected} onSeek={n=>{setPlaying(false);seek(n)}} onMoveKey={(lid,de,para)=>{setPlaying(false);change(()=>moverChave(t,lid,de,para));seek(para)}} onMoveLayer={(lid,dd)=>{setPlaying(false);change(()=>moverCamada(t,lid,dd))}} onEdge={(lid,b,n)=>{setPlaying(false);change(()=>moverBorda(t,lid,b,n))}}/>
   <Slider accessibilityLabel="Cursor temporal" minimumValue={0} maximumValue={t.duration} value={time} minimumTrackTintColor="#14a9a8" onValueChange={n=>{setPlaying(false);seek(n)}}/>
   <View style={[s.linha,{flexWrap:'wrap',gap:d(10)}]}>
    <Text style={[s.tempo,{fontSize:fs(19,11)}]}>{tc.label} · quadro {tc.frame}</Text>
    <Botao rot="Reiniciar" fn={()=>{setPlaying(false);seek(0)}}/>
    <Botao rot="Duração −1 s" fn={()=>change(()=>resize(t,t.duration-1000))} desligado={t.duration<=1000}/>
    <Botao rot="Duração +1 s" fn={()=>change(()=>resize(t,t.duration+1000))}/>
   </View>
  </Vidro>

  {/* Predefinições + Transformação */}
  <View style={[s.linha,{alignItems:'stretch',gap:d(16)}]}>
   <Vidro estilo={{flex:1}}>
    <Cabecalho src={P.predefinicoes} titulo="Predefinições de Movimento" mais={()=>setTodasPredef(x=>!x)} aberto={todasPredef}/>
    <View style={[s.linha,{gap:d(8)}]}>{preset('Entrada','Entrar pela esquerda',P.entrada)}{preset('Fade','Aparecer',null)}{preset('Girar','Girar 360°',P.girar)}{preset('Zoom','Zoom de entrada',P.zoom)}</View>
    {todasPredef&&<><Text style={[s.sub,{fontSize:fs(18,11),marginTop:d(12)}]}>Começam no cursor.</Text><View style={[s.linha,{flexWrap:'wrap',gap:d(8),marginTop:d(8)}]}>{nomesPredefinicoes.map(p=><Botao key={p} rot={p} fn={()=>predef(p)}/>)}</View></>}
   </Vidro>
   <Vidro estilo={{flex:1}}>
    <Cabecalho src={P.transformacao} titulo="Controles de Transformação" mais={()=>setDetalheTransf(x=>!x)} aberto={detalheTransf}/>
    <View style={[s.linha,{gap:d(6)}]}>{transf('Posição',P.posicao,'x',prop==='x'||prop==='y')}{transf('Escala',P.escala,'scale',prop==='scale')}{transf('Rotação',P.rotacao,'rotation',prop==='rotation')}{transf('Opacidade',P.opacidade,'opacity',prop==='opacity')}</View>
    {layer&&v?<View style={{gap:d(8),marginTop:d(12)}}>
     <Text style={[s.sub,{fontSize:fs(19,11)}]}>{nomeProp}: {v[prop].toFixed(2)} · mexer grava a chave no cursor</Text>
     <Slider accessibilityLabel="Valor da propriedade" minimumValue={range[0]} maximumValue={range[1]} step={range[2]} value={Math.max(range[0],Math.min(range[1],v[prop]))} minimumTrackTintColor="#14a9a8" onSlidingComplete={n=>key(n)}/>
     <View style={[s.linha,{flexWrap:'wrap',gap:d(8)}]}><Botao rot="Inserir chave" fn={()=>key(v[prop])}/><Botao rot="Excluir chave" fn={()=>{if(livre())change(()=>removeKey(t,selected,prop,time))}} desligado={!(layer.tracks[prop]??[]).some(k=>k.time===time)}/></View>
     {detalheTransf&&<>
      <View style={[s.linha,{flexWrap:'wrap',gap:d(8)}]}>{properties.map((p,i)=><Botao key={p} rot={['Posição X','Posição Y','Escala','Rotação','Opacidade'][i]} ativo={prop===p} fn={()=>setProp(p)}/>)}</View>
      <Text style={[s.sub,{fontSize:fs(18,11)}]}>No cursor: posição {v.x.toFixed(2)} / {v.y.toFixed(2)} · escala {v.scale.toFixed(2)} · rotação {v.rotation.toFixed(0)}° · opacidade {Math.round(v.opacity*100)}%</Text>
      <View style={[s.linha,{flexWrap:'wrap',gap:d(8)}]}>{(layer.tracks[prop]??[]).map(k=><Botao key={k.time} rot={'◆ '+(k.time/1000).toFixed(2)+' s'} ativo={k.time===time} fn={()=>{setPlaying(false);seek(k.time)}}/>)}</View>
     </>}
    </View>:<Text style={[s.sub,{fontSize:fs(18,11),marginTop:d(12)}]}>Selecione uma camada para gravar quadros-chave.</Text>}
   </Vidro>
  </View>

  {/* Easing + Mais ferramentas */}
  <View style={[s.linha,{alignItems:'stretch',gap:d(16)}]}>
   <Vidro estilo={{flex:1}}>
    <Cabecalho src={P.easing} titulo="Curva de Easing" extra="(Suavização)" mais={()=>setBezierAberto(x=>!x)} aberto={bezierAberto}/>
    <View style={[s.linha,{gap:d(14),alignItems:'flex-start'}]}>
     <View accessible accessibilityLabel={'Gráfico da curva '+(bezierAberto?'personalizada':curvaAtual.nome)} style={[s.grafico,{height:d(112),minHeight:56,borderRadius:d(10)}]}>
      {pontos.map((p,i)=><View key={i} style={{position:'absolute',left:(100*i/H)+'%',width:(100/H)+'%',bottom:0,height:(100*Math.max(0,Math.min(1,p)))+'%',backgroundColor:'rgba(25,179,176,0.16)'}}/>)}
      {pontos.map((p,i)=><View key={'p'+i} style={{position:'absolute',left:(100*i/H)+'%',bottom:(100*Math.max(0,Math.min(1,p)))+'%',width:3,height:3,marginLeft:-1.5,marginBottom:-1.5,borderRadius:1.5,backgroundColor:'#14a9a8'}}/>)}
      <View style={[s.bolinha,{left:-5,bottom:-5}]}/><View style={[s.bolinha,{right:-5,top:-5}]}/>
     </View>
     <View style={{flex:1,gap:d(8)}}>
      <Pressable testID="animar-curva-lista" accessibilityRole="button" accessibilityLabel={'Escolher curva: '+curvaAtual.nome} onPress={()=>setListaCurvas(x=>!x)} style={[s.chip,{borderRadius:d(22),paddingHorizontal:d(14),minHeight:toque(52,32),justifyContent:'space-between'}]}><Text numberOfLines={1} style={[s.chipTexto,{fontSize:fs(21,11),flexShrink:1}]}>{curvaCurta[curvaAtual.nome]??curvaAtual.nome}</Text><Text style={[s.chipTexto,{fontSize:fs(21,11)}]}>{listaCurvas?'▴':'▾'}</Text></Pressable>
      {listaCurvas&&curvasProntas.map(c=><Botao key={c.nome} rot={c.nome} ativo={c.nome===curvaNome} fn={()=>{setCurvaNome(c.nome);setEasing(c.ease);if(c.curve)setCustom(c.curve);setListaCurvas(false)}}/>)}
     </View>
    </View>
    <View style={[s.linha,{flexWrap:'wrap',gap:Math.max(d(8),4),marginTop:d(14)}]}>{curvasProntas.slice(0,4).map(c=><Pressable key={c.nome} accessibilityRole="button" accessibilityLabel={c.nome} accessibilityState={{selected:c.nome===curvaNome}} onPress={()=>{setCurvaNome(c.nome);setEasing(c.ease);if(c.curve)setCustom(c.curve)}} style={({pressed})=>[s.chip,{borderRadius:toque(24,16),paddingHorizontal:Math.max(d(16),6),minHeight:toque(46,30)},c.nome===curvaNome&&s.chipAtivo,pressed&&s.apertado]}><Text style={[s.chipTexto,{fontSize:fs(19,10)},c.nome===curvaNome&&{color:'#fff'}]} numberOfLines={1}>{curvaCurta[c.nome]}</Text></Pressable>)}</View>
    <View style={[s.linha,{flexWrap:'wrap',gap:d(8),marginTop:d(10)}]}><Botao rot="Aplicar na chave do cursor" fn={()=>{if(!livre())return;const c=curvasProntas.find(x=>x.nome===curvaNome);change(()=>mudarCurva(t,selected,todasProps?'todas':prop,Math.round(time),c?.ease??easing,c?.curve))}}/><Botao rot="Todas as propriedades" ativo={todasProps} fn={()=>setTodasProps(x=>!x)}/></View>
    {bezierAberto&&<View style={{gap:d(6),marginTop:d(10)}}><Text style={[s.titulo,{fontSize:fs(21,13)}]}>Curva Bézier personalizada</Text>{custom.map((n,i)=><View key={i}><Text style={[s.sub,{fontSize:fs(18,11)}]}>{['X1','Y1','X2','Y2'][i]} {n.toFixed(2)}</Text><Slider accessibilityLabel={'Curva Bézier '+['X1','Y1','X2','Y2'][i]} minimumValue={0} maximumValue={1} value={n} minimumTrackTintColor="#14a9a8" onValueChange={x=>setCustom(c=>c.map((w,j)=>j===i?x:w) as Curve)}/></View>)}<Botao rot="Aplicar curva na chave atual" fn={()=>{if(layer&&v)key(v[prop],custom);else semCamada()}}/></View>}
   </Vidro>
   <Vidro estilo={{flex:1}}>
    <Cabecalho src={P.maisFerramentas} titulo="Mais Ferramentas" mais={()=>abrirPainel(painel)}/>
    <View style={[s.linha,{gap:d(6),alignItems:'flex-start'}]}>{ferramenta('Adicionar\nMídia',P.midia,'midia','animar-midia')}{ferramenta('Narração',P.microfone,'narracao','animar-narracao')}{ferramenta('Ajustes',P.ajustes,'ajustes','animar-ajustes')}{ferramenta('IA Motion\n(IA)',P.ia,'ia','animar-ia-motion')}</View>
   </Vidro>
  </View>

  {/* Painel da ferramenta escolhida */}
  <View onLayout={e=>{yPainel.current=e.nativeEvent.layout.y}}><Vidro estilo={{gap:d(12)}}>
   {painel==='ia'&&<>
    <View style={[s.linha,{gap:d(12)}]}><Icone src={P.ia} n={40}/><Text style={[s.titulo,{fontSize:fs(26,15)}]}>IA Motion</Text></View>
    <Text style={[s.sub,{fontSize:fs(20,12)}]}>Descreva o movimento em português. O aparelho cria os quadros-chave a partir do cursor, sem internet{layer?', na camada "'+layer.name+'"':''}.</Text>
    <TextInput style={[s.campo,{fontSize:fs(22,14),minHeight:toque(96,60)}]} multiline value={pedidoIA} onChangeText={setPedidoIA} placeholder={'Ex.: '+exemplosIAMotion[0]} accessibilityLabel="Pedido de movimento para a IA Motion" testID="ia-motion-pedido"/>
    <View style={[s.linha,{flexWrap:'wrap',gap:d(10)}]}><Pressable testID="ia-motion-criar" accessibilityRole="button" accessibilityLabel="Criar movimento" disabled={!loaded||!!layer?.locked} onPress={criarComIA} style={({pressed})=>[s.turquesa,s.pilula,{paddingHorizontal:d(30),minHeight:toque(64,40),borderRadius:toque(32,20),gap:d(10)},pressed&&s.apertado,(!loaded||!!layer?.locked)&&{opacity:.45}]}><Image source={P.ia} resizeMode="contain" style={{width:toque(30,16),height:toque(30,16),tintColor:'#fff'}}/><Text style={[s.branco,{fontSize:fs(24,14)}]}>Criar movimento</Text></Pressable><Botao rot="Limpar" fn={()=>{setPedidoIA('');setResumoIA([])}} desligado={!pedidoIA}/></View>
    <View style={[s.linha,{flexWrap:'wrap',gap:d(8)}]}>{exemplosIAMotion.map(x=><Botao key={x} rot={x} fn={()=>setPedidoIA(x)}/>)}</View>
    {resumoIA.map((x,i)=><Text key={i} style={[s.sub,{fontSize:fs(20,12)}]}>• {x}</Text>)}
   </>}
   {painel==='midia'&&<>
    <View style={[s.linha,{gap:d(12)}]}><Icone src={P.midia} n={40}/><Text style={[s.titulo,{fontSize:fs(26,15)}]}>Adicionar Mídia</Text></View>
    <View style={[s.linha,{flexWrap:'wrap',gap:d(8)}]}><Botao rot="Importar imagem" src={P.imagemIc} n={30} fn={()=>void pick()}/><Botao rot="Importar vídeo MP4 local" src={P.midia} n={30} fn={()=>void addTrack(true)} desligado={!loaded||(t.media?.length??0)>=12}/><Botao rot="Importar áudio (WAV, MP3, AAC, M4A)" src={P.trilha} n={30} fn={()=>void addTrack()} desligado={!loaded||(t.media?.length??0)>=12}/></View>
    {(t.media??[]).length===0&&<Text style={[s.sub,{fontSize:fs(20,12)}]}>Nenhuma faixa ainda. Vídeo e áudio entram no cursor da linha do tempo.</Text>}
    {(t.media??[]).map(c=><View key={c.id} style={[s.faixa,{borderRadius:d(20),padding:d(14),gap:d(8)},selected===c.id&&s.camadaSel]}>
     <Pressable accessibilityRole="button" onPress={()=>setSelected(c.id)}><Text style={[s.titulo,{fontSize:fs(21,13)}]}>{c.title} · {c.kind} · {(c.startMs/1000).toFixed(2)} s</Text></Pressable>
     {c.kind!=='VIDEO'&&<View style={[s.linha,{flexWrap:'wrap',gap:d(8)}]}>{(['SOUNDTRACK','EFFECT','NARRATION'] as const).map((kind,i)=><Botao key={kind} rot={['Trilha','Efeito','Narração'][i]} ativo={c.kind===kind} fn={()=>editTrack(c.id,w=>({...w,kind}))}/>)}</View>}
     <Text style={[s.sub,{fontSize:fs(19,11)}]}>Início na timeline</Text><Slider accessibilityLabel={'Início '+c.title} minimumValue={0} maximumValue={Math.max(1,t.duration-(c.sourceOutMs-c.sourceInMs))} value={c.startMs} minimumTrackTintColor="#14a9a8" onSlidingComplete={n=>editTrack(c.id,w=>({...w,startMs:Math.min(t.duration-(w.sourceOutMs-w.sourceInMs),Math.round(n))}))}/>
     <Text style={[s.sub,{fontSize:fs(19,11)}]}>Recorte inicial e final da fonte</Text><Slider accessibilityLabel={'Recorte inicial '+c.title} minimumValue={0} maximumValue={Math.max(1,c.sourceOutMs-1)} value={c.sourceInMs} minimumTrackTintColor="#14a9a8" onSlidingComplete={n=>editTrack(c.id,w=>({...w,sourceInMs:Math.min(w.sourceOutMs-1,Math.round(n))}))}/><Slider accessibilityLabel={'Recorte final '+c.title} minimumValue={c.sourceInMs+1} maximumValue={Math.min(c.sourceDurationMs,c.sourceInMs+t.duration-c.startMs)} value={c.sourceOutMs} minimumTrackTintColor="#14a9a8" onSlidingComplete={n=>editTrack(c.id,w=>({...w,sourceOutMs:Math.round(n)}))}/>
     <Text style={[s.sub,{fontSize:fs(19,11)}]}>Volume {Math.round(c.volume*100)}%</Text><Slider accessibilityLabel={'Volume '+c.title} minimumValue={0} maximumValue={1} value={c.volume} minimumTrackTintColor="#14a9a8" onSlidingComplete={n=>editTrack(c.id,w=>({...w,volume:n}))}/>
     <View style={[s.linha,{flexWrap:'wrap',gap:d(8)}]}><Botao rot={c.muted?'Ativar áudio':'Silenciar'} fn={()=>editTrack(c.id,w=>({...w,muted:!w.muted}))}/><Botao rot="Remover faixa" fn={()=>{setPlaying(false);change(()=>({...t,media:(t.media??[]).filter(w=>w.id!==c.id)}))}}/></View>
    </View>)}
   </>}
   {painel==='narracao'&&<>
    <View style={[s.linha,{gap:d(12)}]}><Icone src={P.microfone} n={40}/><Text style={[s.titulo,{fontSize:fs(26,15)}]}>Narração</Text></View>
    <Text style={[s.sub,{fontSize:fs(20,12)}]}>Grave a sua voz ou um vídeo seu falando (por exemplo, explicando um curso). A gravação entra na linha do tempo a partir do cursor ({tc.label}).</Text>
    <GravarNarracaoAnimar tempoMs={time} desligado={!loaded||(t.media?.length??0)>=12} aoCriar={clip=>{setPlaying(false);change(()=>({...t,duration:Math.max(t.duration,clip.startMs+clip.sourceDurationMs),media:[...(t.media??[]),clip]}))}}/>
   </>}
   {painel==='ajustes'&&<>
    <View style={[s.linha,{gap:d(12)}]}><Icone src={P.ajustes} n={40}/><Text style={[s.titulo,{fontSize:fs(26,15)}]}>Ajustes</Text></View>
    <Text style={[s.sub,{fontSize:fs(20,12)}]}>Duração do projeto: {(t.duration/1000).toFixed(2)} s</Text>
    <View style={[s.linha,{flexWrap:'wrap',gap:d(8)}]}><TextInput style={[s.campo,{fontSize:fs(22,14),minWidth:90}]} keyboardType="decimal-pad" placeholder="segundos" value={durationText} onChangeText={setDurationText} accessibilityLabel="Duração do projeto em segundos"/><Botao rot="Aplicar duração" fn={()=>{const n=Number(durationText.replace(',','.'));if(!Number.isFinite(n)){setStatus('Digite a duração em segundos.');return}change(()=>setDuration(t,n*1000));setDurationText('')}}/></View>
    <Text style={[s.sub,{fontSize:fs(20,12)}]}>Quadros por segundo</Text><View style={[s.linha,{flexWrap:'wrap',gap:d(8)}]}>{fpsOptions.map(n=><Botao key={n} rot={n+' qps'} ativo={fps===n} fn={()=>adjust(c=>({...c,fps:n}))}/>)}</View>
    <Text style={[s.sub,{fontSize:fs(20,12)}]}>Proporção</Text><View style={[s.linha,{flexWrap:'wrap',gap:d(8)}]}>{aspects.map(a=><Botao key={a} rot={a} ativo={t.settings?.aspect===a} fn={()=>adjust(c=>({...c,aspect:a}))}/>)}</View>
    <Text style={[s.sub,{fontSize:fs(20,12)}]}>Cor de fundo</Text><View style={[s.linha,{flexWrap:'wrap',gap:d(8)}]}>{['#12334b','#000000','#ffffff','#0f766e','#7c2d12','#312e81'].map(c=><Pressable key={c} accessibilityRole="button" accessibilityLabel={'Fundo '+c} onPress={()=>adjust(x=>({...x,background:c}))} style={{width:toque(48,32),height:toque(48,32),borderRadius:toque(24,16),backgroundColor:c,borderWidth:settingsOf(t).background===c?3:1,borderColor:settingsOf(t).background===c?'#008d9f':'#cfdde4'}}/>)}<TextInput style={[s.campo,{fontSize:fs(22,14),minWidth:90}]} autoCapitalize="none" placeholder="#rrggbb" value={colorText} onChangeText={setColorText} accessibilityLabel="Cor de fundo em hexadecimal"/><Botao rot="Aplicar cor" fn={()=>{if(!/^#[0-9a-fA-F]{6}$/.test(colorText.trim())){setStatus('Use a cor no formato #rrggbb.');return}adjust(x=>({...x,background:colorText.trim()}));setColorText('')}}/></View>
   </>}
  </Vidro></View>

  {/* Rodapé */}
  <View style={[s.linha,{gap:d(20)}]}>
   <Pressable testID="animar-previsualizar" accessibilityRole="button" accessibilityLabel="Pré-visualizar" onPress={()=>setFullscreen(true)} style={({pressed})=>[s.vidro,s.pilula,{flex:1,minHeight:toque(96,48),borderRadius:toque(48,24),gap:d(18)},pressed&&s.apertado]}><Icone src={P.olhoGrande} n={56}/><Text style={[s.titulo,{fontSize:fs(32,15)}]}>Pré-visualizar</Text></Pressable>
   <Pressable testID="animar-exportar" accessibilityRole="button" accessibilityLabel="Exportar" disabled={!loaded||(!t.layers.length&&!t.media?.length)} onPress={()=>{setPlaying(false);setExportar(true)}} style={({pressed})=>[s.turquesa,s.pilula,{flex:1.15,minHeight:toque(96,48),borderRadius:toque(48,24),gap:d(18)},pressed&&s.apertado,(!loaded||(!t.layers.length&&!t.media?.length))&&{opacity:.5}]}><Image source={P.exportar} resizeMode="contain" style={{width:toque(54,22),height:toque(54,22)}}/><Text style={[s.branco,{fontSize:fs(34,16)}]}>Exportar</Text></Pressable>
  </View>
  <Pressable testID="animar-usar-pdf" accessibilityRole="button" disabled={!loaded||(!t.layers.length&&!t.media?.length)} onPress={useInPDF} style={{alignSelf:'center',opacity:!loaded||(!t.layers.length&&!t.media?.length)?.4:1}} hitSlop={8}><Text style={[s.link,{fontSize:fs(22,13)}]}>Usar animação no PDF Animado</Text></Pressable>
 </ScrollView>
 {!!aviso&&<Pressable accessibilityRole="button" accessibilityLabel={aviso} accessibilityLiveRegion="polite" onPress={()=>setAviso('')} style={[s.aviso,{maxWidth:largura-24}]}><Text style={s.avisoTexto}>{aviso}</Text></Pressable>}
 </SafeAreaView>

 {/* Menu do + das camadas */}
 <Modal visible={menuAdd} transparent animationType="fade" onRequestClose={()=>setMenuAdd(false)}><Pressable accessibilityRole="button" accessibilityLabel="Fechar menu de camadas" style={s.veu} onPress={()=>setMenuAdd(false)}><View style={s.menu} accessibilityViewIsModal>
  <Text accessibilityRole="header" style={[s.titulo,{fontSize:18,marginBottom:6}]}>Nova camada</Text>
  {addItem('+ Texto',P.textoT,()=>add(),'animar-add-texto')}
  {addItem('+ Imagem',P.imagemIc,()=>void pick(),'animar-add-imagem')}
  {addItem('+ Efeitos',P.faixaEfeitos,()=>addEffect(),'animar-add-efeitos')}
  {addItem('+ Livro 3D',P.faixaLivro,()=>void addBook(),'animar-add-livro')}
  {TELAO_ATIVO&&addItem('+ Telão 3D (descrever)',P.ia,()=>{setPlaying(false);setTelaoAberto(true)},'animar-add-telao')}
  {TELAO_ATIVO&&<Text style={[s.sub,{fontSize:13,marginTop:4}]}>No Telão 3D você descreve qualquer coisa (um peixe, cachorros pulando, macarrão escorrendo da tela) e o aparelho cria a cena 3D que sai da tela.</Text>}
  <Pressable testID="animar-menu-fechar" accessibilityRole="button" accessibilityLabel="Fechar" onPress={()=>setMenuAdd(false)} style={{alignSelf:'flex-end',paddingVertical:10,paddingHorizontal:18,marginTop:6,borderRadius:16,backgroundColor:'#e8f4f6'}}><Text style={{fontSize:15,fontWeight:'700',color:'#0f7f86'}}>Fechar</Text></Pressable>
 </View></Pressable></Modal>
 <Modal visible={telaoAberto} animationType="slide" onRequestClose={()=>setTelaoAberto(false)}>{telaoAberto&&<TelaoCriar onBack={()=>setTelaoAberto(false)} onAnimar={receberTelao}/>}</Modal>
 <TimelineAudio clips={previewTimeline.media??[]} time={time} playing={playing}/>
 <NotificationsPanel visible={avisosAbertos} avisos={avisos} onClose={()=>setAvisosAbertos(false)}/>
 <Modal visible={fullscreen} onRequestClose={()=>setFullscreen(false)}><SafeAreaView style={s.cheia}><View style={[s.linha,{flexWrap:'wrap',gap:8,padding:10}]}>{button('Fechar prévia',()=>setFullscreen(false))}{button(previewMuted?'Ativar som':'Silenciar',()=>setPreviewMuted(x=>!x),!t.media?.length)}{button(playLabel,togglePlay,!loaded)}{button('Reiniciar',()=>{setPlaying(false);seek(0)})}<Text style={{color:'#fff',fontSize:14}}>{relogioCurto(time)} / {relogioCurto(t.duration)}</Text></View>{fullscreen&&<AnimationStage timeline={previewTimeline} time={time} playing={playing} height={Math.round(Math.max(300,d(1300)))}/>}</SafeAreaView></Modal>
 <ExportarVideoAnimar timeline={t} visible={exportar} onClose={()=>setExportar(false)} onEnviarPDF={useInPDF}/>
 </View></Escala.Provider>
}

const Escala=React.createContext(1);
function useEscala(){const u=React.useContext(Escala);return {u,d:(n:number)=>n*u,fs:(n:number,min=12)=>Math.max(n*u,min),toque:(n:number,min=40)=>Math.max(n*u,min)}}
function Icone({src,n,cor}:{src:ImageSourcePropType;n:number;cor?:string}){const {d}=useEscala();return <Image source={src} resizeMode="contain" style={{width:d(n),height:d(n),minWidth:14,minHeight:14,tintColor:cor}}/>}
function Vidro({children,estilo}:{children?:React.ReactNode;estilo?:object}){const {d}=useEscala();return <View style={[s.vidro,{borderRadius:d(34),padding:d(18)},estilo]}>{children}</View>}
function Redondo({src,rot,fn,tam=92,testID,children}:{src:ImageSourcePropType;rot:string;fn:()=>void;tam?:number;testID?:string;children?:React.ReactNode}){const {toque}=useEscala();const r=toque(tam,44);return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={rot} onPress={fn} hitSlop={8} style={({pressed})=>[s.redondo,{width:r,height:r,borderRadius:r/2},pressed&&s.apertado]}><Icone src={src} n={tam*.5}/>{children}</Pressable>}
function Botao({rot,fn,src,n=40,desligado=false,testID,ativo=false,a11y}:{rot?:string;fn:()=>void;src?:ImageSourcePropType;n?:number;desligado?:boolean;testID?:string;ativo?:boolean;a11y?:string}){const {d,fs,toque}=useEscala();return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={a11y??rot} accessibilityState={{disabled:desligado,selected:ativo}} disabled={desligado} onPress={fn} hitSlop={6} style={({pressed})=>[s.chip,{borderRadius:d(22),paddingHorizontal:Math.max(d(16),8),minHeight:toque(52,34)},ativo&&s.chipAtivo,pressed&&s.apertado,desligado&&{opacity:.4}]}>{src&&<Icone src={src} n={n} cor={ativo?'#ffffff':undefined}/>}{!!rot&&<Text style={[s.chipTexto,{fontSize:fs(22,12)},ativo&&{color:'#fff'}]}>{rot}</Text>}</Pressable>}
function Cabecalho({src,titulo,extra,mais,aberto}:{src:ImageSourcePropType;titulo:string;extra?:string;mais?:()=>void;aberto?:boolean}){const {d,fs,toque}=useEscala();return <View style={[s.linha,{gap:d(14),marginBottom:d(14)}]}><Icone src={src} n={42}/><Text style={[s.titulo,{fontSize:fs(26,13),flex:1}]} numberOfLines={2}>{titulo}{!!extra&&<Text style={{fontWeight:'400'}}> {extra}</Text>}</Text>{mais&&<Pressable accessibilityRole="button" accessibilityLabel={(aberto?'Fechar ':'Mais opções: ')+titulo} accessibilityState={{expanded:!!aberto}} onPress={mais} hitSlop={12}><Image source={PECAS.seta} resizeMode="contain" style={{width:toque(26,16),height:toque(26,16),transform:[{rotate:aberto?'90deg':'0deg'}]}}/></Pressable>}</View>}

/** Relógio da prévia no formato da arte aprovada (00:00 / 00:10). */
export function relogioCurto(ms:number){const s=Math.max(0,Math.floor(ms/1000));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}

/** Alça ⋮⋮: segure e arraste para mudar a ordem da camada (o gesto fica com a alça até soltar). ▲▼ continuam para acessibilidade. */
function Alca({rotulo,tam,onMover,onSoltar,onCancelar,onSubir,onDescer}:{rotulo:string;tam:number;onMover:(dy:number)=>void;onSoltar:(dy:number)=>void;onCancelar:()=>void;onSubir:()=>void;onDescer:()=>void}){
 const cb=useRef({onMover,onSoltar,onCancelar});cb.current={onMover,onSoltar,onCancelar};
 const pr=useRef(PanResponder.create({onStartShouldSetPanResponder:()=>true,onStartShouldSetPanResponderCapture:()=>true,onMoveShouldSetPanResponder:()=>true,onMoveShouldSetPanResponderCapture:()=>true,onPanResponderTerminationRequest:()=>false,
  onPanResponderMove:(_,g)=>cb.current.onMover(g.dy),onPanResponderRelease:(_,g)=>cb.current.onSoltar(g.dy),onPanResponderTerminate:()=>cb.current.onCancelar()})).current;
 const ponto={width:Math.max(3,tam*.17),height:Math.max(3,tam*.17),borderRadius:tam*.1,backgroundColor:'#33505f'};
 return <View {...pr.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel={rotulo} accessibilityHint="Segure e arraste para cima ou para baixo" accessibilityActions={[{name:'decrement',label:'Subir'},{name:'increment',label:'Descer'}]} onAccessibilityAction={e=>e.nativeEvent.actionName==='decrement'?onSubir():onDescer()} hitSlop={10} style={{width:tam*.6,height:tam,justifyContent:'space-evenly',alignItems:'center',flexDirection:'row'}}>
  <View style={{gap:tam*.12}}><View style={ponto}/><View style={ponto}/><View style={ponto}/></View><View style={{gap:tam*.12}}><View style={ponto}/><View style={ponto}/><View style={ponto}/></View>
 </View>;
}

const PECAS={
 fundo:require('./assets/approved/estudio-pecas/fundo.jpg'),logo:require('./assets/approved/ilustrar-pecas/logo.png'),voltar:require('./assets/approved/ilustrar-pecas/voltar.png'),
 sino:require('./assets/approved/animar-pecas/sino.png'),claquete:require('./assets/approved/animar-pecas/claquete.png'),camadas:require('./assets/approved/animar-pecas/camadas.png'),mais:require('./assets/approved/animar-pecas/mais.png'),
 olho:require('./assets/approved/animar-pecas/olho.png'),textoT:require('./assets/approved/animar-pecas/texto-t.png'),imagemIc:require('./assets/approved/animar-pecas/imagem-ic.png'),trilha:require('./assets/approved/animar-pecas/trilha.png'),
 miniaturaLivro:require('./assets/approved/animar-pecas/miniatura-livro.png'),miniaturaEfeitos:require('./assets/approved/animar-pecas/miniatura-efeitos.png'),previa:require('./assets/approved/animar-pecas/previa.jpg'),
 telaCheia:require('./assets/approved/animar-pecas/tela-cheia.png'),telaCheia2:require('./assets/approved/animar-pecas/tela-cheia-2.png'),anterior:require('./assets/approved/animar-pecas/anterior.png'),proximo:require('./assets/approved/animar-pecas/proximo.png'),play:require('./assets/approved/animar-pecas/play.png'),volume:require('./assets/approved/animar-pecas/volume.png'),
 linhaTempo:require('./assets/approved/animar-pecas/linha-tempo.png'),desfazer:require('./assets/approved/animar-pecas/desfazer.png'),refazer:require('./assets/approved/animar-pecas/refazer.png'),cortar:require('./assets/approved/animar-pecas/cortar.png'),duplicar:require('./assets/approved/animar-pecas/duplicar.png'),lixeira:require('./assets/approved/animar-pecas/lixeira.png'),
 faixaLivro:require('./assets/approved/animar-pecas/faixa-livro.png'),faixaEfeitos:require('./assets/approved/animar-pecas/faixa-efeitos.png'),
 predefinicoes:require('./assets/approved/animar-pecas/predefinicoes.png'),seta:require('./assets/approved/animar-pecas/seta.png'),entrada:require('./assets/approved/animar-pecas/entrada.png'),girar:require('./assets/approved/animar-pecas/girar.png'),zoom:require('./assets/approved/animar-pecas/zoom.png'),
 transformacao:require('./assets/approved/animar-pecas/transformacao.png'),posicao:require('./assets/approved/animar-pecas/posicao.png'),escala:require('./assets/approved/animar-pecas/escala.png'),rotacao:require('./assets/approved/animar-pecas/rotacao.png'),opacidade:require('./assets/approved/animar-pecas/opacidade.png'),
 easing:require('./assets/approved/animar-pecas/easing.png'),maisFerramentas:require('./assets/approved/animar-pecas/mais-ferramentas.png'),midia:require('./assets/approved/animar-pecas/midia.png'),microfone:require('./assets/approved/animar-pecas/microfone.png'),ajustes:require('./assets/approved/animar-pecas/ajustes.png'),ia:require('./assets/approved/animar-pecas/ia.png'),
 olhoGrande:require('./assets/approved/animar-pecas/olho-grande.png'),exportar:require('./assets/approved/animar-pecas/exportar.png'),
};
const sombra={shadowColor:'#2b7d8c',shadowOpacity:.16,shadowRadius:12,shadowOffset:{width:0,height:4},elevation:3};
const s=StyleSheet.create({
 raiz:{flex:1,backgroundColor:palette.background},corpo:{},linha:{flexDirection:'row',alignItems:'center'},
 vidro:{backgroundColor:'rgba(246,252,254,0.80)',borderWidth:1.5,borderColor:'#ffffff',...sombra},
 redondo:{backgroundColor:'rgba(250,253,255,0.92)',borderWidth:1.5,borderColor:'#ffffff',alignItems:'center',justifyContent:'center',...sombra},
 turquesa:{backgroundColor:'#13a3a5',borderWidth:1.5,borderColor:'#6fe0da',alignItems:'center',justifyContent:'center',shadowColor:'#0aa6a6',shadowOpacity:.4,shadowRadius:10,shadowOffset:{width:0,height:4},elevation:5},
 pilula:{flexDirection:'row',alignItems:'center',justifyContent:'center'},
 apertado:{opacity:.75,transform:[{scale:.97}]},
 titulo:{color:'#0b2233',fontWeight:'800'},sub:{color:'#26394a'},branco:{color:'#ffffff',fontWeight:'700'},link:{color:'#0b7f87',fontWeight:'700',textDecorationLine:'underline'},tempo:{color:'#0b2233',fontWeight:'600',fontVariant:['tabular-nums']},
 ponto:{position:'absolute',top:'8%',right:'8%',backgroundColor:'#19c2bd',borderWidth:1.5,borderColor:'#fff'},
 camada:{flexDirection:'row',alignItems:'center',backgroundColor:'rgba(255,255,255,0.62)',borderWidth:1,borderColor:'#ffffff'},
 camadaSel:{backgroundColor:'#7fe3dc',borderColor:'#bff3ef',shadowColor:'#13b5b0',shadowOpacity:.35,shadowRadius:8,elevation:3},camadaArrastada:{shadowColor:'#0b2233',shadowOpacity:.3,shadowRadius:12,elevation:8},
 mini:{backgroundColor:'#e3edf2',alignItems:'center',justifyContent:'center',overflow:'hidden'},nome:{color:'#0b2233'},
 miniBotao:{paddingHorizontal:10,paddingVertical:6,borderRadius:10,backgroundColor:'rgba(255,255,255,0.9)',borderWidth:1,borderColor:'#d6e6ec'},
 telaCheia:{position:'absolute',backgroundColor:'rgba(8,24,38,0.55)',alignItems:'center',justifyContent:'center'},
 duplo:{backgroundColor:'rgba(250,253,255,0.92)',borderWidth:1.5,borderColor:'#ffffff',...sombra},
 pausa:{backgroundColor:'#ffffff',borderRadius:2},
 chip:{flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'rgba(255,255,255,0.85)',borderWidth:1,borderColor:'#dbe8ee'},chipAtivo:{backgroundColor:'#13a3a5',borderColor:'#6fe0da'},chipTexto:{color:'#0b2233',fontWeight:'600'},
 quadrado:{backgroundColor:'rgba(255,255,255,0.9)',borderWidth:1.5,borderColor:'#ffffff',alignItems:'center',justifyContent:'center',...sombra},quadradoAtivo:{borderColor:'#19b3b0',backgroundColor:'#e3f7f6'},
 rotulo:{color:'#1b3142',textAlign:'center'},
 fadeA:{position:'absolute',left:0,top:0,width:'68%',height:'68%',backgroundColor:'rgba(255,255,255,0.45)',borderWidth:1.5,borderColor:'rgba(255,255,255,0.85)'},fadeB:{position:'absolute',right:0,bottom:0,width:'68%',height:'68%',backgroundColor:'rgba(255,255,255,0.75)',borderWidth:1.5,borderColor:'#ffffff'},
 grafico:{flex:1.25,backgroundColor:'rgba(255,255,255,0.85)',borderWidth:1,borderColor:'#dbe8ee'},bolinha:{position:'absolute',width:10,height:10,borderRadius:5,backgroundColor:'#14a9a8',borderWidth:2,borderColor:'#ffffff'},
 campo:{backgroundColor:'#ffffff',padding:10,borderRadius:12,color:'#0b2233',borderWidth:1,borderColor:'#dbe8ee'},
 faixa:{backgroundColor:'rgba(255,255,255,0.7)',borderWidth:1,borderColor:'#ffffff'},
 aviso:{position:'absolute',bottom:24,alignSelf:'center',backgroundColor:'rgba(11,34,51,0.92)',paddingHorizontal:16,paddingVertical:12,borderRadius:16,marginHorizontal:12},avisoTexto:{color:'#ffffff',fontSize:14},
 veu:{flex:1,backgroundColor:'rgba(8,24,38,0.35)',justifyContent:'center',padding:24},menu:{backgroundColor:'#ffffff',borderRadius:22,padding:18,gap:8,alignSelf:'center',width:'100%',maxWidth:420},
 menuItem:{flexDirection:'row',alignItems:'center',gap:12,padding:12,borderRadius:14,backgroundColor:'#f3f8fa'},menuTexto:{fontSize:16,color:'#0b2233',fontWeight:'600'},
 cheia:{flex:1,backgroundColor:'#06131d'},
 // estilos do botão simples (tela cheia)
 button:{padding:8,backgroundColor:palette.panel,borderWidth:1,borderColor:'#fff',borderRadius:12},text:{color:palette.ink,fontSize:13},
});
