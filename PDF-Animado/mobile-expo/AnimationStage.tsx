import React,{useState} from 'react';
import {View,Image,Text,StyleSheet,Platform} from 'react-native';
import {pose,layerKind,type Timeline} from './timelineModel';
import TimelineVideo from './TimelineVideo';
import AnimarLivro3D from './animarLivro3D';
import AnimarOlhoNu from './AnimarOlhoNu';
import {stageEffects,fitAspect} from './animarEfeitos';
export default function AnimationStage({timeline,time,playing=false,height=330}:{timeline:Timeline;time:number;playing?:boolean;height?:number}){
 const [width,setWidth]=useState(0);const settings=timeline.settings;
 // Sem Ajustes gravados, a cena ocupa a caixa inteira como antes; com Ajustes, respeita proporção e cor de fundo.
 const box=settings&&width>0?fitAspect(settings.aspect,width,height):null,boxH=box?.height??height;
 const fx=stageEffects(timeline,time),filter:any[]=[];if(fx.brightness!==1)filter.push({brightness:fx.brightness});if(fx.blur>0&&Platform.OS==='android')filter.push({blur:fx.blur});
 const scene=<View style={[s.stage,box?{width:box.width,height:box.height}:{height,width:'100%'},settings&&{backgroundColor:settings.background}]}>
  <TimelineVideo clips={timeline.media??[]} time={time} playing={playing}/>
  <View style={[StyleSheet.absoluteFill,s.center,filter.length?{filter}:null]}>
   {timeline.layers.map(l=>{const p=pose(l,time),kind=layerKind(l);if(!p.visible||kind==='effect')return null;return <View key={l.id} style={{position:'absolute',width:'80%',height:'80%',alignItems:'center',justifyContent:'center',opacity:p.opacity,transform:[{translateX:p.x*150},{translateY:p.y*200},{scale:p.scale},{rotate:p.rotation+'deg'}]}}>{kind==='book3d'?<AnimarLivro3D layer={l} time={time} height={boxH}/>:kind==='depth3d'?<AnimarOlhoNu layer={l} time={time} height={boxH}/>:l.image?<Image source={{uri:l.image}} blurRadius={fx.blur>0?Math.round(fx.blur):undefined} style={{width:'100%',height:'100%'}} resizeMode="contain"/>:<Text style={{fontSize:27,color:'white',textAlign:'center',...(fx.blur>0?{textShadowColor:'rgba(255,255,255,.9)',textShadowRadius:fx.blur*1.5}:null)}}>{l.text}</Text>}</View>})}
  </View>
  {fx.vignette>0&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundImage:'radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(0,0,0,'+fx.vignette.toFixed(3)+') 100%)'}]}/>}
  {fx.particles.map((q,i)=><View key={i} pointerEvents="none" style={{position:'absolute',left:(q.x*100)+'%',top:(q.y*100)+'%',width:q.size,height:q.size,borderRadius:q.size/2,backgroundColor:'#fff6c8',opacity:q.alpha}}/>)}
 </View>;
 return settings?<View style={[s.outer,{height}]} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>{box&&scene}</View>:scene;
}
const s=StyleSheet.create({stage:{height:330,backgroundColor:'#12334b',alignItems:'center',justifyContent:'center',overflow:'hidden',borderRadius:16},center:{alignItems:'center',justifyContent:'center'},outer:{width:'100%',alignItems:'center',justifyContent:'center'}});
