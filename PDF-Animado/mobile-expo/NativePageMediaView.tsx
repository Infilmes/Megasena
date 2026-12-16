import React,{useEffect,useRef,useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import {useAudioPlayer,useAudioPlayerStatus} from 'expo-audio';
import {useVideoPlayer,VideoView} from 'expo-video';
import {localMediaFile,type Publication} from './nativePublication';
import {selectPageMedia,type PageMedia} from './nativePageMedia';
export default function NativePageMedia({publication,page}:{publication:Publication;page:number}){
 const entries=selectPageMedia(publication.manifest,page),audio=useAudioPlayer(null),audioStatus=useAudioPlayerStatus(audio),video=useVideoPlayer(null);
 const [selected,setSelected]=useState<PageMedia|null>(null),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const token=useRef(0),mounted=useRef(true),queue=useRef<Promise<void>>(Promise.resolve());
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;++token.current;audio.pause();video.pause()}},[audio,video]);
 function close(){++token.current;audio.pause();video.pause();setSelected(null);setBusy(false);setStatus('')}
 function open(entry:PageMedia){const current=++token.current;audio.pause();video.pause();setBusy(true);setSelected(null);setStatus('Verificando mídia local…');
  queue.current=queue.current.catch(()=>{}).then(async()=>{if(!mounted.current||current!==token.current)return;
   try{const uri=await localMediaFile(publication,entry);if(!mounted.current||current!==token.current)return;
    if(entry.kind==='video'){audio.replace(null);await video.replaceAsync({uri});if(!mounted.current||current!==token.current)return;setSelected(entry);video.play()}
    else{await video.replaceAsync(null);if(!mounted.current||current!==token.current)return;audio.replace({uri});setSelected(entry);audio.play()}
    setStatus(entry.title);
   }catch(e){if(mounted.current&&current===token.current)setStatus(e instanceof Error?e.message:String(e))}
   finally{if(mounted.current&&current===token.current)setBusy(false)}
  })
 }
 const button=(label:string,action:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={action} style={[s.button,disabled&&{opacity:.5}]}><Text style={s.text}>{label}</Text></Pressable>;
 if(!entries.length)return null;
 return <View style={s.root}><Text style={s.text}>Mídias desta página</Text><View style={s.row}>{entries.map(e=><React.Fragment key={e.kind+e.reference}>{button('Abrir '+e.title,()=>open(e),busy)}</React.Fragment>)}</View>
 {selected?.kind==='video'&&<VideoView player={video} style={s.video} nativeControls fullscreenOptions={{enable:true}}/>}
 {selected?.kind==='audio'&&button(audioStatus.playing?'Pausar áudio':'Continuar áudio',()=>{if(audioStatus.playing)audio.pause();else audio.play()})}
 {(selected||busy)&&button('Fechar mídia',close)}<Text accessibilityLiveRegion="polite" style={s.text}>{status}</Text></View>
}
const s=StyleSheet.create({root:{gap:6},row:{flexDirection:'row',flexWrap:'wrap',gap:6},button:{backgroundColor:'#16645e',padding:9,borderRadius:10},text:{color:'white',fontSize:14},video:{width:'100%',height:150,backgroundColor:'#000'}});
