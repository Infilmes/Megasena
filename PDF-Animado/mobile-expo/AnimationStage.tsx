import React,{useState,useMemo} from 'react';
import {View,Image,Text,StyleSheet,Platform} from 'react-native';
import {pose,layerKind,migrarPosicao,type Timeline} from './timelineModel';
import TimelineVideo from './TimelineVideo';
import AnimarLivro3D from './animarLivro3D';
import AnimarOlhoNu from './AnimarOlhoNu';
import AnimarTelao from './AnimarTelao';
import Svg,{Path} from 'react-native-svg';
import {caminhoDoTexto,textoForaDaFonte} from './quadroAnimar';
import {stageEffects,fitAspect} from './animarEfeitos';
// Letra desenhada com os mesmos contornos do vídeo exportado: a prévia é igual ao resultado em qualquer aparelho.
function TextoDaCena({texto,letra,caixaL,desfoque}:{texto:string;letra:number;caixaL:number;desfoque:number}){
 const c=useMemo(()=>textoForaDaFonte(texto)?null:caminhoDoTexto(texto,letra,caixaL),[texto,letra,caixaL]);
 if(!c)return <Text style={{fontSize:letra,color:'white',fontWeight:'700',textAlign:'center',...(desfoque>0?{textShadowColor:'rgba(255,255,255,.9)',textShadowRadius:desfoque*1.5}:null)}}>{texto}</Text>;
 return <View accessible accessibilityRole="text" accessibilityLabel={texto}><Svg width={c.largura} height={c.altura} viewBox={[-c.largura/2,-c.altura/2,c.largura,c.altura].join(' ')}>{desfoque>0&&<Path d={c.d} fill="none" stroke="#fff" strokeOpacity={.3} strokeWidth={desfoque*1.5}/>}<Path d={c.d} fill="#fff" fillOpacity={desfoque>0?.8:1}/></Svg></View>;
}
export default function AnimationStage({timeline:entrada,time,playing=false,height=330,exportando=false}:{timeline:Timeline;time:number;playing?:boolean;height?:number;exportando?:boolean}){
 // Linha do tempo antiga (posição em pixels) é convertida antes de desenhar: mesmo enquadramento de antes.
 const timeline=useMemo(()=>migrarPosicao(entrada),[entrada]);
 const [width,setWidth]=useState(0);const settings=timeline.settings;
 // Sem Ajustes gravados, a cena ocupa a caixa inteira como antes; com Ajustes, respeita proporção e cor de fundo.
 const [cenaW,setCenaW]=useState(0);
 const box=settings&&width>0?fitAspect(settings.aspect,width,height):null,boxH=box?.height??height,boxW=box?.width??cenaW;
 // Posição em fração do quadro (x/y = ±1 na borda) e letra proporcional à altura: a prévia e o vídeo exportado (caixas de tamanhos diferentes) mostram o mesmo enquadramento.
 const meiaL=(boxW||boxH*9/16)/2,meiaA=boxH/2,letra=Math.max(10,boxH*.082);
 const [pa,pb]=(settings?.aspect??'9:16').split(':').map(Number),proporcao=pa/pb;
 const fx=stageEffects(timeline,time),filter:any[]=[];if(fx.brightness!==1)filter.push({brightness:fx.brightness});if(fx.blur>0&&Platform.OS==='android')filter.push({blur:fx.blur});
 const scene=<View style={[s.stage,box?{width:box.width,height:box.height}:{height,width:'100%'},settings&&{backgroundColor:settings.background}]} onLayout={box?undefined:e=>setCenaW(e.nativeEvent.layout.width)}>
  <TimelineVideo clips={timeline.media??[]} time={time} playing={playing}/>
  <View style={[StyleSheet.absoluteFill,s.center,filter.length?{filter}:null]}>
   {timeline.layers.map(l=>{const p=pose(l,Math.min(time,timeline.duration-1)),kind=layerKind(l);if(!p.visible||kind==='effect')return null;return <View key={l.id} style={{position:'absolute',width:'80%',height:'80%',alignItems:'center',justifyContent:'center',opacity:p.opacity,transform:[{translateX:p.x*meiaL},{translateY:p.y*meiaA},{scale:p.scale},{rotate:p.rotation+'deg'}]}}>{kind==='book3d'?<AnimarLivro3D layer={l} time={time} height={boxH}/>:kind==='depth3d'?<AnimarOlhoNu layer={l} time={time} height={boxH}/>:kind==='telao3d'?<AnimarTelao layer={l} time={time} height={boxH} aspecto={proporcao} exportando={exportando}/>:l.image?<Image source={{uri:l.image}} blurRadius={fx.blur>0?Math.round(fx.blur):undefined} style={{width:'100%',height:'100%'}} resizeMode="contain"/>:<TextoDaCena texto={l.text} letra={letra} caixaL={meiaL*1.6} desfoque={fx.blur}/>}</View>})}
  </View>
  {fx.vignette>0&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundImage:'radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(0,0,0,'+fx.vignette.toFixed(3)+') 100%)'}]}/>}
  {fx.particles.map((q,i)=><View key={i} pointerEvents="none" style={{position:'absolute',left:(q.x*100)+'%',top:(q.y*100)+'%',width:q.size,height:q.size,borderRadius:q.size/2,backgroundColor:'#fff6c8',opacity:q.alpha}}/>)}
 </View>;
 return settings?<View style={[s.outer,{height}]} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>{box&&scene}</View>:scene;
}
const s=StyleSheet.create({stage:{height:330,backgroundColor:'#12334b',alignItems:'center',justifyContent:'center',overflow:'hidden',borderRadius:16},center:{alignItems:'center',justifyContent:'center'},outer:{width:'100%',alignItems:'center',justifyContent:'center'}});
