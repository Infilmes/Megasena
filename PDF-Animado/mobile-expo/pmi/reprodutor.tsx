// PMI: peças só do "Reprodutor de áudio e vídeo".
import React,{useState,type ReactNode} from 'react';
import {Pressable,StyleSheet,View,type StyleProp,type ViewStyle} from 'react-native';
import {Image as NativeImage} from 'expo-image';
import Svg,{Circle} from 'react-native-svg';
import {Deslizante,Icone,T,cor,estiloVidro,fundos,por,usePmi,type NomeIcone} from './kit';

/** Botão com texto visível próprio e nome falado próprio; `espelhar` vira o ícone (voltar 10 s); `emPe` põe o ícone em cima (celular estreito). */
export function Acao({nome,texto,icone,onPress,teal=false,aberto,desligado=false,testID,espelhar=false,emPe=false,style}:{emPe?:boolean;nome:string;texto?:string;icone?:NomeIcone;onPress:()=>void;teal?:boolean;aberto?:boolean;desligado?:boolean;testID?:string;espelhar?:boolean;style?:StyleProp<ViewStyle>}){
 const m=usePmi(),c=teal?'#fff':cor.tinta;
 return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={nome} accessibilityState={{disabled:desligado,selected:teal,expanded:aberto}} disabled={desligado} onPress={onPress} style={({pressed})=>[estiloVidro,{minHeight:m.d(por(m,42,43,52)),borderRadius:m.d(por(m,14,14,18)),paddingHorizontal:m.d(por(m,9,12,16)),paddingVertical:m.d(6),flexDirection:'row',alignItems:'center',justifyContent:'center',gap:m.d(por(m,7,8,9))} as ViewStyle,emPe&&{flexDirection:'column',paddingHorizontal:m.d(3),gap:m.d(3)},teal&&{backgroundColor:cor.teal,backgroundImage:fundos.teal,borderColor:'#7ff0ec'} as ViewStyle,aberto&&{borderColor:cor.teal,backgroundImage:fundos.selecionado} as ViewStyle,style,pressed&&{opacity:.72},desligado&&{opacity:.42}]}>
  {icone&&<View style={espelhar?{transform:[{scaleX:-1}]}:null}><Icone nome={icone} t={m.d(por(m,18,18,21))} cor={c}/></View>}<T tam={por(m,12,12.5,16)} peso="700" c={c} style={{textAlign:'center',flexShrink:1}}>{texto??nome}</T></Pressable>}

/** Barra de tempo: enquanto arrasta mostra o ponto escolhido; a mídia só pula ao soltar. */
export function Progresso({tempo,duracao,formatar,onIr,desligado,rotulo,testID}:{tempo:number;duracao:number;formatar:(s:number)=>string;onIr:(s:number)=>void;desligado:boolean;rotulo:string;testID?:string}){
 const m=usePmi(),[vivo,setVivo]=useState<number|null>(null),t=vivo===null?tempo:vivo*duracao,tam=por(m,12.5,12,14);
 return <View style={{flexDirection:'row',alignItems:'center',gap:m.d(10)}}><T testID={testID&&testID+'-tempo'} tam={tam} peso="700">{formatar(t)}</T><Deslizante testID={testID} rotulo={rotulo} desligado={desligado} valor={duracao>0?t/duracao:0} onMudar={setVivo} onSoltar={v=>{setVivo(null);onIr(v*duracao)}}/><T tam={tam} peso="700">{formatar(duracao)}</T></View>}

export function Gaveta({children}:{children?:ReactNode}){const m=usePmi();return <View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:m.d(8),padding:m.d(10),borderRadius:m.d(16),backgroundColor:'rgba(255,255,255,0.55)',borderWidth:1,borderColor:'#fff'}}>{children}</View>}

export type LinhaMidia={titulo:string;detalhe:string;duracao:string;nome:string;testID:string;audio:boolean;arte:any;atual:boolean;desligado:boolean;aberta:boolean;onAbrir:()=>void;onOpcoes:()=>void;opcoes?:ReactNode};
export function ItemMidia({titulo,detalhe,duracao,nome,testID,audio,arte,atual,desligado,aberta,onAbrir,onOpcoes,opcoes}:LinhaMidia){
 const m=usePmi(),l=m.d(por(m,58,50,84)),h=m.d(por(m,50,50,51)),t=m.d(20);
 return <View style={[estiloVidro,{borderRadius:m.d(por(m,14,13,14)),padding:m.d(por(m,10,9,12)),gap:m.d(9)},atual&&{backgroundColor:'#c3f3f1',backgroundImage:fundos.selecionado}] as ViewStyle[]}><View style={{flexDirection:'row',alignItems:'center',gap:m.d(4)}}>
  <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={nome} accessibilityState={{disabled:desligado,selected:atual}} disabled={desligado} onPress={onAbrir} style={({pressed})=>[{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:m.d(por(m,11,9,11))},pressed&&{opacity:.7}]}>
   <View style={{width:l,height:h,borderRadius:m.d(10),overflow:'hidden',alignItems:'center',justifyContent:'center',backgroundColor:cor.escuro,backgroundImage:fundos.palco} as ViewStyle}>{arte?<NativeImage source={arte} contentFit="cover" style={StyleSheet.absoluteFill}/>:<Icone nome={audio?'onda':'video'} t={m.d(22)} cor="#aef3f1"/>}</View>
   <View style={{flex:1,minWidth:0}}><T tam={por(m,13,12.5,17)} peso="700">{titulo}</T><T tam={por(m,12.5,12.5,16)} c={cor.apoio} style={{marginTop:m.d(2)}}>{detalhe}</T></View>{!!duracao&&<T tam={por(m,12.5,12,14)} c={cor.apoio}>{duracao}</T>}</Pressable>
  <Pressable accessibilityRole="button" accessibilityLabel={aberta?'Fechar opções':'Opções'} accessibilityState={{disabled:desligado,expanded:aberta}} disabled={desligado} onPress={onOpcoes} hitSlop={6} style={({pressed})=>[{width:m.d(34),height:m.d(40),alignItems:'center',justifyContent:'center',borderRadius:m.d(12)},aberta&&{backgroundColor:'rgba(0,145,153,0.16)'},pressed&&{opacity:.6}]}><Svg width={t} height={t} viewBox="0 0 24 24">{[5,12,19].map(y=><Circle key={y} cx={12} cy={y} r={2} fill={cor.tinta}/>)}</Svg></Pressable></View>
  {aberta&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:m.d(7)}}>{opcoes}</View>}</View>}
