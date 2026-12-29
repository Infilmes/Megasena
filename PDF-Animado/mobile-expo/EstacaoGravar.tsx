// Estação Digital · Gravar: câmera real do aparelho (frente/trás), com som, resolução e gravação salva em Meus vídeos.
import React,{useEffect,useRef,useState} from 'react';
import {idiomaAtual} from './idiomaTela';
import {Alert,Linking,Platform,StyleSheet,View} from 'react-native';
import {CameraView,useCameraPermissions,useMicrophonePermissions} from 'expo-camera';
import {useVideoPlayer,VideoView} from 'expo-video';
import {duracaoMaximaSeg,opcoesGravacao,nomeVideo,relogioVideo,megas,qualidade,descricaoVideo,type Camera} from './gravadorVideo';
import {salvarVideo,conferirTomada,descartarTomada,uriDoVideo} from './videosArquivos';
import {avisar} from './studioNotifications';
import {Secao,Palco,Botao,Grade,Seletor,Onda,T,Icone,cor,por,usePmi} from './pmi/kit';
const erro=(e:unknown,p:string)=>e instanceof Error&&e.message?e.message:p;
type Captura='video-audio'|'video';
export default function EstacaoGravar({onMensagem,onVideo,style}:{onMensagem:(t:string)=>void;onVideo:(uri:string,nome:string)=>void;style?:any}){
 const m=usePmi(),[permCam,pedirCam]=useCameraPermissions(),[permMic,pedirMic]=useMicrophonePermissions();
 const cam=useRef<CameraView|null>(null),player=useVideoPlayer(null,p=>{p.loop=false}),vivo=useRef(true),gravando=useRef(false);
 const [ligada,setLigada]=useState(false),[lado,setLado]=useState<Camera>('front'),[captura,setCaptura]=useState<Captura>('video-audio'),[qual,setQual]=useState<'auto'|'normal'|'economica'>('auto');
 const [pronta,setPronta]=useState(false),[fase,setFase]=useState<'parada'|'gravando'|'terminando'>('parada'),[ms,setMs]=useState(0),[bytes,setBytes]=useState(0),[ultimo,setUltimo]=useState<string|null>(null);
 const q=qualidade(qual==='auto'?'normal':qual),comSom=captura==='video-audio',ocupada=fase!=='parada';
 useEffect(()=>{vivo.current=true;return()=>{vivo.current=false;if(gravando.current)try{cam.current?.stopRecording()}catch{/* já parou */}}},[]);
 async function ligar(){
  const c=permCam?.granted?permCam:await pedirCam(),mic=!comSom||permMic?.granted?{granted:true,canAskAgain:true}:await pedirMic();
  if(c.granted&&mic.granted){setUltimo(null);setLigada(true);return true}
  const falta=!c.granted&&!mic.granted?'a câmera e o microfone':!c.granted?'a câmera':'o microfone';onMensagem('Para gravar, libere '+falta+' para a PMI nos Ajustes do aparelho.');
  if((!c.granted&&!c.canAskAgain)||!mic.canAskAgain)Alert.alert('Permissão bloqueada','Libere '+falta+' para a PMI nos Ajustes do aparelho.',[{text:'Agora não',style:'cancel'},{text:'Abrir Ajustes',onPress:()=>void Linking.openSettings()}]);
  return false}
 async function gravar(){
  if(fase==='gravando'){setFase('terminando');try{cam.current?.stopRecording()}catch(e){onMensagem(erro(e,'Não foi possível parar.'))}return}
  if(!ligada){if(await ligar())onMensagem('Câmera ligada. Toque em Gravar para começar.');return}
  if(comSom&&!permMic?.granted&&!(await ligar()))return;
  if(!cam.current||!pronta){onMensagem('A câmera ainda está abrindo. Tente de novo em um instante.');return}
  setMs(0);setBytes(0);setFase('gravando');gravando.current=true;let uri:string|undefined;
  try{uri=(await cam.current.recordAsync(opcoesGravacao(q,Platform.OS)))?.uri;gravando.current=false;if(!uri)throw Error('A gravação não gerou arquivo. Tente de novo.');if(!vivo.current){descartarTomada(uri);return}
   setFase('terminando');const info=await conferirTomada(uri);const g=await salvarVideo(uri,'',nomeVideo(new Date(),'Aula'));avisar({titulo:'Vídeo gravado e salvo',texto:g.nome+' ('+descricaoVideo(g)+')',tipo:'sucesso'});if(!vivo.current)return;
   const local=uriDoVideo(g);setUltimo(local);onVideo(local,g.nome);onMensagem('Vídeo salvo: '+g.nome+' · '+relogioVideo(info.duracaoMs)+' · '+megas(info.bytes)+'.');await player.replaceAsync({uri:local})}
  catch(e){gravando.current=false;descartarTomada(uri);if(vivo.current)onMensagem(erro(e,'Não foi possível gravar o vídeo.'))}
  finally{if(vivo.current)setFase('parada')}}
 function virar(l:Camera){if(ocupada)return;setPronta(false);setLado(l);setUltimo(null)}
 const palco=<Palco proporcao={por(m,1.79,1.35,1.61)}>
   {ultimo?<VideoView player={player} style={StyleSheet.absoluteFill} nativeControls contentFit="contain"/>
   :ligada?<CameraView ref={cam} style={StyleSheet.absoluteFill} facing={lado} mode="video" videoQuality={q.videoQuality} videoBitrate={q.bitrate} mute={!comSom} onCameraReady={()=>setPronta(true)} onMountError={e=>{setPronta(false);setLigada(false);onMensagem('A câmera não abriu. Feche outros apps que usam a câmera e tente de novo.')}} onRecordingProgress={p=>{setMs(Math.round(p.duration*1000));setBytes(p.fileSize)}}/>
   :<View style={{flex:1,alignItems:'center',justifyContent:'center',gap:m.d(10),padding:m.d(14)}}><Icone nome="camera" t={m.d(38)} cor="#bdf4f4"/><T c="#e6fbfc" tam={por(m,13,13,18)} style={{textAlign:'center'}}>A imagem da sua câmera aparece aqui.</T><Botao testID="estacao-ligar" rotulo="Ligar câmera" icone="video" teal onPress={()=>void ligar()}/></View>}
   {(ligada||ocupada)&&!ultimo&&<View pointerEvents="none" style={{position:'absolute',left:m.d(10),bottom:m.d(10),backgroundColor:'rgba(4,34,48,0.75)',borderRadius:m.d(7),paddingHorizontal:m.d(8),paddingVertical:m.d(4)}}><T c="#fff" tam={por(m,10.5,10.5,14)}>{lado==='front'?'Pessoa • câmera frontal':'Ambiente • câmera traseira'}</T></View>}
   {ocupada&&<View pointerEvents="none" style={{position:'absolute',left:m.d(10),top:m.d(10),flexDirection:'row',alignItems:'center',gap:m.d(6),backgroundColor:'rgba(4,34,48,0.75)',borderRadius:m.d(7),paddingHorizontal:m.d(8),paddingVertical:m.d(4)}}><View style={{width:m.d(9),height:m.d(9),borderRadius:m.d(5),backgroundColor:'#ff5a5f'}}/><T c="#fff" tam={12}>{fase==='terminando'?'Salvando…':relogioVideo(ms)+' · '+megas(bytes)}</T></View>}
  </Palco>;
 const controles=<>
  <T tam={por(m,12.8,12.5,17.5)} c={cor.apoio}>Filme a si mesmo ou o ambiente. Use a câmera frontal ou traseira. Captação simultânea depende do aparelho e das permissões.</T>
  <Grade cols={3}><Botao testID="estacao-gravar-botao" rotulo={fase==='gravando'?'Parar gravação':'Gravar aula / vídeo'} icone={fase==='gravando'?'parar':'video'} teal desligado={fase==='terminando'} onPress={()=>void gravar()}/>
   <Botao rotulo="Transmitir ao vivo" icone="transmitir" onPress={()=>onMensagem('A transmissão ao vivo ainda não está pronta nesta versão. Você pode gravar o vídeo e compartilhar em Exportar.')}/>
   <Botao rotulo="Alternar câmera" icone="girar" desligado={ocupada} onPress={()=>virar(lado==='front'?'back':'front')}/></Grade>
  <Seletor rotulo={idiomaAtual()==='en'?'Source':'Fonte'} valor={lado} opcoes={[{id:'front',rotulo:'Câmera frontal'},{id:'back',rotulo:'Câmera traseira'}]} onMudar={virar} desligado={ocupada}/>
  <View style={{flexDirection:'row',alignItems:'center',gap:m.d(10)}}><T tam={por(m,12.5,12.5,17)} peso="700" style={{minWidth:m.d(por(m,72,72,88))}}>Microfone</T><Onda style={{flex:1}}/><T tam={por(m,11.5,11.5,14)} c={cor.apoio}>{!comSom?'Desligado':permMic?.granted?'Liberado':'Pede ao ligar'}</T></View>
  <Seletor rotulo="Captura" valor={captura} opcoes={[{id:'video-audio',rotulo:'Vídeo + áudio'},{id:'video',rotulo:'Só vídeo, sem som'}]} onMudar={setCaptura} desligado={ocupada}/>
  <Seletor rotulo="Resolução" valor={qual} opcoes={[{id:'auto',rotulo:'Automática'},{id:'normal',rotulo:'720p · até '+relogioVideo(duracaoMaximaSeg(qualidade('normal'))*1000)},{id:'economica',rotulo:'480p, aula longa · até '+relogioVideo(duracaoMaximaSeg(qualidade('economica'))*1000)}]} onMudar={setQual} desligado={ocupada}/>
  </>;
 return <Secao testID="estacao-gravar" icone="camera" titulo="Gravar e transmitir" style={style}>
  {m.formato==='tablet'?<View style={{flexDirection:'row',gap:m.d(14),alignItems:'center'}}><View style={{flex:55}}>{palco}</View><View style={{flex:45,gap:m.d(9)}}>{controles}</View></View>:<>{palco}{controles}</>}
 </Secao>}
