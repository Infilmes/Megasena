// Tela "Telão 3D" (Criar em 3D): bicho 3D que sai da tela, como nos telões de loja.
// Escolher o personagem, ver com som, mexer o celular, exportar vídeo MP4, compartilhar,
// e levar para o Animar ou para o Criar meu PDF Animado como camada animada.
import React,{useEffect,useRef,useState} from 'react';
import {ScrollView,View,Text,Pressable,StyleSheet,useWindowDimensions} from 'react-native';
import {createAudioPlayer,setAudioModeAsync,type AudioPlayer} from 'expo-audio';
import Telao3D,{type TelaoController} from './Telao3D';
import {PERSONAGENS,NOME_PERSONAGEM,type Personagem} from './telaoCena';
import {linhaDoTempoTelao} from './telaoCamada';
import {gravarSomTelao,exportarVideoTelao} from './telaoArquivos';
import {videoNativoDisponivel,cancelarMP4} from './videoNativo';
import {executarAcao,acoesPara,rotuloDaAcao,type AcaoArquivo} from './compartilhar';
import type {VideoPronto} from './exportarVideo';
import type {Timeline} from './timelineModel';
import {palette} from './ApprovedGlass';
import TelaoCriar from './TelaoCriar';

export default function TelaoStudio({onBack,onAnimar,onPDF}:{onBack:()=>void;onAnimar?:(t:Timeline)=>void;onPDF?:(t:Timeline)=>void}){
 const {width:W,height:H}=useWindowDimensions(),altura=Math.min(H*.6,(W-24)*16/9);
 const [p,setP]=useState<Personagem>('gato'),[som,setSom]=useState(true),[giro,setGiro]=useState(true),[pausado,setPausado]=useState(false);
 const [busy,setBusy]=useState(false),[status,setStatus]=useState('Preparando o telão 3D…'),[video,setVideo]=useState<VideoPronto|null>(null),[lado,setLado]=useState<720|1080>(720);
 const [criar,setCriar]=useState(false);
 const c=useRef<TelaoController|null>(null),player=useRef<AudioPlayer|null>(null),cancelar=useRef(false);
 useEffect(()=>()=>{player.current?.remove();player.current=null},[]);
 useEffect(()=>{if(!som||pausado||busy)player.current?.pause()},[som,pausado,busy]);
 async function tocarSom(){if(!som||pausado||busy)return;try{await setAudioModeAsync({playsInSilentMode:true});if(!player.current)player.current=createAudioPlayer(null);const a=player.current;a.replace({uri:gravarSomTelao(p)});await a.seekTo(0);a.play()}catch(e){setStatus('Som indisponível: '+(e instanceof Error?e.message:String(e)))}}
 async function exportar(){if(busy||!c.current)return;cancelar.current=false;setVideo(null);setBusy(true);try{
   if(!videoNativoDisponivel())throw Error('Exportar vídeo precisa do app instalado (montagem iOS/Android).');
   const r=await exportarVideoTelao(c.current,p,som,lado,setStatus,()=>cancelar.current);setVideo(r);setStatus('Vídeo pronto: '+r.nome+' ('+(r.bytes/1048576).toFixed(1)+' MB), salvo em Documentos/videos.')}
  catch(e){setStatus(e instanceof Error?e.message:String(e))}finally{setBusy(false)}}
 async function sair(a:AcaoArquivo){if(!video)return;try{setStatus(await executarAcao(a,{uri:video.uri,nome:video.nome}))}catch(e){setStatus(e instanceof Error?e.message:String(e))}}
 function levar(destino:(t:Timeline)=>void){try{destino(linhaDoTempoTelao(p,som?gravarSomTelao(p):null))}catch(e){setStatus(e instanceof Error?e.message:String(e))}}
 const botao=(rotulo:string,fn:()=>void,ativo=false,desligado=false)=><Pressable accessibilityRole="button" accessibilityState={{selected:ativo,disabled:desligado}} disabled={desligado} onPress={fn} style={[s.botao,ativo&&s.ativo,desligado&&{opacity:.4}]}><Text style={[s.texto,ativo&&{color:'#fff'}]}>{rotulo}</Text></Pressable>;
 if(criar)return <TelaoCriar onBack={()=>setCriar(false)} onAnimar={onAnimar} onPDF={onPDF}/>;
 return <ScrollView style={s.raiz} contentContainerStyle={s.corpo} scrollEnabled={!busy}>
  <View style={s.linha}>{botao('Voltar',onBack,false,busy)}<Text accessibilityRole="header" style={s.titulo}>Telão 3D</Text></View>
  <Pressable accessibilityRole="button" accessibilityLabel="Criar meu Telão 3D: descreva qualquer coisa ou escolha fotos" disabled={busy} onPress={()=>{setPausado(true);setCriar(true)}} style={s.criar}><Text style={s.criarTitulo}>Criar meu Telão 3D</Text><Text style={s.criarTexto}>Descreva qualquer coisa (ou escolha fotos) e o app monta a cena saindo da tela.</Text></Pressable>
  <Text style={s.texto}>O bicho sai da caixa e vem para perto de você. Segure o celular em pé, na altura dos olhos.</Text>
  <Telao3D key={p} personagem={p} altura={altura} pausado={pausado||busy} giroscopio={giro&&!busy} controllerRef={c}
   onReady={()=>setStatus('Pronto. Incline o celular ou arraste a imagem para mudar o ponto de vista.')} onError={e=>setStatus('3D indisponível: '+e)} onLaco={()=>void tocarSom()}/>
  <Text accessibilityLiveRegion="polite" style={s.texto}>{status}</Text>
  <Text style={s.sub}>Exemplos prontos</Text>
  <View style={s.linha}>{PERSONAGENS.map(x=><React.Fragment key={x}>{botao(NOME_PERSONAGEM[x],()=>{setP(x);setVideo(null)},p===x,busy)}</React.Fragment>)}</View>
  <View style={s.linha}>{botao(pausado?'Continuar':'Pausar',()=>setPausado(v=>!v),pausado,busy)}{botao(som?'Som: ligado':'Som: desligado',()=>setSom(v=>!v),som,busy)}{botao(giro?'Giroscópio: ligado':'Giroscópio: desligado',()=>setGiro(v=>!v),giro,busy)}</View>
  <Text style={s.sub}>Vídeo MP4 (vertical)</Text>
  <View style={s.linha}>{botao('HD 720p'+(lado===720?' ✓':''),()=>setLado(720),lado===720,busy)}{botao('Full HD 1080p'+(lado===1080?' ✓':''),()=>setLado(1080),lado===1080,busy)}</View>
  {busy?botao('Cancelar exportação',()=>{cancelar.current=true;cancelarMP4()}):botao('Exportar vídeo MP4',()=>void exportar())}
  {video&&<View style={s.linha}>{acoesPara(video.nome).map(a=><React.Fragment key={a}>{botao(rotuloDaAcao[a],()=>void sair(a),false,busy)}</React.Fragment>)}</View>}
  <Text style={s.sub}>Levar para</Text>
  <View style={s.linha}>{onAnimar&&botao('Animar (camada Telão 3D)',()=>levar(onAnimar),false,busy)}{onPDF&&botao('Criar meu PDF Animado',()=>levar(onPDF),false,busy)}</View>
  <Text style={s.nota}>Personagens e sons criados para o PDF Animado (sem modelos ou gravações de terceiros). Tudo é calculado no aparelho, sem internet.</Text>
 </ScrollView>;
}
const s=StyleSheet.create({raiz:{flex:1,backgroundColor:palette.background},corpo:{padding:12,gap:10,paddingBottom:40},linha:{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'center'},titulo:{color:palette.ink,fontSize:24,fontWeight:'800'},sub:{color:palette.ink,fontSize:16,fontWeight:'700'},texto:{color:palette.ink,fontSize:14},nota:{color:palette.ink,fontSize:12,opacity:.75},
 criar:{backgroundColor:'#007c83',borderRadius:16,padding:14,gap:4},criarTitulo:{color:'#fff',fontSize:20,fontWeight:'800'},criarTexto:{color:'#fff',fontSize:14},
 botao:{backgroundColor:palette.panel,paddingVertical:10,paddingHorizontal:12,borderRadius:14},ativo:{backgroundColor:palette.active,borderColor:'#33d6ba',borderWidth:2}});
