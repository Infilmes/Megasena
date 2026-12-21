import React,{useEffect,useRef,useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import {File,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import AnimationStage from './AnimationStage';
import TimelineAudio from './TimelineAudio';
import {restoreTimeline,timelineOnPage,timelineResourceExtension} from './nativeTimeline';
import type {Publication} from './nativePublication';
import {migrarPosicao,type Timeline} from './timelineModel';
const digest=async(bytes:Uint8Array)=>Array.from(new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256,Uint8Array.from(bytes))),b=>b.toString(16).padStart(2,'0')).join('');
export default function NativePageAnimation({publication,page}:{publication:Publication;page:number}){
 const [timeline,setTimeline]=useState<Timeline|null>(null),[time,setTime]=useState(0),[playing,setPlaying]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const cursor=useRef(0),token=useRef(0),epoch=useRef(0);
 useEffect(()=>()=>{++token.current},[]);
 useEffect(()=>{if(!timeline||!playing)return;epoch.current=performance.now()-cursor.current;const timer=setInterval(()=>{const n=Math.min(timeline.duration,Math.round(performance.now()-epoch.current));cursor.current=n;setTime(n);if(n>=timeline.duration)setPlaying(false)},32);return()=>clearInterval(timer)},[timeline,playing]);
 async function open(){const current=++token.current;setBusy(true);setMessage('');try{const t=await restoreTimeline(publication.manifest.timeline,page,publication.manifest.pageCount,ref=>publication.readResource(ref),async(ref,res)=>{const ext=timelineResourceExtension(res.mime);const file=new File(Paths.cache,'pdfanimado-animation-'+ref.slice('pdfanimado-resource:'.length)+'.'+ext);if(!file.exists)file.create();file.writeSync(res.bytes);return file.uri},digest);if(current!==token.current)return;cursor.current=0;setTime(0);setTimeline(migrarPosicao(t));setPlaying(true)}catch(e){if(current===token.current)setMessage(String(e))}finally{if(current===token.current)setBusy(false)}}
 function close(){++token.current;setPlaying(false);setTimeline(null);setBusy(false);cursor.current=0;setTime(0)}
 function restart(){cursor.current=0;epoch.current=performance.now();setTime(0);setPlaying(true)}
 const button=(label:string,onPress:()=>void,disabled=false)=><Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={[s.button,disabled&&{opacity:.5}]}><Text style={s.text}>{label}</Text></Pressable>;
 if(!timelineOnPage(publication.manifest.timeline,page,publication.manifest.pageCount))return null;
 return <View style={s.root}>{!timeline?button(busy?'Verificando animação…':'Reproduzir animação da página',()=>void open(),busy):<><AnimationStage timeline={timeline} time={time} playing={playing}/><TimelineAudio clips={timeline.media??[]} time={time} playing={playing}/><Text style={s.text}>{(time/1000).toFixed(1)} / {timeline.duration/1000} s</Text><View style={s.row}>{button(playing?'Pausar':'Continuar',()=>{if(!playing&&cursor.current>=timeline.duration){restart();return}setPlaying(v=>!v)})}{button('Reiniciar',restart)}{button('Fechar animação',close)}</View></>}<Text accessibilityLiveRegion="polite" style={s.text}>{message}</Text></View>
}
const s=StyleSheet.create({root:{gap:6},row:{flexDirection:'row',flexWrap:'wrap',gap:6},button:{backgroundColor:'#16645e',padding:9,borderRadius:10},text:{color:'white',fontSize:14}});
