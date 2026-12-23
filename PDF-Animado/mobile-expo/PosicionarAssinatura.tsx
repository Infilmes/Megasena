// Coloca a assinatura sobre a página aberta: a pessoa arrasta com o dedo e ajusta o tamanho.
// Fica por cima do leitor (mesma área do PDF, página encaixada inteira), então o lugar na tela é o lugar no papel.
import React,{useRef,useState} from 'react';
import {PanResponder,Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import {caminhoSuave,caixaDosTracos,proporcao,limitarLugar,type Lugar,type Traco} from './documentoPdf';

/** Retângulo da página dentro da área (encaixe "página inteira", centralizada). */
export function retanguloPagina(area:{w:number;h:number},aspecto:number){
 const w=Math.min(area.w,area.h/aspecto),h=w*aspecto;return {x:(area.w-w)/2,y:(area.h-h)/2,w,h};
}

type Props={tracos:Traco[];area:{w:number;h:number};aspecto:number;pagina:number;onLugar:(l:Lugar)=>void;lugar:Lugar};
export default function PosicionarAssinatura({tracos,area,aspecto,pagina,lugar,onLugar}:Props){
 const r=retanguloPagina(area,aspecto),prop=proporcao(tracos);
 const altFracao=(l:Lugar)=>l.largura*r.w*prop/r.h;
 const inicio=useRef(lugar),atual=useRef(lugar);atual.current=lugar;
 const pan=useRef(PanResponder.create({onStartShouldSetPanResponder:()=>true,onMoveShouldSetPanResponder:()=>true,onPanResponderTerminationRequest:()=>false,
  onPanResponderGrant:()=>{inicio.current=atual.current},
  onPanResponderMove:(_e,g)=>{const l=inicio.current;onLugar(limitarLugar({...l,x:l.x+g.dx/r.w,y:l.y+g.dy/r.h},altFracao(l)))}})).current;
 const c=caixaDosTracos(tracos)!,bw=lugar.largura*r.w,bh=bw*prop;
 return <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
  <View pointerEvents="none" style={[s.pagina,{left:r.x,top:r.y,width:r.w,height:r.h}]}/>
  <View testID="assinatura-posicao" accessible accessibilityLabel={'Assinatura na página '+(pagina+1)+'. Arraste para mudar o lugar.'} {...pan.panHandlers}
   style={[s.caixa,{left:r.x+lugar.x*r.w,top:r.y+lugar.y*r.h,width:bw,height:Math.max(bh,18)}]}>
   <Svg width={bw} height={bh} viewBox={c.x+' '+c.y+' '+c.w+' '+c.h} pointerEvents="none"><Path d={caminhoSuave(tracos)} stroke="#0d1a59" strokeWidth={Math.max(1.5,c.w/110)} fill="none" strokeLinecap="round" strokeLinejoin="round"/></Svg>
  </View>
 </View>;
}
export function BotoesTamanho({lugar,onLugar,alturaFracao}:{lugar:Lugar;onLugar:(l:Lugar)=>void;alturaFracao:(l:Lugar)=>number}){
 const muda=(f:number)=>{const l={...lugar,largura:lugar.largura*f};onLugar(limitarLugar(l,alturaFracao(l)))};
 const b=(t:string,a:()=>void,id:string)=><Pressable testID={id} accessibilityRole="button" accessibilityLabel={t} onPress={a} style={s.botao}><Text style={s.botaoTexto}>{t}</Text></Pressable>;
 return <>{b('Assinatura menor',()=>muda(0.85),'assinatura-menor')}{b('Assinatura maior',()=>muda(1.18),'assinatura-maior')}</>;
}
const s=StyleSheet.create({pagina:{position:'absolute',borderWidth:1,borderColor:'rgba(22,100,94,0.45)'},caixa:{position:'absolute',borderWidth:1.5,borderStyle:'dashed',borderColor:'#007c83',backgroundColor:'rgba(255,255,255,0.15)',justifyContent:'center'},
 botao:{backgroundColor:'#007c83',padding:12,borderRadius:14},botaoTexto:{color:'white',fontSize:15,fontWeight:'600'}});
