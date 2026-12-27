// Gravar um vídeo da própria pessoa falando (aula, curso, explicar o que escreveu).
// Câmera da frente ou de trás com o microfone (expo-camera, modo vídeo), Gravar, Pausar/Continuar
// (quando o aparelho permite: Android e iPhone com iOS 18+), Parar, Assistir, Regravar e Salvar com nome.
// Teleprompter opcional: o roteiro rola por cima da imagem enquanto grava, no ritmo escolhido.
// Usado no Criar meu PDF Animado (vídeo da página), no Reprodutor (biblioteca) e no Animar (faixa de vídeo).
// Lógica pura em gravadorVideo.ts; arquivos em videosArquivos.ts.
import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TextInput,Pressable,ScrollView,StyleSheet,Alert,Linking,Platform,type ScrollViewInstance} from 'react-native';
import {CameraView,useCameraPermissions,useMicrophonePermissions} from 'expo-camera';
import {useVideoPlayer,VideoView} from 'expo-video';
import {QUALIDADES,qualidade,duracaoMaximaSeg,opcoesGravacao,proximaFaseVideo,podeFazerVideo,podeTrocarCamera,dicaDaFaseVideo,AVISO_SEM_PAUSA,nomeVideo,relogioVideo,megas,avisoDoVideo,
 RITMOS,ritmo,MAX_ROTEIRO,TAMANHOS_LETRA,tempoDeLeituraMs,velocidadeRolagem,posicaoRolagem,descricaoVideo,LIMITE_VIDEO_BYTES,type FaseVideo,type AcaoVideo,type Camera,type VideoGravado} from './gravadorVideo';
import {avisar} from './studioNotifications';
import {listarVideos,salvarVideo,apagarVideo,uriDoVideo,conferirTomada,descartarTomada} from './videosArquivos';

const erro=(e:unknown,padrao:string)=>e instanceof Error&&e.message?e.message:padrao;

export type GravadorVideoProps={
 titulo?:string;
 /** Começo do nome sugerido (ex.: "Página 3"). */
 tituloSugerido?:string;
 desligado?:boolean;
 /** Rótulo do botão que usa um vídeo salvo na tela (ex.: "Anexar à página 3"). */
 rotuloUsar?:string;
 aoUsar?:(g:VideoGravado,uri:string)=>void|Promise<void>;
 /** Ao salvar, já usa o vídeo na tela. */
 usarAoSalvar?:boolean;
 /** Texto inicial do teleprompter (ex.: o texto da página). */
 roteiroInicial?:string;
 aoOcupar?:(ocupado:boolean)=>void;
};

