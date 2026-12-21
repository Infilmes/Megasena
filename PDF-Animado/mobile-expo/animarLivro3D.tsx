import React from 'react';
import {View,Image,Text,StyleSheet} from 'react-native';
import {bookAngle,bookFace} from './animarEfeitos';
import type {Layer} from './timelineModel';
/**
 * Camada "Livro 3D" da tela Animar: capa do livro girando em torno do eixo vertical.
 * Feita com transformações do React Native (frente/verso, achatamento pelo cosseno e lombada pelo seno),
 * sem WebGPU: é uma camada leve da linha do tempo, desenhada a cada quadro junto com as outras camadas e igual em
 * iPhone e Android. (O SceneCanvas de Criar em 3D aplica textura de imagem desde o commit 2c5c8a9 e o livro 3D
 * de lá exporta OBJ + MTL + imagens em .zip; esta camada não depende dele.)
 */
export default function AnimarLivro3D({layer,time,height}:{layer:Layer;time:number;height:number}){
 const f=bookFace(bookAngle(layer,time)),h=Math.max(40,height*.62),w=h*.68,thick=h*.09;
 const spine=<View style={{width:thick*f.spine,height:h,backgroundColor:'#e9e2cf',borderColor:'#8a7f66',borderWidth:f.spine>.05?StyleSheet.hairlineWidth:0}}/>;
 return <View style={s.row} accessibilityLabel={'Livro 3D '+layer.text}>
  {f.spineSide==='esquerda'&&spine}
  <View style={{width:w,height:h,transform:[{scaleX:f.squash}],borderRadius:3,overflow:'hidden',backgroundColor:'#2c2c2c'}}>
   {f.face==='frente'&&layer.image?<Image source={{uri:layer.image}} style={StyleSheet.absoluteFill} resizeMode="cover"/>:<View style={[StyleSheet.absoluteFill,s.back]}><Text style={s.title} numberOfLines={4}>{layer.text}</Text></View>}
   <View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:'#000',opacity:f.shade}]}/>
  </View>
  {f.spineSide==='direita'&&spine}
 </View>;
}
const s=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',justifyContent:'center'},back:{backgroundColor:'#3a2f25',alignItems:'center',justifyContent:'center',padding:8},title:{color:'#f4ead2',fontSize:14,textAlign:'center',fontWeight:'700'}});
