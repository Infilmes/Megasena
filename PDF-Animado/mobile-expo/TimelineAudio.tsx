import React,{useEffect,useRef} from 'react';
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