export default function GravadorVideo({titulo='Gravar vídeo meu',tituloSugerido='',desligado=false,rotuloUsar,aoUsar,usarAoSalvar=false,roteiroInicial='',aoOcupar}:GravadorVideoProps){
 const [permCam,pedirCam]=useCameraPermissions(),[permMic,pedirMic]=useMicrophonePermissions();
 const camera=useRef<CameraView|null>(null),player=useVideoPlayer(null,p=>{p.loop=false});
 const [lado,setLado]=useState<Camera>('front'),[qualId,setQualId]=useState<string>('normal'),[pronta,setPronta]=useState(false),[semCamera,setSemCamera]=useState('');
 const [fase,setFase]=useState<FaseVideo>('pronto'),[status,setStatus]=useState(dicaDaFaseVideo('pronto'));
 const [tempoMs,setTempoMs]=useState(0),[bytesAgora,setBytesAgora]=useState(0);
 const [tomada,setTomada]=useState<{uri:string;duracaoMs:number;bytes:number}|null>(null),[nome,setNome]=useState(''),[sugerido,setSugerido]=useState('');
 const [lista,setLista]=useState<VideoGravado[]>(()=>listarVideos()),[vendoSalvo,setVendoSalvo]=useState<string|null>(null),[trabalhando,setTrabalhando]=useState(false);
 // Teleprompter
 const [tele,setTele]=useState(false),[roteiro,setRoteiro]=useState(roteiroInicial.slice(0,MAX_ROTEIRO)),[ritmoId,setRitmoId]=useState<string>('normal'),[letra,setLetra]=useState<number>(TAMANHOS_LETRA[1]);
 const rolagem=useRef<ScrollViewInstance|null>(null),alturaTexto=useRef(0),alturaJanela=useRef(0),gravadoMs=useRef(0),ultimoTique=useRef(0);
 const vivo=useRef(true),faseAtual=useRef(fase),tomadaAtual=useRef(tomada);faseAtual.current=fase;tomadaAtual.current=tomada;
 const pausaSuportada=pronta&&!!camera.current?.getSupportedFeatures?.().toggleRecordingAsyncAvailable;
 const q=qualidade(qualId),maxSeg=duracaoMaximaSeg(q);
 const msg=(m:string)=>{if(vivo.current)setStatus(m)};
 const ir=(a:AcaoVideo)=>{const n=proximaFaseVideo(faseAtual.current,a);faseAtual.current=n;setFase(n);return n};

 useEffect(()=>{vivo.current=true;return()=>{vivo.current=false;player.pause();
  const f=faseAtual.current;if(f==='gravando'||f==='pausado'||f==='parando'){try{camera.current?.stopRecording()}catch{}}
  descartarTomada(tomadaAtual.current?.uri)}},[]);
 useEffect(()=>{aoOcupar?.(fase==='gravando'||fase==='pausado'||fase==='parando')},[fase]);
 // Teleprompter: rola só enquanto grava (pausado não conta).
 useEffect(()=>{
  if(!tele||fase!=='gravando')return;ultimoTique.current=Date.now();
  const leitura=tempoDeLeituraMs(roteiro,ritmo(ritmoId).palavrasPorMinuto);
  const id=setInterval(()=>{const agora=Date.now();gravadoMs.current+=agora-ultimoTique.current;ultimoTique.current=agora;
   const v=velocidadeRolagem(alturaTexto.current,alturaJanela.current,leitura);
   rolagem.current?.scrollTo({y:posicaoRolagem(gravadoMs.current,v,alturaTexto.current,alturaJanela.current),animated:false})},50);
  return()=>clearInterval(id);
 },[tele,fase,roteiro,ritmoId,letra]);

 async function permitir(){
  const c=permCam?.granted?permCam:await pedirCam(),m=permMic?.granted?permMic:await pedirMic();
  if(c.granted&&m.granted)return true;
  const falta=!c.granted&&!m.granted?'a câmera e o microfone':!c.granted?'a câmera':'o microfone';
  msg('O PDF Animado precisa de '+falta+' para gravar o vídeo. Libere em Ajustes > PDF Animado.');
  if((!c.granted&&!c.canAskAgain)||(!m.granted&&!m.canAskAgain))Alert.alert('Permissão bloqueada','Libere '+falta+' para o PDF Animado nos Ajustes do aparelho.',[{text:'Agora não',style:'cancel'},{text:'Abrir Ajustes',onPress:()=>void Linking.openSettings()}]);
  return false;
 }
 async function gravar(){
  if(!podeFazerVideo(faseAtual.current,'gravar')||desligado||trabalhando)return;
  if(!(await permitir()))return;
  const cam=camera.current;if(!cam||!pronta){msg(semCamera||'A câmera ainda está abrindo. Tente de novo em um instante.');return}
  player.pause();setVendoSalvo(null);gravadoMs.current=0;rolagem.current?.scrollTo({y:0,animated:false});setTempoMs(0);setBytesAgora(0);
  setSugerido(nomeVideo(new Date(),tituloSugerido));ir('gravar');msg(dicaDaFaseVideo('gravando',pausaSuportada));
  let uri:string|undefined;
  try{uri=(await cam.recordAsync(opcoesGravacao(q,Platform.OS)))?.uri}
  catch(e){if(!vivo.current)return;faseAtual.current='pronto';setFase('pronto');msg(erro(e,'Não foi possível gravar o vídeo.'));return}
  if(!vivo.current){descartarTomada(uri);return}
  await terminar(uri);
 }
 async function terminar(uri:string|undefined){
  setTrabalhando(true);
  try{
   if(!uri)throw Error('A gravação não gerou arquivo. Tente de novo.');
   const info=await conferirTomada(uri);if(!vivo.current){descartarTomada(uri);return}
   ir('terminou');setTomada({uri,duracaoMs:info.duracaoMs,bytes:info.bytes});
   const limite=info.bytes>=LIMITE_VIDEO_BYTES*.98||info.duracaoMs>=maxSeg*1000-1000?' A gravação parou no limite de tempo/tamanho.':'';
   const aviso=avisoDoVideo(info);
   msg('Gravado: '+relogioVideo(info.duracaoMs)+' · '+megas(info.bytes)+'.'+limite+(aviso?' '+aviso:'')+' '+dicaDaFaseVideo('gravado'));
  }catch(e){descartarTomada(uri);faseAtual.current='pronto';setFase('pronto');setTomada(null);msg(erro(e,'Não foi possível terminar o vídeo.'))}
  finally{if(vivo.current)setTrabalhando(false)}
 }
 async function pausarOuContinuar(){
  const f=faseAtual.current,acao:AcaoVideo=f==='gravando'?'pausar':'continuar';
  if(!podeFazerVideo(f,acao,pausaSuportada)){if(!pausaSuportada)msg(AVISO_SEM_PAUSA);return}
  try{await camera.current?.toggleRecordingAsync();ir(acao);msg(dicaDaFaseVideo(acao==='pausar'?'pausado':'gravando',pausaSuportada))}catch(e){msg(erro(e,'Não foi possível '+(acao==='pausar'?'pausar.':'continuar.')))}
 }
 function parar(){if(!podeFazerVideo(faseAtual.current,'parar'))return;try{ir('parar');msg(dicaDaFaseVideo('parando'));camera.current?.stopRecording()}catch(e){msg(erro(e,'Não foi possível parar.'))}}
 async function tocar(uri:string){await player.replaceAsync({uri});player.currentTime=0;player.play()}
 async function assistir(){
  const t=tomadaAtual.current;if(!t)return;
  if(faseAtual.current==='assistindo'){player.pause();ir('pararAssistir');msg(dicaDaFaseVideo('gravado'));return}
  try{setVendoSalvo(null);await tocar(t.uri);ir('assistir');msg(dicaDaFaseVideo('assistindo'))}catch(e){msg(erro(e,'Não foi possível tocar o vídeo.'))}
 }
 function regravar(){
  if(!podeFazerVideo(faseAtual.current,'regravar'))return;player.pause();void player.replaceAsync(null).catch(()=>{});
  descartarTomada(tomadaAtual.current?.uri);setTomada(null);faseAtual.current='pronto';setFase('pronto');setTempoMs(0);setBytesAgora(0);msg('Vídeo descartado. '+dicaDaFaseVideo('pronto'));
 }
 async function salvar(){
  const t=tomadaAtual.current;if(!t||!podeFazerVideo(faseAtual.current,'salvar'))return;player.pause();setTrabalhando(true);
  try{
   await player.replaceAsync(null).catch(()=>{});
   const g=await salvarVideo(t.uri,nome,sugerido);avisar({titulo:'Vídeo gravado e salvo',texto:g.nome+' ('+descricaoVideo(g)+')',tipo:'sucesso'});if(!vivo.current)return;
   setTomada(null);setNome('');ir('salvar');setLista(listarVideos());msg('Salvo: '+g.nome+' ('+descricaoVideo(g)+').');
   if(usarAoSalvar&&aoUsar){await aoUsar(g,uriDoVideo(g));msg('Salvo e usado: '+g.nome+'.')}
  }catch(e){msg(erro(e,'Não foi possível salvar o vídeo.'))}
  finally{if(vivo.current)setTrabalhando(false)}
 }
 async function verSalvo(g:VideoGravado){
  if(vendoSalvo===g.id){player.pause();setVendoSalvo(null);return}
  const f=faseAtual.current;if(f!=='pronto')return;
  try{await tocar(uriDoVideo(g));setVendoSalvo(g.id);msg('Tocando: '+g.nome+'.')}catch(e){msg(erro(e,'Não foi possível tocar.'))}
 }
 function apagar(g:VideoGravado){
  Alert.alert('Apagar vídeo?','"'+g.nome+'" será apagado deste aparelho. Não dá para desfazer.',[{text:'Cancelar',style:'cancel'},{text:'Apagar',style:'destructive',onPress:()=>{try{if(vendoSalvo===g.id){player.pause();setVendoSalvo(null)}apagarVideo(g);setLista(listarVideos());msg('Vídeo apagado.')}catch(e){msg(erro(e,'Não foi possível apagar.'))}}}]);
 }
 async function usar(g:VideoGravado){if(!aoUsar)return;player.pause();setVendoSalvo(null);setTrabalhando(true);try{await aoUsar(g,uriDoVideo(g));msg('Usado: '+g.nome+'.')}catch(e){msg(erro(e,'Não foi possível usar o vídeo.'))}finally{if(vivo.current)setTrabalhando(false)}}

 const gravando=fase==='gravando',pausado=fase==='pausado',ocupado=gravando||pausado||fase==='parando',temTomada=fase==='gravado'||fase==='assistindo';
 const mostrarPlayer=temTomada||vendoSalvo!==null,semPermissao=!!permCam&&!!permMic&&(!permCam.granted||!permMic.granted);
 const tempo=ocupado?tempoMs:(tomada?.duracaoMs??0);
 const botao=(rotulo:string,icone:string,fn:()=>void,off=false,tipo:'normal'|'gravar'|'principal'='normal',testID?:string)=><Pressable key={rotulo} testID={testID} accessibilityRole="button" accessibilityLabel={rotulo} disabled={off||trabalhando} onPress={fn} style={({pressed})=>[s.botao,tipo==='gravar'&&s.botaoGravar,tipo==='principal'&&s.botaoPrincipal,(off||trabalhando)&&{opacity:.4},pressed&&{opacity:.7}]}><Text style={[s.icone,tipo!=='normal'&&{color:'#fff'}]}>{icone}</Text><Text style={[s.rotulo,tipo!=='normal'&&{color:'#fff'}]}>{rotulo}</Text></Pressable>;
 const opcao=(rotulo:string,ativo:boolean,fn:()=>void,off:boolean,testID:string)=><Pressable key={testID} testID={testID} accessibilityRole="button" accessibilityState={{selected:ativo,disabled:off}} disabled={off} onPress={fn} style={[s.opcao,ativo&&s.opcaoAtiva,off&&{opacity:.4}]}><Text style={[s.rotulo,ativo&&{color:'#fff'}]}>{rotulo}</Text></Pressable>;

 return <View style={s.raiz}>
  <Text accessibilityRole="header" style={s.titulo}>{titulo}</Text>
  <View style={s.painel}>
   <View style={s.linha}>
    {opcao('Câmera da frente',lado==='front',()=>{setPronta(false);setLado('front')},!podeTrocarCamera(fase)||trabalhando,'video-camera-frente')}
    {opcao('Câmera de trás',lado==='back',()=>{setPronta(false);setLado('back')},!podeTrocarCamera(fase)||trabalhando,'video-camera-tras')}
   </View>
   <View style={s.linha}>{QUALIDADES.map(x=>opcao(x.rotulo+' · até '+relogioVideo(duracaoMaximaSeg(x)*1000),qualId===x.id,()=>setQualId(x.id),!podeTrocarCamera(fase)||trabalhando,'video-qualidade-'+x.id))}</View>
   <View style={s.quadro}>
    {mostrarPlayer?<VideoView testID="video-assistir-tela" player={player} style={StyleSheet.absoluteFill} nativeControls contentFit="contain" fullscreenOptions={{enable:true}}/>
     :semPermissao?<View style={s.aviso}><Text style={s.textoClaro}>Para gravar, o PDF Animado precisa da câmera e do microfone.</Text>{botao('Permitir câmera e microfone','✓',()=>void permitir(),false,'principal','video-permitir')}</View>
     :<CameraView ref={camera} style={StyleSheet.absoluteFill} facing={lado} mode="video" videoQuality={q.videoQuality} videoBitrate={q.bitrate} mute={false} active={!temTomada}
       onCameraReady={()=>{setPronta(true);setSemCamera('')}}
       onMountError={e=>{setPronta(false);const m='A câmera não abriu: '+(e?.message||'sem câmera neste aparelho')+'. (O simulador do iPhone não tem câmera; teste no aparelho.)';setSemCamera(m);msg(m)}}
       onRecordingProgress={p=>{setTempoMs(Math.round(p.duration*1000));setBytesAgora(p.fileSize)}}/>}
    {tele&&!mostrarPlayer&&!semPermissao&&roteiro.trim()!==''&&<View pointerEvents="none" style={s.tele} onLayout={e=>{alturaJanela.current=e.nativeEvent.layout.height}}>
     <ScrollView ref={rolagem} scrollEnabled={false} showsVerticalScrollIndicator={false} onContentSizeChange={(_w,h)=>{alturaTexto.current=h}}>
      <Text testID="video-teleprompter-texto" style={[s.teleTexto,{fontSize:letra,lineHeight:Math.round(letra*1.35)}]}>{roteiro}</Text><View style={{height:200}}/>
     </ScrollView></View>}
    {ocupado&&<View pointerEvents="none" style={s.selo}><View style={[s.luz,gravando&&s.luzOn,pausado&&s.luzPausa]}/><Text style={s.seloTexto}>{relogioVideo(tempoMs)} / {relogioVideo(maxSeg*1000)} · {megas(bytesAgora)}</Text></View>}
   </View>
   <View style={s.linha}><Text accessibilityLabel={'Tempo '+relogioVideo(tempo)} style={s.relogio}>{relogioVideo(tempo)}</Text><Text style={s.miudo}>{gravando?'gravando':pausado?'pausado':fase==='parando'?'terminando…':tomada?megas(tomada.bytes)+' · pronto para assistir':'limite '+relogioVideo(maxSeg*1000)+' ou '+megas(LIMITE_VIDEO_BYTES)}</Text></View>
   <View style={s.linha}>
    {fase==='pronto'&&botao('Gravar','●',()=>void gravar(),desligado||!!semCamera,'gravar','video-gravar')}
    {(gravando||pausado)&&botao(gravando?'Pausar':'Continuar',gravando?'❚❚':'●',()=>void pausarOuContinuar(),!pausaSuportada,gravando?'normal':'gravar',gravando?'video-pausar':'video-continuar')}
    {(gravando||pausado)&&botao('Parar','■',parar,false,'normal','video-parar')}
    {temTomada&&botao(fase==='assistindo'?'Parar de assistir':'Assistir','▶',()=>void assistir(),false,'normal','video-assistir')}
    {temTomada&&botao('Regravar','↺',regravar,false,'normal','video-regravar')}
   </View>
   {(gravando||pausado)&&!pausaSuportada&&<Text style={s.miudo}>{AVISO_SEM_PAUSA}</Text>}
   {temTomada&&<>
    <TextInput testID="video-nome" accessibilityLabel="Nome do vídeo" value={nome} onChangeText={setNome} placeholder={sugerido} placeholderTextColor="#7b8a94" maxLength={80} style={s.caixa}/>
    <View style={s.linha}>{botao(usarAoSalvar&&rotuloUsar?'Salvar e '+rotuloUsar.charAt(0).toLowerCase()+rotuloUsar.slice(1):'Salvar','✓',()=>void salvar(),false,'principal','video-salvar')}</View>
   </>}
   <Text testID="video-status" accessibilityLiveRegion="polite" style={s.texto}>{status}</Text>
  </View>
  <View style={s.painel}>
   <View style={s.linha}>{opcao(tele?'Teleprompter ligado':'Teleprompter (roteiro na tela)',tele,()=>setTele(v=>!v),ocupado,'video-teleprompter')}</View>
   {tele&&<>
    <TextInput testID="video-roteiro" accessibilityLabel="Roteiro do teleprompter" value={roteiro} onChangeText={t=>setRoteiro(t.slice(0,MAX_ROTEIRO))} editable={!ocupado} multiline placeholder="Escreva aqui o que você vai falar. O texto rola na tela enquanto você grava." placeholderTextColor="#7b8a94" style={[s.caixa,{minHeight:110,textAlignVertical:'top'}]}/>
    <View style={s.linha}>{RITMOS.map(r=>opcao(r.rotulo,ritmoId===r.id,()=>setRitmoId(r.id),false,'video-ritmo-'+r.id))}</View>
    <View style={s.linha}>{TAMANHOS_LETRA.map((t,i)=>opcao(['Letra P','Letra M','Letra G'][i],letra===t,()=>setLetra(t),false,'video-letra-'+i))}</View>
    <Text style={s.miudo}>{roteiro.trim()?'Leitura prevista: '+relogioVideo(tempoDeLeituraMs(roteiro,ritmo(ritmoId).palavrasPorMinuto))+'. O texto começa a rolar 1,5 s depois de Gravar e para quando você pausa.':'Sem roteiro, nada aparece na tela.'}</Text>
   </>}
  </View>
  {lista.length>0&&<View style={s.lista}><Text style={s.subtitulo}>Meus vídeos</Text>
   {lista.slice(0,20).map((g,i)=><View key={g.id} style={s.item}><Text style={s.textoForte} numberOfLines={2}>{g.nome}</Text><Text style={s.miudo}>{descricaoVideo(g)}</Text>
    <View style={s.linha}>{botao(vendoSalvo===g.id?'Parar':'Assistir',vendoSalvo===g.id?'■':'▶',()=>void verSalvo(g),fase!=='pronto',  'normal','video-salvo-assistir-'+i)}{aoUsar&&rotuloUsar&&botao(rotuloUsar,'＋',()=>void usar(g),ocupado||desligado,'principal','video-salvo-usar-'+i)}{botao('Apagar','✕',()=>apagar(g),ocupado,'normal','video-salvo-apagar-'+i)}</View></View>)}
  </View>}
 </View>;
}
const s=StyleSheet.create({
 raiz:{gap:8},titulo:{color:'#0b1f2e',fontSize:17,fontWeight:'800'},subtitulo:{color:'#0b1f2e',fontSize:15,fontWeight:'700'},
 painel:{backgroundColor:'#ffffff',borderWidth:1,borderColor:'#dde5ea',borderRadius:16,padding:12,gap:10},
 linha:{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'},
 quadro:{width:'100%',aspectRatio:9/14,maxHeight:520,borderRadius:14,overflow:'hidden',backgroundColor:'#000'},
 aviso:{flex:1,alignItems:'center',justifyContent:'center',padding:16,gap:12},
 tele:{position:'absolute',left:0,right:0,top:0,height:'45%',backgroundColor:'rgba(0,0,0,.45)',paddingHorizontal:14,paddingTop:10},
 teleTexto:{color:'#fff',fontWeight:'700',textAlign:'center'},
 selo:{position:'absolute',left:10,bottom:10,flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'rgba(0,0,0,.55)',paddingHorizontal:10,paddingVertical:6,borderRadius:10},
 seloTexto:{color:'#fff',fontSize:13,fontVariant:['tabular-nums']},
 luz:{width:12,height:12,borderRadius:6,backgroundColor:'#c9d3d9'},luzOn:{backgroundColor:'#d93025'},luzPausa:{backgroundColor:'#f2a900'},
 relogio:{fontSize:30,fontWeight:'300',color:'#0b1f2e',fontVariant:['tabular-nums']},
 botao:{flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'#f5f7f8',borderWidth:1,borderColor:'#dde5ea',paddingVertical:10,paddingHorizontal:14,borderRadius:12,minHeight:44},
 botaoGravar:{backgroundColor:'#d93025',borderColor:'#d93025'},botaoPrincipal:{backgroundColor:'#007c83',borderColor:'#007c83'},
 opcao:{backgroundColor:'#f5f7f8',borderWidth:1,borderColor:'#dde5ea',paddingVertical:8,paddingHorizontal:12,borderRadius:12,minHeight:40,justifyContent:'center'},opcaoAtiva:{backgroundColor:'#007c83',borderColor:'#007c83'},
 icone:{fontSize:15,color:'#0b1f2e'},rotulo:{fontSize:15,color:'#0b1f2e',fontWeight:'600'},
 caixa:{borderWidth:1,borderColor:'#dde5ea',borderRadius:12,paddingVertical:9,paddingHorizontal:12,fontSize:15,color:'#0b1f2e',backgroundColor:'#fff'},
 texto:{color:'#33444f',fontSize:14},textoClaro:{color:'#fff',fontSize:15,textAlign:'center'},textoForte:{color:'#0b1f2e',fontSize:15,fontWeight:'700'},miudo:{color:'#5f6f79',fontSize:13},
 lista:{gap:8},item:{backgroundColor:'#ffffff',borderWidth:1,borderColor:'#dde5ea',borderRadius:14,padding:10,gap:6},
});
