import React,{useEffect,useRef,useState} from 'react';
import {Modal,SafeAreaView,ScrollView,View,Text,Pressable,StyleSheet} from 'react-native';
import {File,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import GravadorVoz from './GravadorVoz';
import {GravarVideoAnimar} from './GravarVideoBotoes';
import {arquivoDe} from './gravacoesArquivos';
import {clipeAnimar,relogio,type Gravacao} from './gravadorVoz';
import {useAudioPlayer,useAudioPlayerStatus} from 'expo-audio';
import {audioFrame,type TimedAudio} from './timedAudio';
function Clip({clip,time,playing}:{clip:TimedAudio;time:number;playing:boolean}){
 const player=useAudioPlayer({uri:clip.localPath}),status=useAudioPlayerStatus(player);
 const current=useRef({clip,time,playing});current.current={clip,time,playing};
 const pending=useRef(false),alive=useRef(true),running=useRef(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 useEffect(()=>{player.volume=clip.muted?0:clip.volume},[clip.volume,clip.muted,player]);
 useEffect(()=>{const target=audioFrame(clip,time,playing);if(!target.active){if(running.current){player.pause();running.current=false}return}if(!status.isLoaded||pending.current)return;
  if(!running.current||Math.abs(status.currentTime-target.positionMs/1000)>.35){pending.current=true;player.pause();running.current=false;void player.seekTo(target.positionMs/1000).then(()=>{if(!alive.current)return;const v=current.current,next=audioFrame(v.clip,v.time,v.playing);if(next.active&&Math.abs(next.positionMs-target.positionMs)<450){player.play();running.current=true}}).catch(()=>{}).finally(()=>{pending.current=false})}
 },[clip,time,playing,status.isLoaded,status.currentTime,player]);
 return null;
}
export default function TimelineAudio({clips,time,playing}:{clips:TimedAudio[];time:number;playing:boolean}){return <>{clips.filter(clip=>clip.kind!=='VIDEO').map(clip=><Clip key={clip.id+':'+clip.localPath} clip={clip} time={time} playing={playing}/>)}</>}

/** Animar: grava a própria voz e põe a gravação como faixa de narração na linha do tempo, no tempo atual. */
export function GravarNarracaoAnimar({tempoMs,desligado,aoCriar}:{tempoMs:number;desligado:boolean;aoCriar:(clip:TimedAudio)=>void}){
 const [aberto,setAberto]=useState(false);
 async function usar(g:Gravacao){
  const origem=arquivoDe(g);if(!origem.exists)throw Error('O arquivo da gravação não está mais no aparelho.');
  const id=Crypto.randomUUID(),destino=new File(Paths.document,'animation-media-'+id+'.'+g.formato);
  if(destino.exists)throw Error('Preserve o original.');origem.copySync(destino);if(destino.size!==origem.size)throw Error('Cópia da gravação incompleta.');
  aoCriar(clipeAnimar(g,id,destino.uri,tempoMs));setAberto(false);
 }
 return <><Pressable accessibilityRole="button" accessibilityLabel="Gravar minha voz para a linha do tempo" disabled={desligado} onPress={()=>setAberto(true)} style={[a.botao,desligado&&{opacity:.4}]}><Text style={a.texto}>🎙 Gravar minha voz (narração)</Text></Pressable>
  <GravarVideoAnimar tempoMs={tempoMs} desligado={desligado} aoCriar={aoCriar}/>
  <Modal visible={aberto} animationType="slide" onRequestClose={()=>setAberto(false)}><SafeAreaView style={a.tela}><ScrollView contentContainerStyle={a.corpo} keyboardShouldPersistTaps="handled">
   <View style={a.topo}><Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={()=>setAberto(false)} style={a.botao}><Text style={a.texto}>Fechar</Text></Pressable><Text accessibilityRole="header" style={a.titulo}>Narração do Animar</Text></View>
   <Text style={a.texto}>A gravação entra como faixa de narração a partir de {relogio(tempoMs)} na linha do tempo.</Text>
   <GravadorVoz titulo="Gravar minha voz" tituloSugerido="Animar" rotuloUsar={'Pôr na linha do tempo em '+relogio(tempoMs)} aoUsar={usar} usarAoSalvar/>
  </ScrollView></SafeAreaView></Modal></>;
}
const a=StyleSheet.create({tela:{flex:1,backgroundColor:'#ffffff'},corpo:{padding:16,gap:12},topo:{flexDirection:'row',alignItems:'center',gap:10},titulo:{fontSize:20,fontWeight:'800',color:'#0b1f2e'},botao:{padding:8,backgroundColor:'#f5f7f8',borderWidth:1,borderColor:'#dde5ea',borderRadius:12},texto:{color:'#0b1f2e',fontSize:14}});
