import React,{useEffect,useState} from 'react';
import {View,Image,Text,StyleSheet,ActivityIndicator} from 'react-native';
import {entradaAutomatica,poseCamada} from './olhoNu';
import {prepararCamadas,type CamadasProntas} from './olhoNuCamadas';
import type {Layer} from './timelineModel';
/**
 * Camada "3D a olho nu" na tela Animar e no leitor do PDF: a foto em camadas de profundidade com a pose
 * calculada pelo tempo (mesmo tempo = mesmo quadro), sem giroscópio, para a animação exportada ser previsível.
 */
export default function AnimarOlhoNu({layer,time,height}:{layer:Layer;time:number;height:number}){
 const [c,setC]=useState<CamadasProntas|null>(null),[erro,setErro]=useState('');
 const foto=layer.image,mapa=layer.depth3d?.map;
 useEffect(()=>{let vivo=true;setC(null);setErro('');if(!foto||!mapa)return;prepararCamadas(foto,mapa).then(r=>{if(vivo)setC(r)},e=>{if(vivo)setErro(e instanceof Error?e.message:String(e))});return()=>{vivo=false}},[foto,mapa]);
 if(erro)return <Text style={s.erro}>{erro}</Text>;
 if(!c||!layer.depth3d)return <ActivityIndicator accessibilityLabel="Preparando 3D a olho nu" color="#33d6ba"/>;
 const h=Math.max(40,height*.8),w=h*c.width/c.height,e=entradaAutomatica(layer.depth3d.motion,time-layer.start);
 return <View accessibilityLabel={'3D a olho nu '+layer.name} style={{width:w,height:h,overflow:'hidden',borderRadius:6}}>
  {c.camadas.map((k,i)=>{const p=poseCamada(k.z,e,layer.depth3d!.amount);return <Image key={i} source={{uri:k.uri}} style={[StyleSheet.absoluteFill,{transform:[{translateX:p.dx*w},{translateY:p.dy*h},{scale:p.escala}]}]} resizeMode="stretch"/>})}
 </View>;
}
const s=StyleSheet.create({erro:{color:'#ffd6d6',fontSize:13,textAlign:'center'}});
