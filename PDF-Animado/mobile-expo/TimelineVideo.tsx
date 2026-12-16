import React,{useEffect} from 'react';import {StyleSheet} from 'react-native';import {useVideoPlayer,VideoView} from 'expo-video';import {useEvent} from 'expo';import {audioFrame,foregroundVideo,type TimedAudio} from './timedAudio';
function Clip({clip,time,playing}:{clip:TimedAudio;time:number;playing:boolean}){
 const player=useVideoPlayer({uri:clip.localPath},p=>{p.loop=false;p.timeUpdateEventInterval=.1});
 const status=useEvent(player,'statusChange',{status:'idle'});const elapsed=useEvent(player,'timeUpdate',{currentTime:0,currentLiveTimestamp:null,currentOffsetFromLive:null,bufferedPosition:0});
 useEffect(()=>{player.volume=clip.volume;player.muted=clip.muted},[player,clip.volume,clip.muted]);
 useEffect(()=>{if(status?.status!=='readyToPlay')return;const frame=audioFrame(clip,time,true);if(!frame.active){player.pause();return}const target=frame.positionMs/1000;if(!playing){player.pause();if(Math.abs(player.currentTime-target)>.04)player.currentTime=target;return}if(Math.abs(player.currentTime-target)>.35)player.currentTime=target;if(!player.playing)player.play()},[clip,time,playing,status?.status,elapsed.currentTime,player]);
 return <VideoView player={player} style={StyleSheet.absoluteFill} nativeControls={false} contentFit="contain"/>;
}
export default function TimelineVideo({clips,time,playing}:{clips:TimedAudio[];time:number;playing:boolean}){const clip=foregroundVideo(clips,time);return clip?<Clip key={clip.id+':'+clip.localPath} clip={clip} time={time} playing={playing}/>:null}
