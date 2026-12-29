import {t as traduzir} from './idiomaTela';
import React,{useEffect,useRef,useState,useMemo} from 'react';
import {Modal,ScrollView,View,TextInput,Pressable,Image,PanResponder,StatusBar,useWindowDimensions,type ViewStyle} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import {Directory,File,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import {archiveAnimationProject,openAnimationArchive,type ArchiveStore} from './newAnimationProject';
import AnimationStage from './AnimationStage';
import ExportarVideoAnimar from './ExportarVideoAnimar';
import {AcoesFinais,Aviso as Faixa,Botao,Cabecalho,Grade,Icone,Redondo,Secao,Seletor,T,Tela,TituloTela,Vidro,cor,fundos,por,type NomeIcone,type PropsBotao} from './pmi/kit';
import {medidasDe} from './pmi/formato';
import {Bt,CampoNumero,GraficoCurva,Linha,Nota,Regua} from './pmi/animar';
import {PERSONALIZADA,controles,mudarNumero} from './pmi/curva';
import VideoIA from './pmi/videoIA';
import TimelineStrip,{larguraRotulo} from './TimelineStrip';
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
export default function AnimationStudio({onBack,onUse,focoVideoIA=false,onFocoUsado}:{onBack:()=>void;onUse:(timeline:Timeline)=>void;focoVideoIA?:boolean;onFocoUsado?:()=>void}){
 const [exportar,setExportar]=useState(false),[fullscreen,setFullscreen]=useState(false),[previewMuted,setPreviewMuted]=useState(false);
 const [t,setT]=useState<Timeline>(blank),[selected,setSelected]=useState(''),[time,setTime]=useState(0),[playing,setPlaying]=useState(false),[prop,setProp]=useState<Property>('opacity'),[easing,setEasing]=useState<Easing>('linear'),[custom,setCustom]=useState<Curve>([.25,.1,.25,1]),[status,setStatus]=useState(''),[loaded,setLoaded]=useState(false);
 const past=useRef<Timeline[]>([]),future=useRef<Timeline[]>([]),cursor=useRef(0);
 const [savedProjects,setSavedProjects]=useState<string[]>([]),[showArchives,setShowArchives]=useState(false);
 const layer=t.layers.find(l=>l.id===selected);const v=layer?pose(layer,time):null;
 useEffect(()=>{try{const f=project();if(f.exists){const p=migrarPosicao(validate(JSON.parse(f.textSync())));setT(p);setSelected(p.layers[0]?.id??'')}}catch(e){setStatus(String(e))}finally{setLoaded(true)}},[]);
 useEffect(()=>{if(!loaded)return;const p=retirarTelao();if(!p)return;if('criado' in p){const c=p.criado,k=id();change(()=>acrescentarCriado(t,k,c,p.folha,time,p.som));setSelected(k);setStatus('Seu Telão 3D foi acrescentado com o som. Exporte em vídeo ou leve a Criar PDF Animado.')}else addTelao(p.personagem,p.som)},[loaded]);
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
 function addTelao(p:Personagem,som?:string|null){try{const k=id(),uri=som===undefined?gravarSomTelao(p):som;change(()=>acrescentarTelao(t,k,p,time,uri));setSelected(k);setStatus('Telão 3D ('+NOME_PERSONAGEM[p]+') acrescentado com o som. Exporte em vídeo ou leve a Criar PDF Animado.')}catch(e){setStatus(e instanceof Error?e.message:String(e))}}
 async function addBook(){try{let {uri,title}=ebookCover();if(!uri){setStatus('Sem capa no e-book: escolha a imagem da capa.');uri=await pickImageCopy('animation-capa-')??undefined;if(!uri)return}const k=id(),cover=uri;change(()=>({...t,layers:[...t.layers,{id:k,name:'Livro 3D',text:title,image:cover,kind:'book3d',book:{turns:1},visible:true,start:0,end:t.duration,tracks:{}}]}));setSelected(k)}catch(e){setStatus(String(e))}}
 async function olhoNu(){if(!layer?.image)return;const alvo=layer.id,foto=layer.image;try{setStatus('Preparando a profundidade no aparelho…');const r=await calcularProfundidade(foto,(_f,texto)=>setStatus(texto));change(()=>edit(t,alvo,l=>({...l,kind:'depth3d',depth3d:{amount:1,motion:'orbita',map:r.mapaPngUri}})));setStatus('Camada virou 3D a olho nu (profundidade em '+(r.ms/1000).toFixed(1)+' s).')}catch(e){setStatus(e instanceof Error?e.message:String(e))}}
 async function changeCover(){try{const uri=await pickImageCopy('animation-capa-');if(uri)update(l=>({...l,image:uri}))}catch(e){setStatus(String(e))}}
 const fps=settingsOf(t).fps,tc=timecode(time,fps);
 function frame(dir:1|-1){setPlaying(false);seek(stepFrame(time,dir,fps,t.duration))}
 function cut(){if(!selected){setStatus('Selecione uma camada ou faixa para cortar.');return}if(t.layers.find(l=>l.id===selected)?.locked){setStatus('Camada travada. Destrave para cortar.');return}setPlaying(false);const k=(t.media??[]).some(c=>c.id===selected)?Crypto.randomUUID():id();change(()=>splitAt(t,selected,time,k));setSelected(k)}
 function adjust(f:(c:Settings)=>Settings){change(()=>({...t,settings:f(settingsOf(t))}))}
 const [durationText,setDurationText]=useState(''),[colorText,setColorText]=useState('');
 function useInPDF(){setPlaying(false);try{const ok=validate(t);avisar({titulo:'Animação enviada',texto:'A animação seguiu para Criar PDF Animado'+(ok.media?.some(c=>c.kind!=='VIDEO')?' com o áudio (WAV, MP3, AAC ou M4A).':'.'),tipo:'sucesso'});onUse(ok)}catch(e){setStatus(String(e))}}
 async function pick(){try{const uri=await pickImageCopy('animation-','image/*');if(uri)add(uri)}catch(e){setStatus(String(e))}}
 async function addTrack(video=false){if(!loaded)return;setPlaying(false);try{const p=await DocumentPicker.getDocumentAsync({type:video?'video/mp4':animarAudioMimes,copyToCacheDirectory:true});if(p.canceled)return;const uri=p.assets[0].uri;if(!uri.startsWith('file:///'))throw Error('Áudio não local.');const src=new File(uri);if(!src.exists||src.size<44||src.size>ANIMAR_AUDIO_MAX)throw Error('Arquivo fora do limite (até 64 MB).');const data=await src.bytes(),info=video?{format:'mp4',ms:mp4Duration(data)}:animarAudioDuration(data),duration=info.ms,key=Crypto.randomUUID(),dest=new File(Paths.document,'animation-media-'+key+(video?'.mp4':animarAudioExt[info.format as keyof typeof animarAudioExt]));if(dest.exists)throw Error('Preserve o original.');await src.copy(dest);if(dest.size!==src.size)throw Error('Cópia de áudio incompleta.');const clip:TimedAudio={id:key,title:p.assets[0].name.slice(0,240),kind:video?'VIDEO':'SOUNDTRACK',localPath:dest.uri,startMs:Math.round(time),sourceDurationMs:duration,sourceInMs:0,sourceOutMs:duration,volume:1,muted:false};change(()=>({...t,duration:Math.max(t.duration,clip.startMs+duration),media:[...(t.media??[]),clip]}))}catch(e){setStatus(String(e))}}
 function editTrack(id:string,update:(clip:TimedAudio)=>TimedAudio){setPlaying(false);change(()=>({...t,media:(t.media??[]).map(c=>c.id===id?update(c):c)}))}
 function key(value:number,c?:Curve,p:Property=prop){if(layer&&livre())change(()=>put(t,layer.id,p,{time:Math.round(time),value,ease:easing,curve:c??curvaAtual.curve}))}
 function undo(){const p=past.current.pop();if(p){future.current.push(t);setT(p);setSelected(p.layers[0]?.id??'');seek(Math.min(time,p.duration))}}
 function redo(){const p=future.current.pop();if(p){past.current.push(t);setT(p);setSelected(p.layers[0]?.id??'');seek(Math.min(time,p.duration))}}
 const hasContent = t.layers.length > 0 || (t.media?.length ?? 0) > 0;
 const playLabel = playing ? 'Pausar' : hasContent ? 'Reproduzir' : 'Reproduzir exemplo';
 function togglePlay() {
  if (playing) { setPlaying(false); return; }
  if (!loaded) return;
  if (!hasContent) {
   const base = animationExample(), sample = {...base, layers: base.layers.map(l => ({...l, text: 'Sua animação'}))};
   change(() => sample);
   setSelected(sample.layers[0].id);
   seek(0);
   setStatus('Exemplo editável aberto. Mude o texto, os valores e a curva como quiser.');
  } else if (time >= t.duration) seek(0);
  setPlaying(true);
 }
 const [previewVol,setPreviewVol]=useState(1);
 const previewTimeline=useMemo(()=>volumePrevia(previewMix(t,previewMuted),previewVol),[t,previewMuted,previewVol]);
 const curvaAtual=curvaNome===PERSONALIZADA?{nome:PERSONALIZADA,ease:'linear' as Easing,curve:custom}:curvasProntas.find(c=>c.nome===curvaNome)??curvasProntas[0];
 const curvaCurta:Record<string,string>={'Linear':'Linear','Acelerando (ease in)':'Ease In','Freando (ease out)':'Ease Out','Suave (ease in out)':'Ease In Out'};
 const [altCheia,setAltCheia]=useState(400);
 const range=prop==='opacity'?[0,1,.05]:prop==='scale'?[.1,3,.05]:prop==='rotation'?[-360,360,1]:[-1,1,.05];
 // ---------- Apresentação PMI: componentes reais em três composições (celular, tablet e computador) ----------
 const {width:telaW,height:telaH}=useWindowDimensions(),inset=useSafeAreaInsets(),m=medidasDe(telaW-inset.left-inset.right),largo=m.formato==='desktop',celular=m.formato==='celular';
 const [avisos,setAvisos]=useState<readonly Aviso[]>(avisosAtuais()),[avisosAbertos,setAvisosAbertos]=useState(false);
 useEffect(()=>{setAvisos(avisosAtuais());return assinarAvisos(l=>setAvisos(l))},[]);
 const [menuAdd,setMenuAdd]=useState(false),[telaoAberto,setTelaoAberto]=useState(false),[painel,setPainel]=useState<'ia'|'midia'|'narracao'|'ajustes'|null>(null);
 const [todasPredef,setTodasPredef]=useState(false),[ultimaPredef,setUltimaPredef]=useState<Predefinicao|null>(null),[numerosCurva,setNumerosCurva]=useState(false),[volumeAberto,setVolumeAberto]=useState(false),[palcoW,setPalcoW]=useState(300),[livreRolar,setLivreRolar]=useState(true);
 const [aviso,setAviso]=useState('');useEffect(()=>{if(!status)return;setAviso(status);const k=setTimeout(()=>setAviso(''),8000);return()=>clearTimeout(k)},[status]);
 const rolagem=useRef<any>(null),topo=useRef<React.ComponentRef<typeof View>>(null),refPainel=useRef<React.ComponentRef<typeof View>>(null),refVideo=useRef<React.ComponentRef<typeof View>>(null),[arrasto,setArrasto]=useState<{id:string;dy:number}|null>(null);
 /** Rola até uma área da tela, em qualquer composição (mede a posição real em relação ao começo da página). */
 function rolarAte(alvo:React.RefObject<React.ComponentRef<typeof View>|null>){alvo.current?.measureInWindow((_x:number,y:number)=>topo.current?.measureInWindow((_a:number,y0:number)=>rolagem.current?.scrollTo({y:Math.max(0,y-y0),animated:true})))}
 function abrirPainel(p:NonNullable<typeof painel>){setPainel(p);setTimeout(()=>rolarAte(refPainel),80)}
 // Cartão "Criar vídeo com IA" do Estúdio: abre esta tela já na área de vídeo com IA.
 useEffect(()=>{if(!focoVideoIA||!loaded)return;const k=setTimeout(()=>{rolarAte(refVideo);onFocoUsado?.()},350);return()=>clearTimeout(k)},[focoVideoIA,loaded]);
 function abrirAvisos(){setAvisosAbertos(true);lerTodos()}
 /** Telão 3D criado por descrição (qualquer coisa que a pessoa imaginar) entra como camada no cursor, com o som. */
 function receberTelao(tl:Timeline){setTelaoAberto(false);try{const l=tl.layers.find(x=>layerKind(x)==='telao3d');if(!l?.telao3d)throw Error('O Telão 3D não veio com a cena.');const som=tl.media?.[0]?.localPath??null;if(!l.telao3d.criado){addTelao(l.telao3d.personagem!,som);return}const k=id(),cena=l.telao3d.criado,folha=l.image!;change(()=>acrescentarCriado(t,k,cena,folha,time,som));setSelected(k);setStatus('Seu Telão 3D foi acrescentado com o som. Exporte em vídeo ou leve a Criar PDF Animado.')}catch(e){setStatus(e instanceof Error?e.message:String(e))}}
 function semCamada(){setStatus('Selecione uma camada na lista Camadas (ou crie uma em Adicionar camada).')}
 function predef(p:Predefinicao){if(!layer){semCamada();return}if(time<layer.start||time>=layer.end){setStatus('Leve o cursor para dentro da camada "'+layer.name+'" para aplicar o movimento.');return}if(livre()){setUltimaPredef(p);change(()=>aplicarPredefinicao(t,selected,p,time))}}
 function duplicar(){if(!layer){semCamada();return}const k=id();change(()=>duplicate(t,selected,k));setSelected(k)}
 function excluir(){if((t.media??[]).some(c=>c.id===selected)){setPlaying(false);change(()=>({...t,media:(t.media??[]).filter(v=>v.id!==selected)}));return}if(!layer){semCamada();return}if(layer.locked){setStatus('Camada travada. Destrave para excluir.');return}change(()=>apagarCamada(t,selected))}
 function abrirExportar(){if(!loaded)return;if(!hasContent){setStatus('Ainda não há nada para exportar. Adicione uma camada ou mídia primeiro.');return}setPlaying(false);setExportar(true)}
 const valorCurva=(x:number)=>curvaAtual.curve?curve(x,curvaAtual.curve):easeDe(x,curvaAtual.ease);
 function escolherCurva(nome:string){const c=curvasProntas.find(x=>x.nome===nome);setCurvaNome(nome);setEasing(c?.ease??'linear');if(c?.curve)setCustom(c.curve)}
 function editarCurva(c:Curve){setCustom(c);setCurvaNome(PERSONALIZADA);setEasing('linear')}
 const tipoIcone=(l:Layer):NomeIcone=>{const k=layerKind(l);return k==='book3d'?'livro':k==='effect'?'brilho':k==='telao3d'||k==='depth3d'?'cubo':k==='image'?'imagem':'texto'};
 const lista=[...t.layers].reverse(),colunas=celular?2:1,altLinha=Math.max(40,m.d(por(m,38,37,40))),passoLinha=altLinha+m.d(7);
 const campo={backgroundColor:'rgba(255,255,255,0.75)',paddingHorizontal:m.d(12),paddingVertical:m.d(8),minHeight:Math.max(40,m.d(42)),borderRadius:m.d(12),color:cor.tinta,borderWidth:1,borderColor:'#cfe6ec',fontSize:m.d(por(m,14,13.5,16))} as const;
 const caixaLinha=(sel:boolean)=>({flexDirection:'row',alignItems:'center',minHeight:altLinha,borderRadius:m.d(11),borderWidth:1.2,borderColor:'#fff',backgroundColor:sel?'#97e6e8':'rgba(255,255,255,0.42)',backgroundImage:sel?fundos.selecionado:undefined} as ViewStyle);
 const olho=(rot:string,aceso:boolean,fn:()=>void,som=false)=><Pressable accessibilityRole="button" accessibilityLabel={rot} onPress={fn} hitSlop={6} style={{width:m.d(30),alignSelf:'stretch',alignItems:'center',justifyContent:'center'}}><Icone nome={som?(aceso?'som':'mudo'):'olho'} t={m.d(17)} cor={aceso?cor.apoio:'#a9bcc6'}/></Pressable>;
 const alca=(l:Layer)=><Alca rotulo={'Arrastar '+l.name+' para mudar a ordem'} tam={m.d(24)} onMover={dy=>setArrasto({id:l.id,dy})} onSoltar={dy=>{setArrasto(null);const p=Math.round(dy/passoLinha)*colunas;if(p)change(()=>arrastarNaLista(t,l.id,p))}} onCancelar={()=>setArrasto(null)} onSubir={()=>change(()=>trazerFrente(t,l.id,1))} onDescer={()=>change(()=>trazerFrente(t,l.id,-1))}/>;
 const linhaCamada=(l:Layer,i:number)=>{const sel=selected===l.id,k=layerKind(l),foto=(k==='image'||k==='depth3d'||k==='book3d')&&l.image,desl=arrasto?.id===l.id?arrasto.dy:0;return <View key={l.id} style={[caixaLinha(sel),desl?{transform:[{translateY:desl}],zIndex:5,opacity:.85}:null]}>
  <Pressable testID={'camada-'+i} accessibilityRole="button" accessibilityLabel={'Camada '+l.name+(sel?', selecionada':'')+(l.locked?', travada':'')} accessibilityState={{selected:sel}} onPress={()=>setSelected(l.id)} style={{flex:1,minWidth:0,alignSelf:'stretch',flexDirection:'row',alignItems:'center',gap:m.d(8),paddingLeft:m.d(10)}}>
   {foto?<Image source={{uri:l.image!}} resizeMode="cover" style={{width:m.d(24),height:m.d(24),borderRadius:m.d(6)}}/>:<Icone nome={tipoIcone(l)} t={m.d(18)} cor={cor.teal}/>}
   <T tam={por(m,12.5,12.5,16)} peso="700" numberOfLines={2} style={{flex:1}}>{l.name}{l.locked?' (travada)':''}</T></Pressable>
  {olho((l.visible?'Ocultar ':'Mostrar ')+l.name,l.visible,()=>change(()=>edit(t,l.id,x=>({...x,visible:!x.visible}))))}{!celular&&lista.length>1&&<View style={{paddingRight:m.d(9)}}>{alca(l)}</View>}</View>};
 const linhaMidia=(c:TimedAudio)=>{const sel=selected===c.id;return <View key={c.id} style={caixaLinha(sel)}>
  <Pressable accessibilityRole="button" accessibilityLabel={'Faixa '+c.title+(sel?', selecionada':'')} onPress={()=>{setSelected(c.id);abrirPainel('midia')}} style={{flex:1,minWidth:0,alignSelf:'stretch',flexDirection:'row',alignItems:'center',gap:m.d(8),paddingLeft:m.d(10)}}><Icone nome={c.kind==='VIDEO'?'video':c.kind==='NARRATION'?'microfone':'nota'} t={m.d(18)} cor={cor.teal}/><T tam={por(m,12.5,12.5,16)} peso="700" numberOfLines={2} style={{flex:1}}>{c.kind==='VIDEO'?'Vídeo':c.kind==='NARRATION'?'Narração':c.kind==='EFFECT'?'Efeito sonoro':'Trilha'}</T></Pressable>
  {olho((c.muted?'Ativar áudio de ':'Silenciar ')+c.title,!c.muted,()=>editTrack(c.id,v=>({...v,muted:!v.muted})),true)}</View>};
 const posSel=lista.findIndex(l=>l.id===selected);
 const camadas=<Secao icone="camadas" titulo="Camadas" style={{flexGrow:1}}>
  {lista.length+(t.media?.length??0)>0?<Grade cols={colunas} vao={m.d(7)} esticar={false}>{[...lista.map(linhaCamada),...(t.media??[]).map(linhaMidia)]}</Grade>:<Nota>Seu projeto ainda não tem camadas. Comece com um texto, uma imagem, efeitos ou o Livro 3D.</Nota>}
  {layer&&<Linha style={{gap:m.d(6)}}>
   {celular&&lista.length>1&&<View style={{width:m.d(34),alignItems:'center'}}>{alca(layer)}</View>}
   {lista.length>1&&<><Bt pequeno icone="subir" a11y={'Trazer '+layer.name+' para a frente'} desligado={posSel===0} onPress={()=>change(()=>trazerFrente(t,layer.id,1))} style={{width:m.d(40)}}/><Bt pequeno icone="seta" a11y={'Levar '+layer.name+' para trás'} desligado={posSel===lista.length-1} onPress={()=>change(()=>trazerFrente(t,layer.id,-1))} style={{width:m.d(40)}}/></>}
   <Bt pequeno rotulo={layer.locked?'Destravar':'Travar'} onPress={()=>change(()=>alternarTrava(t,layer.id))} style={{flexGrow:1}}/><Bt pequeno rotulo="Apagar" desligado={!!layer.locked} onPress={()=>change(()=>apagarCamada(t,layer.id))} style={{flexGrow:1}}/></Linha>}
  {lista.length>1&&<T tam={por(m,10.5,10.5,12.5)} c={cor.rotulo}>O primeiro da lista fica na frente. Arraste pelos pontinhos para mudar a ordem.</T>}
  <Bt testID="animar-camadas-mais" icone="mais" rotulo="Adicionar camada" onPress={()=>setMenuAdd(true)} style={{alignSelf:'flex-start',paddingHorizontal:m.d(14)}}/></Secao>;

 const altPrevia=Math.round(palcoW/por(m,1.66,1.9,layer?1.95:1.62));
 const semSom=!t.media?.length;
 const previa=<Secao icone="tocar" titulo="Prévia da animação" style={{flexGrow:1}}>
  <View onLayout={e=>setPalcoW(Math.max(120,e.nativeEvent.layout.width-4))} style={{borderRadius:m.d(16),borderWidth:2,borderColor:'#fff',overflow:'hidden',backgroundColor:cor.escuro,backgroundImage:fundos.palco} as ViewStyle}>
   {fullscreen?<View style={{height:altPrevia}}/>:hasContent?<AnimationStage timeline={previewTimeline} time={time} playing={playing} height={altPrevia}/>:<View><Image source={require('./assets/pmi/animar-abertura.jpg')} accessibilityIgnoresInvertColors resizeMode="contain" style={{width:'100%',height:altPrevia}}/><Pressable testID="animar-exemplo" accessibilityRole="button" accessibilityLabel="Abrir exemplo editável" onPress={togglePlay} hitSlop={8} style={{position:'absolute',right:m.d(10),bottom:m.d(10),backgroundColor:'rgba(4,30,42,0.8)',borderRadius:m.d(9),paddingHorizontal:m.d(10),paddingVertical:m.d(7)}}><T tam={por(m,11,11,13)} c="#fff">Abrir exemplo editável</T></Pressable></View>}
   <Pressable testID="animar-tela-cheia" accessibilityRole="button" accessibilityLabel="Tela cheia" onPress={()=>setFullscreen(true)} hitSlop={8} style={{position:'absolute',top:m.d(10),right:m.d(10),width:Math.max(34,m.d(36)),height:Math.max(34,m.d(36)),borderRadius:m.d(20),backgroundColor:'rgba(20,80,96,0.72)',borderWidth:1,borderColor:'rgba(190,240,244,0.6)',alignItems:'center',justifyContent:'center'}}><Icone nome="cantos" t={m.d(18)} cor="#fff"/></Pressable></View>
  <View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:m.d(8)}}><T tam={por(m,12.5,12.5,14)} c={cor.apoio}>{relogioCurto(time)} / {relogioCurto(t.duration)}</T>
   <View style={{flexDirection:'row',alignItems:'center',gap:m.d(por(m,9,9,10))}}><Redondo testID="animar-quadro-anterior" t={por(m,43,43,50)} icone="voltar" rotulo="Quadro anterior" desligado={time<=0} onPress={()=>frame(-1)}/><Redondo testID="animar-play" t={por(m,43,43,50)} teal icone={playing?'pausar':'tocar'} rotulo={playLabel} desligado={!loaded} onPress={togglePlay}/><Redondo testID="animar-proximo-quadro" t={por(m,43,43,50)} icone="avancar" rotulo="Próximo quadro" desligado={time>=t.duration} onPress={()=>frame(1)}/><Redondo testID="animar-volume" t={por(m,43,43,50)} icone={previewMuted?'mudo':'som'} rotulo="Volume da prévia" onPress={()=>setVolumeAberto(v=>!v)}/></View></View>
  {volumeAberto&&(semSom?<Nota>Sem áudio no projeto. Adicione em Mais ferramentas: Adicionar mídia ou Narração.</Nota>:<View style={{flexDirection:'row',alignItems:'center',gap:m.d(10)}}><T tam={por(m,12,12,14)} peso="700" style={{minWidth:m.d(44)}}>{previewMuted?'Mudo':Math.round(previewVol*100)+'%'}</T><View style={{flex:1}}><Regua testID="animar-volume-slider" rotulo="Volume da prévia em porcentagem" min={0} max={1} passo={.05} valor={previewVol} onMudar={n=>{setPreviewVol(n);if(previewMuted&&n>0)setPreviewMuted(false)}}/></View><Bt pequeno rotulo={previewMuted?'Ativar som':'Silenciar'} onPress={()=>setPreviewMuted(v=>!v)}/></View>)}</Secao>;

 const preset=(rot:string,nome:Predefinicao,icone:NomeIcone)=><Bt key={rot} rotulo={rot} a11y={nome} icone={icone} teal={(ultimaPredef??'Entrar pela esquerda')===nome} marcado={ultimaPredef===nome} onPress={()=>predef(nome)}/>;
 const predefinicoes=<Secao icone="camadas" titulo="Predefinições de movimento" style={{flexGrow:1}}><Grade cols={2}>{[preset('Entrada','Entrar pela esquerda','avancar'),preset('Fade','Aparecer','copiar'),preset('Girar','Girar 360°','girar'),preset('Zoom','Zoom de entrada','cantos')]}</Grade>
  <Bt pequeno testID="animar-mais-movimentos" rotulo={todasPredef?'Ver menos':'Ver todos os movimentos'} expandido={todasPredef} onPress={()=>setTodasPredef(x=>!x)}/>
  {todasPredef&&<><Nota>O movimento começa no cursor da linha do tempo.</Nota><Linha>{nomesPredefinicoes.map(p=><Bt pequeno key={p} rotulo={p} teal={ultimaPredef===p} marcado={ultimaPredef===p} onPress={()=>predef(p)} style={{flexGrow:1}}/>)}</Linha></>}</Secao>;

 const transf=(rot:string,icone:NomeIcone,p:Property,ativo:boolean)=><Bt key={rot} rotulo={rot} icone={icone} teal={ativo&&!!layer} marcado={ativo} onPress={()=>{if(!layer)semCamada();if(p==='x'&&(prop==='x'||prop==='y'))setProp(prop==='x'?'y':'x');else setProp(p)}}/>;
 const nomeProp=({x:'Posição X',y:'Posição Y',scale:'Escala',rotation:'Rotação',opacity:'Opacidade'} as const)[prop];
 const chaves=layer?[...(layer.tracks[prop]??[])].map(k=>k.time).sort((a,b)=>a-b):[],chaveAntes=chaves.filter(x=>x<time).pop(),chaveDepois=chaves.find(x=>x>time),naChave=chaves.indexOf(Math.round(time));
 const irChave=(x?:number)=>{if(x!==undefined){setPlaying(false);seek(x)}};
 const numeros=[['x','X (%)',100,-300,300],['y','Y (%)',100,-300,300],['scale','Escala (%)',100,2,2000],['rotation','Rotação (°)',1,-3600,3600],['opacity','Opacidade (%)',100,0,100]] as const;
 const opcoesCurva=[...curvasProntas.map(c=>({id:c.nome,rotulo:curvaCurta[c.nome]??c.nome})),{id:PERSONALIZADA,rotulo:PERSONALIZADA}];
 const transformacao=<Secao icone="mover" titulo="Transformação e suavização" style={{flexGrow:1}}><Grade cols={2}>{[transf('Posição','mover','x',prop==='x'||prop==='y'),transf('Escala','cantos','scale',prop==='scale'),transf('Rotação','girar','rotation',prop==='rotation'),transf('Opacidade','olho','opacity',prop==='opacity')]}</Grade>
  <Seletor testID="animar-curva-lista" valor={curvaNome} opcoes={opcoesCurva} onMudar={escolherCurva}/>
  {layer&&v?<><View><T tam={por(m,12,12,14.5)} peso="700">{nomeProp}</T><Regua testID="animar-valor" rotulo="Valor da propriedade" min={range[0]} max={range[1]} passo={range[2]} valor={Math.max(range[0],Math.min(range[1],v[prop]))} onSoltar={n=>key(n)}/></View>
   <Grade cols={3}>{numeros.map(([p,nome,f,a,b])=><CampoNumero key={p} testID={'animar-valor-'+p} titulo={nome} rotulo={'Valor de '+nome} valor={v[p]*f} casas={1} min={a} max={b} desligado={!!layer.locked} onGravar={n=>{setProp(p);key(n/f,undefined,p)}}/>)}</Grade>
   <Grade cols={2}><Bt pequeno testID="animar-inserir-chave" rotulo="Inserir chave" onPress={()=>key(v[prop])}/><Bt pequeno testID="animar-excluir-chave" rotulo="Excluir chave" desligado={naChave<0} onPress={()=>{if(livre())change(()=>removeKey(t,selected,prop,Math.round(time)))}}/></Grade>
   <View style={{flexDirection:'row',alignItems:'center',gap:m.d(6)}}><Bt pequeno icone="voltar" a11y="Chave anterior" desligado={chaveAntes===undefined} onPress={()=>irChave(chaveAntes)}/><T tam={por(m,11.5,11.5,13.5)} c={cor.apoio} style={{flex:1,textAlign:'center'}}>{chaves.length?(naChave>=0?'Chave '+(naChave+1)+' de '+chaves.length:chaves.length+(chaves.length===1?' chave':' chaves')):'Sem chaves ainda'}</T><Bt pequeno icone="avancar" a11y="Próxima chave" desligado={chaveDepois===undefined} onPress={()=>irChave(chaveDepois)}/></View></>
  :t.layers.length>0?<Nota>Selecione uma camada para mudar os valores e gravar quadros-chave.</Nota>:null}</Secao>;

 const easingSec=<Secao icone="mover" titulo="Curva de Easing (Suavização)" style={{flexGrow:1}}>
  <GraficoCurva nome={curvaCurta[curvaNome]??curvaNome} ease={curvaAtual.ease} curve={curvaAtual.curve} valorEm={valorCurva} onEditar={editarCurva} aoTocar={b=>setLivreRolar(!b)}/>
  <Grade cols={4} vao={m.d(6)}>{curvasProntas.slice(0,4).map(c=><Bt pequeno key={c.nome} rotulo={curvaCurta[c.nome]} teal={c.nome===curvaNome} marcado={c.nome===curvaNome} onPress={()=>escolherCurva(c.nome)} style={{flexGrow:1,paddingHorizontal:m.d(2)}}/>)}</Grade>
  <Bt pequeno testID="animar-curva-numeros" rotulo={numerosCurva?'Fechar números da curva':'Ajustar a curva por números'} expandido={numerosCurva} onPress={()=>setNumerosCurva(x=>!x)}/>
  {numerosCurva&&<Grade cols={4}>{controles(curvaAtual.ease,curvaAtual.curve).map((n,i)=><CampoNumero key={i} testID={'animar-curva-'+i} titulo={['X1','Y1','X2','Y2'][i]} rotulo={'Curva Bézier '+['X1','Y1','X2','Y2'][i]} valor={n} casas={2} min={0} max={1} onGravar={x=>editarCurva(mudarNumero(controles(curvaAtual.ease,curvaAtual.curve),i,x))}/>)}</Grade>}
  {layer&&<><Bt pequeno testID="animar-curva-aplicar" rotulo="Aplicar na chave do cursor" onPress={()=>{if(!livre())return;change(()=>mudarCurva(t,selected,todasProps?'todas':prop,Math.round(time),curvaAtual.ease,curvaAtual.curve))}}/><Bt pequeno rotulo={todasProps?'Vale para todas as propriedades':'Vale só para '+nomeProp} a11y="Todas as propriedades" marcado={todasProps} teal={todasProps} onPress={()=>setTodasProps(x=>!x)}/></>}</Secao>;

 const ferr=(rot:string,icone:NomeIcone,p:NonNullable<typeof painel>,testID:string)=><Bt key={p} testID={testID} rotulo={rot} icone={icone} teal={painel===p} marcado={painel===p} onPress={()=>abrirPainel(p)}/>;
 const ferramentas=<Secao icone="ajustes" titulo="Mais ferramentas" style={{flexGrow:1}}><Grade cols={2}>{[ferr('Adicionar mídia','imagem','midia','animar-midia'),ferr('Narração','microfone','narracao','animar-narracao'),ferr('Ajustes','ajustes','ajustes','animar-ajustes'),ferr('IA Motion','brilho','ia','animar-ia-motion')]}</Grade></Secao>;

 const cheioMidia=!loaded||(t.media?.length??0)>=12;
 const nomesPainel={ia:'IA Motion',midia:'Adicionar mídia',narracao:'Narração',ajustes:'Ajustes'} as const,iconesPainel={ia:'brilho',midia:'imagem',narracao:'microfone',ajustes:'ajustes'} as const;
 const sub=(x:string)=><T tam={por(m,12.5,12.5,15)} peso="700">{x}</T>;
 const painelSec=painel&&<View ref={refPainel} collapsable={false}><Secao testID={'animar-painel-'+painel} icone={iconesPainel[painel]} titulo={nomesPainel[painel]} direita={<Redondo t={34} icone="fechar" rotulo={'Fechar '+nomesPainel[painel]} onPress={()=>setPainel(null)}/>}>
  {painel==='ia'&&<><Nota>Descreva o movimento em português. O aparelho cria os quadros-chave a partir do cursor, sem internet{layer?', na camada "'+layer.name+'"':''}.</Nota>
   <TextInput style={[campo,{minHeight:m.d(72),textAlignVertical:'top'}]} multiline value={pedidoIA} onChangeText={setPedidoIA} placeholder={'Ex.: '+exemplosIAMotion[0]} placeholderTextColor="#6d7f8a" accessibilityLabel="Pedido de movimento para a IA Motion" testID="ia-motion-pedido"/>
   <Linha><Bt testID="ia-motion-criar" teal icone="brilho" rotulo="Criar movimento" desligado={!loaded||!!layer?.locked} onPress={criarComIA} style={{paddingHorizontal:m.d(18)}}/><Bt rotulo="Limpar" desligado={!pedidoIA} onPress={()=>{setPedidoIA('');setResumoIA([])}} style={{paddingHorizontal:m.d(18)}}/></Linha>
   <Linha>{exemplosIAMotion.map(x=><Bt pequeno key={x} rotulo={x} onPress={()=>setPedidoIA(traduzir(x))}/>)}</Linha>{resumoIA.map((x,i)=><Nota key={i}>{x}</Nota>)}</>}
  {painel==='midia'&&<><Linha><Bt icone="imagem" rotulo="Importar imagem" onPress={()=>void pick()} style={{flexGrow:1}}/><Bt icone="video" rotulo="Importar vídeo MP4" a11y="Importar vídeo MP4 local" desligado={cheioMidia} onPress={()=>void addTrack(true)} style={{flexGrow:1}}/><Bt icone="nota" rotulo="Importar áudio (WAV, MP3, AAC, M4A)" desligado={cheioMidia} onPress={()=>void addTrack()} style={{flexGrow:1}}/></Linha>
   {semSom&&<Nota>Nenhuma faixa ainda. Vídeo e áudio entram no cursor da linha do tempo.</Nota>}
   {(t.media??[]).map(c=>{const dur=c.sourceOutMs-c.sourceInMs;return <View key={c.id} style={{backgroundColor:selected===c.id?'#c9f3f3':'rgba(255,255,255,0.5)',borderWidth:1.2,borderColor:'#fff',borderRadius:m.d(14),padding:m.d(12),gap:m.d(6)}}>
    <Pressable accessibilityRole="button" onPress={()=>setSelected(c.id)}><T tam={por(m,13,13,16)} peso="700">{c.title} · {(c.startMs/1000).toFixed(2)} s</T></Pressable>
    {c.kind!=='VIDEO'&&<Linha>{(['SOUNDTRACK','EFFECT','NARRATION'] as const).map((kind,i)=><Bt pequeno key={kind} rotulo={['Trilha','Efeito','Narração'][i]} teal={c.kind===kind} marcado={c.kind===kind} onPress={()=>editTrack(c.id,w=>({...w,kind}))}/>)}</Linha>}
    <Nota>Início na linha do tempo</Nota><Regua rotulo={'Início '+c.title} min={0} max={Math.max(1,t.duration-dur)} valor={c.startMs} onSoltar={n=>editTrack(c.id,w=>({...w,startMs:Math.max(0,Math.min(t.duration-(w.sourceOutMs-w.sourceInMs),Math.round(n)))}))}/>
    <Nota>Recorte: começa em {(c.sourceInMs/1000).toFixed(2)} s e termina em {(c.sourceOutMs/1000).toFixed(2)} s</Nota><Regua rotulo={'Recorte inicial '+c.title} min={0} max={Math.max(1,c.sourceOutMs-1)} valor={c.sourceInMs} onSoltar={n=>editTrack(c.id,w=>({...w,sourceInMs:Math.min(w.sourceOutMs-1,Math.round(n))}))}/><Regua rotulo={'Recorte final '+c.title} min={c.sourceInMs+1} max={Math.min(c.sourceDurationMs,c.sourceInMs+t.duration-c.startMs)} valor={c.sourceOutMs} onSoltar={n=>editTrack(c.id,w=>({...w,sourceOutMs:Math.round(n)}))}/>
    <Nota>Volume {Math.round(c.volume*100)}%</Nota><Regua rotulo={'Volume '+c.title} min={0} max={1} valor={c.volume} onSoltar={n=>editTrack(c.id,w=>({...w,volume:n}))}/>
    <Linha><Bt pequeno rotulo={c.muted?'Ativar áudio':'Silenciar'} onPress={()=>editTrack(c.id,w=>({...w,muted:!w.muted}))}/><Bt pequeno rotulo="Remover faixa" onPress={()=>{setPlaying(false);change(()=>({...t,media:(t.media??[]).filter(w=>w.id!==c.id)}))}}/></Linha></View>})}</>}
  {painel==='narracao'&&<><Nota>Grave a sua voz ou um vídeo seu falando (por exemplo, explicando um curso). A gravação entra na linha do tempo a partir do cursor ({tc.label}).</Nota>
   <GravarNarracaoAnimar tempoMs={time} desligado={cheioMidia} aoCriar={clip=>{setPlaying(false);change(()=>({...t,duration:Math.max(t.duration,clip.startMs+clip.sourceDurationMs),media:[...(t.media??[]),clip]}))}}/></>}
  {painel==='ajustes'&&<View style={{flexDirection:celular?'column':'row',flexWrap:'wrap',gap:m.d(14)}}>
   <View style={{gap:m.d(7),flexGrow:1,flexBasis:celular?'auto':'46%'}}>{sub('Duração do projeto: '+(t.duration/1000).toFixed(2)+' s')}<Linha><TextInput style={[campo,{flex:1,minWidth:m.d(90)}]} keyboardType="decimal-pad" placeholder="segundos" placeholderTextColor="#6d7f8a" value={durationText} onChangeText={setDurationText} accessibilityLabel="Duração do projeto em segundos"/><Bt rotulo="Aplicar duração" onPress={()=>{const n=Number(durationText.replace(',','.'));if(!durationText.trim()||!Number.isFinite(n)){setStatus('Digite a duração em segundos.');return}change(()=>setDuration(t,n*1000));setDurationText('')}}/></Linha></View>
   <View style={{gap:m.d(7),flexGrow:1,flexBasis:celular?'auto':'46%'}}>{sub('Quadros por segundo')}<Grade cols={4}>{fpsOptions.map(n=><Bt key={n} rotulo={n+' qps'} teal={fps===n} marcado={fps===n} onPress={()=>adjust(c=>({...c,fps:n}))}/>)}</Grade></View>
   <View style={{gap:m.d(7),flexGrow:1,flexBasis:celular?'auto':'46%'}}>{sub('Proporção')}<Grade cols={4}>{aspects.map(a=><Bt key={a} rotulo={a} teal={t.settings?.aspect===a} marcado={t.settings?.aspect===a} onPress={()=>adjust(c=>({...c,aspect:a}))}/>)}</Grade></View>
   <View style={{gap:m.d(7),flexGrow:1,flexBasis:celular?'auto':'46%'}}>{sub('Cor de fundo')}<Linha>{['#12334b','#000000','#ffffff','#0f766e','#7c2d12','#312e81'].map(c=><Pressable key={c} accessibilityRole="button" accessibilityLabel={'Fundo '+c} accessibilityState={{selected:settingsOf(t).background===c}} onPress={()=>adjust(x=>({...x,background:c}))} style={{width:m.d(36),height:m.d(36),borderRadius:m.d(18),backgroundColor:c,borderWidth:settingsOf(t).background===c?3:1,borderColor:settingsOf(t).background===c?cor.teal:'#b9d3dc'}}/>)}</Linha><Linha><TextInput style={[campo,{flex:1,minWidth:m.d(90)}]} autoCapitalize="none" placeholder="#rrggbb" placeholderTextColor="#6d7f8a" value={colorText} onChangeText={setColorText} accessibilityLabel="Cor de fundo em hexadecimal"/><Bt rotulo="Aplicar cor" onPress={()=>{if(!/^#[0-9a-fA-F]{6}$/.test(colorText.trim())){setStatus('Use a cor no formato #rrggbb.');return}adjust(x=>({...x,background:colorText.trim()}));setColorText('')}}/></Linha></View></View>}</Secao></View>;

 /** Camada selecionada: nome, texto, tempo e ajustes próprios do tipo. */
 const selecionada=layer&&v&&<Secao testID="animar-camada-selecionada" icone={tipoIcone(layer)} titulo="Camada selecionada" style={{flexGrow:1}}>
  <View style={{flexDirection:celular?'column':'row',gap:m.d(12)}}><View style={{flex:celular?undefined:1,gap:m.d(8)}}>
   <TextInput style={campo} value={layer.name} onChangeText={name=>update(l=>({...l,name}))} accessibilityLabel="Nome da camada" placeholder="Nome da camada" placeholderTextColor="#6d7f8a"/>
   {(!layer.image||layerKind(layer)==='book3d')&&layerKind(layer)!=='effect'&&<TextInput style={[campo,{minHeight:m.d(64),textAlignVertical:'top'}]} value={layer.text} onChangeText={text=>update(l=>({...l,text}))} accessibilityLabel="Texto da camada" placeholder="Texto da camada" placeholderTextColor="#6d7f8a" multiline/>}
   {layerKind(layer)==='effect'&&layer.effect&&<><Linha>{effectTypes.map(e=><Bt pequeno key={e} rotulo={effectNames[e]} teal={layer.effect!.type===e} marcado={layer.effect!.type===e} onPress={()=>update(l=>({...l,name:'Efeito '+effectNames[e],effect:{...l.effect!,type:e}}))} style={{flexGrow:1}}/>)}</Linha><Nota>Intensidade {Math.round(layer.effect.amount*100)}% (a opacidade anima a intensidade)</Nota><Regua rotulo="Intensidade do efeito" min={0} max={1} passo={.05} valor={layer.effect.amount} onSoltar={n=>update(l=>({...l,effect:{...l.effect!,amount:Math.round(n*100)/100}}))}/></>}
   {layerKind(layer)==='book3d'&&layer.book&&<><Nota>Livro 3D: {String(layer.book.turns).replace('.',',')} voltas durante a camada</Nota><Regua rotulo="Voltas do livro" min={.5} max={6} passo={.5} valor={layer.book.turns} onSoltar={n=>update(l=>({...l,book:{turns:Math.round(n*2)/2}}))}/><Bt pequeno rotulo="Trocar capa" onPress={()=>void changeCover()}/></>}
   {layerKind(layer)==='image'&&layer.image&&<Bt pequeno testID="animar-olho-nu" icone="cubo" rotulo="3D a olho nu (profundidade no aparelho)" onPress={()=>void olhoNu()}/>}
   {layerKind(layer)==='depth3d'&&layer.depth3d&&<><Linha>{depthMotions.map(x=><Bt pequeno key={x} rotulo={nomeMovimento[x]} teal={layer.depth3d!.motion===x} marcado={layer.depth3d!.motion===x} onPress={()=>update(l=>({...l,depth3d:{...l.depth3d!,motion:x}}))} style={{flexGrow:1}}/>)}</Linha><Nota>Intensidade do 3D: {layer.depth3d.amount.toFixed(1)}</Nota><Regua rotulo="Intensidade do 3D a olho nu" min={.2} max={1.5} passo={.1} valor={layer.depth3d.amount} onSoltar={n=>update(l=>({...l,depth3d:{...l.depth3d!,amount:Math.round(n*10)/10}}))}/><Bt pequeno rotulo="Voltar a imagem plana" onPress={()=>update(l=>{const {depth3d:_d,kind:_k,...plana}=l;return plana})}/></>}</View>
   <View style={{flex:celular?undefined:1,gap:m.d(4)}}>
    <Grade cols={2}><CampoNumero titulo="Aparece em (s)" rotulo="Início da camada em segundos" casas={2} valor={layer.start/1000} min={0} max={(layer.end-1)/1000} desligado={!!layer.locked} onGravar={n=>update(l=>({...l,start:Math.min(l.end-1,Math.round(n*1000))}))}/><CampoNumero titulo="Some em (s)" rotulo="Fim da camada em segundos" casas={2} valor={layer.end/1000} min={(layer.start+1)/1000} max={t.duration/1000} desligado={!!layer.locked} onGravar={n=>update(l=>({...l,end:Math.min(t.duration,Math.max(l.start+1,Math.round(n*1000)))}))}/></Grade>
    <Regua rotulo="Início" min={0} max={Math.max(1,layer.end-1)} valor={layer.start} onSoltar={n=>update(l=>({...l,start:Math.min(l.end-1,Math.round(n))}))}/><Regua rotulo="Fim" min={layer.start+1} max={t.duration} valor={layer.end} onSoltar={n=>update(l=>({...l,end:Math.max(l.start+1,Math.round(n))}))}/></View></View></Secao>;

 const barra=(testID:string,rot:string,icone:NomeIcone,fn:()=>void,desligado:boolean)=><Bt key={testID} testID={testID} a11y={rot} icone={icone} desligado={desligado} onPress={fn}/>;
 const escalaTempo=m.k*por(m,1,1.02,1.1);
 const linhaTempo=<Secao icone="video" titulo="Linha do tempo" style={{flexGrow:1}}>
  <Grade cols={5}>{[barra('animar-desfazer','Desfazer','desfazer',undo,!past.current.length),barra('animar-refazer','Refazer','girar',redo,!future.current.length),barra('animar-cortar','Cortar no cursor','tesoura',cut,!selected),barra('animar-duplicar','Duplicar','copiar',duplicar,!layer),barra('animar-excluir','Excluir','lixeira',excluir,!selected)]}</Grade>
  <TimelineStrip escala={escalaTempo} timeline={t} time={time} selected={selected} onSelect={setSelected} onSeek={n=>{setPlaying(false);seek(n)}} onMoveKey={(lid,de,para)=>{setPlaying(false);change(()=>moverChave(t,lid,de,para));seek(para)}} onMoveLayer={(lid,dd)=>{setPlaying(false);change(()=>moverCamada(t,lid,dd))}} onEdge={(lid,b,n)=>{setPlaying(false);change(()=>moverBorda(t,lid,b,n))}}/>
  <View style={{marginLeft:larguraRotulo(escalaTempo)+6}}><Regua testID="animar-cursor" rotulo="Cursor temporal" min={0} max={t.duration} valor={time} onMudar={n=>{setPlaying(false);seek(n)}}/></View>
  <Linha style={{justifyContent:'space-between'}}><T tam={por(m,11.5,11.5,14)} c={cor.apoio}>{tc.label} · quadro {tc.frame}</T><Linha><Bt pequeno rotulo="Reiniciar" onPress={()=>{setPlaying(false);seek(0)}}/><Bt pequeno rotulo="−1 s" a11y="Duração −1 s" desligado={t.duration<=1000} onPress={()=>change(()=>resize(t,t.duration-1000))}/><Bt pequeno rotulo="+1 s" a11y="Duração +1 s" onPress={()=>change(()=>resize(t,t.duration+1000))}/></Linha></Linha></Secao>;

 const novo=<Bt testID="animar-novo-projeto" teal icone="mais" rotulo="Novo projeto" desligado={!loaded} onPress={newProject} style={{flexGrow:1,flexShrink:1,minWidth:0,paddingHorizontal:m.d(12)}}/>;
 const irVideo=<Bt testID="animar-ir-video-ia" icone="brilho" rotulo="Criar vídeo com IA" onPress={()=>rolarAte(refVideo)} style={{flexGrow:1,flexShrink:1,minWidth:0,paddingHorizontal:m.d(12)}}/>;
 const guardados=<Bt testID="animar-arquivados" icone="pasta" a11y={showArchives?'Fechar arquivos':'Projetos arquivados'} desligado={!loaded} expandido={showArchives} teal={showArchives} onPress={toggleArchives} style={{width:m.d(por(m,46,46,54))}}/>;
 const acoesTitulo=<View style={{flexDirection:'row',gap:m.d(8)}}>{novo}{irVideo}{guardados}</View>;
 const lado=(a:React.ReactNode,b:React.ReactNode,fa=1,fb=1)=><View style={{flexDirection:'row',gap:m.vao}}><View style={{flex:fa,minWidth:0}}>{a}</View><View style={{flex:fb,minWidth:0}}>{b}</View></View>;
 const video=<View ref={refVideo} collapsable={false}><VideoIA escolherImagem={()=>pickImageCopy('video-ia-')}/></View>;
 const corpo=celular?<>{predefinicoes}{transformacao}{easingSec}{ferramentas}{painelSec}{previa}{camadas}{selecionada}{linhaTempo}</>
  :m.formato==='tablet'?<>{lado(camadas,previa,38,62)}{selecionada}{lado(<View style={{flexGrow:1,gap:m.vao}}>{predefinicoes}{easingSec}</View>,<View style={{flexGrow:1,gap:m.vao}}>{transformacao}{ferramentas}</View>)}{painelSec}{linhaTempo}</>
  :<><View style={{flexDirection:'row',gap:m.vao}}><View style={{flex:74,minWidth:0,gap:m.vao}}>{lado(camadas,previa,19.5,53.5)}{linhaTempo}{selecionada}</View><View style={{flex:26,minWidth:0,gap:m.vao}}>{predefinicoes}{transformacao}{easingSec}{ferramentas}</View></View>{painelSec}</>;
 const addItem=(rot:string,icone:NomeIcone,fn:()=>void,testID:string)=><Bt key={rot} testID={testID} rotulo={rot} a11y={'+ '+rot} icone={icone} onPress={()=>{setMenuAdd(false);fn()}} style={{justifyContent:'flex-start',paddingHorizontal:m.d(16)}}/>;
 const sobre=<><StatusBar barStyle="dark-content"/>
  {!!aviso&&<View pointerEvents="box-none" style={{position:'absolute',left:m.margem,right:m.margem,bottom:inset.bottom+m.d(16),alignItems:'center'}}><View style={{maxWidth:m.d(720)}}><Faixa testID="animar-aviso" texto={aviso} onFechar={()=>setAviso('')}/></View></View>}
  <Modal visible={menuAdd} transparent animationType="fade" onRequestClose={()=>setMenuAdd(false)}><Pressable accessible={false} accessibilityLabel="Fechar menu de camadas" style={{flex:1,backgroundColor:'rgba(4,32,46,0.45)',alignItems:'center',justifyContent:'center',padding:20}} onPress={()=>setMenuAdd(false)}><View accessibilityViewIsModal style={{width:'100%',maxWidth:m.d(420),maxHeight:'100%'}}><Vidro raio={20} style={{maxHeight:'100%',overflow:'hidden'}}><ScrollView contentContainerStyle={{padding:m.d(18),gap:m.d(9)}}>
   <T accessibilityRole="header" tam={18} peso="800">Nova camada</T>{addItem('Texto','texto',()=>add(),'animar-add-texto')}{addItem('Imagem','imagem',()=>void pick(),'animar-add-imagem')}{addItem('Efeitos','brilho',()=>addEffect(),'animar-add-efeitos')}{addItem('Livro 3D','livro',()=>void addBook(),'animar-add-livro')}
   {TELAO_ATIVO&&<>{addItem('Telão 3D (descrever)','cubo',()=>{setPlaying(false);setTelaoAberto(true)},'animar-add-telao')}<Nota>No Telão 3D você descreve qualquer coisa (um peixe, cachorros pulando, macarrão escorrendo da tela) e o aparelho cria a cena 3D que sai da tela.</Nota></>}
   <Bt testID="animar-menu-fechar" rotulo="Fechar" onPress={()=>setMenuAdd(false)}/></ScrollView></Vidro></View></Pressable></Modal>
  <Modal visible={telaoAberto} animationType="slide" onRequestClose={()=>setTelaoAberto(false)}>{telaoAberto&&<TelaoCriar onBack={()=>setTelaoAberto(false)} onAnimar={receberTelao}/>}</Modal>
  <TimelineAudio clips={previewTimeline.media??[]} time={time} playing={playing}/>
  <NotificationsPanel visible={avisosAbertos} avisos={avisos} onClose={()=>setAvisosAbertos(false)}/>
  <Modal visible={fullscreen} onRequestClose={()=>setFullscreen(false)}><View style={{flex:1,backgroundColor:'#06131d',paddingTop:inset.top,paddingBottom:inset.bottom}}><Linha style={{padding:m.d(10),justifyContent:'center'}}><Bt icone="fechar" rotulo="Fechar prévia" onPress={()=>setFullscreen(false)}/><Bt icone={previewMuted?'mudo':'som'} rotulo={previewMuted?'Ativar som':'Silenciar'} desligado={semSom} onPress={()=>setPreviewMuted(x=>!x)}/><Bt teal icone={playing?'pausar':'tocar'} rotulo={playLabel} desligado={!loaded} onPress={togglePlay}/><Bt rotulo="Reiniciar" onPress={()=>{setPlaying(false);seek(0)}}/><T c="#fff" tam={14}>{relogioCurto(time)} / {relogioCurto(t.duration)}</T></Linha>
   <View style={{flex:1,overflow:'hidden'}} onLayout={e=>setAltCheia(Math.max(120,Math.round(e.nativeEvent.layout.height)))}>{fullscreen&&(hasContent?<AnimationStage timeline={previewTimeline} time={time} playing={playing} height={altCheia}/>:<View style={{flex:1,alignItems:'center',justifyContent:'center',padding:20}}><T c="#fff" tam={15} style={{textAlign:'center'}}>Seu projeto está vazio. Toque em Reproduzir exemplo ou volte e adicione uma camada.</T></View>)}</View></View></Modal>
  <ExportarVideoAnimar timeline={t} visible={exportar} onClose={()=>setExportar(false)} onEnviarPDF={useInPDF}/></>;

 const levar:PropsBotao={rotulo:'Usar em Criar PDF Animado',icone:'documento',testID:'animar-usar-pdf',onPress:()=>{if(hasContent)useInPDF();else setStatus('Adicione uma camada ou mídia antes de levar a Criar PDF Animado.')}};
 return <Tela testID="animar-rolagem" refRolagem={rolagem} rolar={!arrasto&&livreRolar} sobre={sobre}>
  <View ref={topo} collapsable={false} style={{position:'absolute',top:0,left:0,width:1,height:1}}/>
  <Cabecalho testVoltar="animar-voltar" testSino="animar-sino" onVoltar={onBack} onSino={abrirAvisos} novos={naoLidos(avisos)}/>
  <TituloTela icone="varinha" titulo="Animar" sub="Dê movimento e vida às suas criações." acoes={celular?undefined:acoesTitulo}/>{celular&&acoesTitulo}
  {showArchives&&<Secao icone="pasta" titulo="Projetos arquivados">{savedProjects.length===0?<Nota>Nenhum projeto arquivado.</Nota>:<Linha>{savedProjects.map((pid,i)=><Bt key={pid} rotulo={'Abrir projeto '+(i+1)} a11y={'Abrir projeto '+(i+1)+' · '+pid.slice(0,8)} onPress={()=>restoreProject(pid)}/>)}</Linha>}</Secao>}
  {corpo}{video}
  {celular&&<Botao {...levar}/>}<AcoesFinais itens={[...(celular?[]:[levar]),{rotulo:'Pré-visualizar',icone:'olho',testID:'animar-previsualizar',onPress:()=>setFullscreen(true)},{rotulo:'Exportar',icone:'compartilhar',teal:true,testID:'animar-exportar',onPress:abrirExportar}]}/>
 </Tela>}

/** Relógio da prévia (00:00 / 00:10). */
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
