// Peças só da tela Ilustrar: miniaturas vetoriais dos seis estilos, folha por cima da tela e barra de progresso.
import React from 'react';
import {Modal,ScrollView,View,type ViewStyle} from 'react-native';
import Svg,{Circle,Path} from 'react-native-svg';
import {Icone,T,Vidro,por,usePmi,type NomeIcone} from './kit';
const ARTES:Record<string,{icone:NomeIcone;fundo:string}>={
 'Realista':{icone:'pessoa',fundo:'#0b5f7c 0%, #0a3b52 100%'},'Cinemático':{icone:'video',fundo:'#3f5b93 0%, #1d2c4d 100%'},'3D':{icone:'cubo',fundo:'#0f7478 0%, #0b3a45 100%'},
 'Ilustração':{icone:'lapis',fundo:'#5c4590 0%, #241f45 100%'},'Arte Digital':{icone:'brilho',fundo:'#73537f 0%, #26243f 100%'},'Aquarela':{icone:'imagem',fundo:'#437a75 0%, #1c3440 100%'}};
export function ArteEstilo({nome}:{nome:string}){const m=usePmi(),a=ARTES[nome]??ARTES['Ilustração'];
 return <View style={{width:'100%',aspectRatio:1.3,borderRadius:m.d(10),overflow:'hidden',backgroundColor:'#0b4a5e',backgroundImage:'radial-gradient(circle at 32% 22%, rgba(110,224,226,0.95) 0%, rgba(80,190,200,0.35) 38%, rgba(20,80,100,0) 66%), linear-gradient(140deg, '+a.fundo+')',alignItems:'center',justifyContent:'center'} as ViewStyle}>
  <View pointerEvents="none" style={{position:'absolute',left:0,right:0,top:0,bottom:0}}><Svg width="100%" height="100%" viewBox="0 0 130 100" preserveAspectRatio="none"><Circle cx={65} cy={50} r={33} stroke="rgba(180,245,245,0.5)" strokeWidth={1.2} fill="none"/><Path d="M10 82 Q65 58 120 82" stroke="rgba(160,240,240,0.6)" strokeWidth={1.4} fill="none"/></Svg></View>
  <Icone nome={a.icone} t={m.d(por(m,42,42,46))} cor="#d3fffc" traco={1.6}/></View>}
/** Folha centralizada (estilos, baixar motor, progresso). Rola quando não cabe. */
export function Folha({visivel,titulo,onFechar,children,largura=480}:{visivel:boolean;titulo:string;onFechar:()=>void;children:React.ReactNode;largura?:number}){const m=usePmi();
 return <Modal visible={visivel} transparent animationType="fade" onRequestClose={onFechar}><View style={{flex:1,backgroundColor:'rgba(4,32,46,0.45)',alignItems:'center',justifyContent:'center',padding:18}}><View accessibilityViewIsModal style={{width:'100%',maxWidth:m.d(largura),maxHeight:'92%'}}><Vidro raio={22} style={{maxHeight:'100%',overflow:'hidden'}}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:m.d(20),gap:m.d(13)}}><T accessibilityRole="header" tam={19} peso="800">{titulo}</T>{children}</ScrollView></Vidro></View></View></Modal>}
export function Progresso({fracao}:{fracao:number}){const m=usePmi(),v=Math.round(Math.min(1,Math.max(0,fracao))*100);return <View accessible accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:v}} style={{height:m.d(12),borderRadius:m.d(6),backgroundColor:'#c4dfe7',overflow:'hidden'}}><View style={{width:`${v}%`,height:'100%',backgroundColor:'#0ab3b9',backgroundImage:'linear-gradient(90deg, #0597a2, #3fe0dc)'} as ViewStyle}/></View>}
