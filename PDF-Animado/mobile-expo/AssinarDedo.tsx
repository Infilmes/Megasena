// Assinar com o dedo: demonstração animada + área de assinatura que acompanha o dedo com curva suave.
// O traço é guardado ponto a ponto (sem retas entre amostras) e desenhado com a mesma curva que vai para o PDF.
import React,{useEffect,useRef,useState} from 'react';
import {Animated,Easing,Modal,PanResponder,Pressable,SafeAreaView,StyleSheet,Text,View,AccessibilityInfo,useWindowDimensions,type LayoutChangeEvent} from 'react-native';
import Svg,{Path,Line} from 'react-native-svg';
import {File,Paths} from 'expo-file-system';
import {caminhoSuave,assinaturaValida,ASSINATURA_EXEMPLO,type Traco} from './documentoPdf';

const AnimatedPath=Animated.createAnimatedComponent(Path);
const TINTA='#0d1a59';
const arquivoSalvo=()=>new File(Paths.document,'assinatura-pessoal.json');

export function lerAssinaturaSalva():Traco[]|null{
 try{const f=arquivoSalvo();if(!f.exists)return null;const v=JSON.parse(f.textSync());return Array.isArray(v)&&assinaturaValida(v)?v:null}catch{return null}
}
export function salvarAssinatura(t:Traco[]){const f=arquivoSalvo();if(!f.exists)f.create();f.writeSync(JSON.stringify(t))}

/** Demonstração: uma assinatura de exemplo se desenha sozinha, mostrando o que fazer. */
function Demonstracao({compacta=false}:{compacta?:boolean}){
 const prog=useRef(new Animated.Value(0)).current,[reduzido,setReduzido]=useState(false);
 useEffect(()=>{void AccessibilityInfo.isReduceMotionEnabled().then(setReduzido)},[]);
 useEffect(()=>{if(reduzido){prog.setValue(1);return}
  const a=Animated.loop(Animated.sequence([Animated.timing(prog,{toValue:1,duration:2600,easing:Easing.inOut(Easing.quad),useNativeDriver:false}),Animated.delay(900),Animated.timing(prog,{toValue:0,duration:0,useNativeDriver:false})]));a.start();return()=>a.stop()},[reduzido]);
 const d=caminhoSuave(ASSINATURA_EXEMPLO),L=900;
 return <View style={[s.demo,compacta&&{height:80}]} accessible accessibilityLabel="Demonstração: uma assinatura sendo feita com o dedo">
  <Svg width="100%" height="100%" viewBox="0 0 270 110"><Line x1={10} y1={98} x2={260} y2={98} stroke="#c9d3df" strokeWidth={1}/>
   <AnimatedPath d={d} stroke={TINTA} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={[L,L]} strokeDashoffset={prog.interpolate({inputRange:[0,1],outputRange:[L,0]})}/></Svg>
 </View>;
}

type Props={visivel:boolean;onFechar:()=>void;onPronto:(t:Traco[])=>void};
export default function AssinarDedo({visivel,onFechar,onPronto}:Props){
 const [tracos,setTracos]=useState<Traco[]>([]),[atual,setAtual]=useState<Traco|null>(null),[guardar,setGuardar]=useState(true),[aviso,setAviso]=useState('');
 const vivo=useRef<Traco|null>(null),salva=visivel?lerAssinaturaSalva():null;
 const [tam,setTam]=useState({w:300,h:200});
 useEffect(()=>{if(visivel){setTracos([]);setAtual(null);setAviso('')}},[visivel]);
 // Origem da área fixada no toque inicial: os pontos seguintes usam pageX/pageY, que não pulam quando o dedo passa por cima de outro elemento.
 const origem=useRef({x:0,y:0});
 type Ev={nativeEvent:{locationX:number;locationY:number;pageX:number;pageY:number}};
 const inicio=(e:Ev)=>{origem.current={x:e.nativeEvent.pageX-e.nativeEvent.locationX,y:e.nativeEvent.pageY-e.nativeEvent.locationY};return {x:e.nativeEvent.locationX,y:e.nativeEvent.locationY}};
 const ponto=(e:Ev)=>({x:e.nativeEvent.pageX-origem.current.x,y:e.nativeEvent.pageY-origem.current.y});
 const pan=useRef(PanResponder.create({
  onStartShouldSetPanResponder:()=>true,onMoveShouldSetPanResponder:()=>true,onPanResponderTerminationRequest:()=>false,onShouldBlockNativeResponder:()=>true,
  onPanResponderGrant:e=>{vivo.current=[inicio(e)];setAtual([...vivo.current])},
  onPanResponderMove:e=>{if(!vivo.current)return;vivo.current.push(ponto(e));setAtual([...vivo.current])},
  onPanResponderRelease:()=>{const t=vivo.current;vivo.current=null;setAtual(null);if(t?.length)setTracos(v=>[...v,t])},
  onPanResponderTerminate:()=>{const t=vivo.current;vivo.current=null;setAtual(null);if(t?.length)setTracos(v=>[...v,t])},
 })).current;
 const todos=atual?[...tracos,atual]:tracos,espessura=Math.max(2.5,Math.min(4,tam.w/110));
 function continuar(t=tracos){if(!assinaturaValida(t)){setAviso('Faça a sua assinatura no espaço em branco.');return}
  try{if(guardar)salvarAssinatura(t)}catch{/* guardar é opcional */}onPronto(t)}
 const {height:altura}=useWindowDimensions(),compacta=altura<720;
 const botao=(rotulo:string,acao:()=>void,id:string,desligado=false,forte=false)=><Pressable testID={id} accessibilityRole="button" accessibilityLabel={rotulo} disabled={desligado} onPress={acao} style={[s.botao,forte&&s.botaoForte,desligado&&{opacity:0.4}]}><Text style={[s.botaoTexto,forte&&{color:'#fff'}]}>{rotulo}</Text></Pressable>;
 return <Modal visible={visivel} animationType="slide" onRequestClose={onFechar}><SafeAreaView style={s.raiz}>
  <Text accessibilityRole="header" style={s.titulo}>Assinar com o dedo</Text>
  <Text style={s.instrucao}>Utilize o dedo. Assine devagar ou rápido, pequeno ou grande: o traço acompanha o seu dedo.</Text>
  <Demonstracao compacta={compacta}/>
  <View testID="assinatura-area" accessible accessibilityLabel="Espaço para assinar com o dedo" style={s.area} onLayout={(e:LayoutChangeEvent)=>setTam({w:e.nativeEvent.layout.width,h:e.nativeEvent.layout.height})} {...pan.panHandlers}>
   <Svg width={tam.w} height={tam.h} pointerEvents="none"><Line x1={16} y1={tam.h*0.78} x2={tam.w-16} y2={tam.h*0.78} stroke="#c9d3df" strokeWidth={1.2}/>
    <Path d={caminhoSuave(todos)} stroke={TINTA} strokeWidth={espessura} fill="none" strokeLinecap="round" strokeLinejoin="round"/></Svg>
   {!todos.length&&<Text pointerEvents="none" style={s.marca}>Assine aqui</Text>}
  </View>
  {!!aviso&&<Text accessibilityLiveRegion="polite" style={s.aviso}>{aviso}</Text>}
  <View style={s.linha}>{botao('Desfazer',()=>setTracos(v=>v.slice(0,-1)),'assinatura-desfazer',!tracos.length)}{botao('Limpar',()=>setTracos([]),'assinatura-limpar',!tracos.length)}{botao(guardar?'Guardar para a próxima: sim':'Guardar para a próxima: não',()=>setGuardar(v=>!v),'assinatura-guardar')}</View>
  {salva&&<View style={s.linha}>{botao('Usar minha assinatura guardada',()=>onPronto(salva),'assinatura-usar-salva')}</View>}
  {/* Cancelar e Continuar numa linha própria, sempre à vista: em tela baixa (640 dp) a linha dividida com
      "Usar minha assinatura guardada" quebrava e empurrava os dois para fora da tela (run 52113553381, fluxo 09). */}
  <View style={s.linha}>{botao('Cancelar',onFechar,'assinatura-cancelar')}{botao('Continuar',()=>continuar(),'assinatura-continuar',false,true)}</View>
 </SafeAreaView></Modal>;
}
const s=StyleSheet.create({raiz:{flex:1,backgroundColor:'#eef3f7',padding:18,gap:12},titulo:{fontSize:26,fontWeight:'800',color:'#0b3b3a'},instrucao:{fontSize:17,color:'#1d2b3a'},
 demo:{height:110,backgroundColor:'#fff',borderRadius:16,paddingHorizontal:10},area:{flex:1,minHeight:120,backgroundColor:'#fff',borderRadius:18,borderWidth:1.5,borderColor:'#007c83',overflow:'hidden'},
 marca:{position:'absolute',left:20,bottom:'26%',fontSize:18,color:'#9aa8b6'},aviso:{fontSize:16,color:'#8a1c1c',fontWeight:'600'},linha:{flexDirection:'row',flexWrap:'wrap',gap:10},
 botao:{paddingVertical:12,paddingHorizontal:14,borderRadius:14,backgroundColor:'#dfe9ef'},botaoForte:{backgroundColor:'#007c83'},botaoTexto:{fontSize:16,fontWeight:'700',color:'#0b3b3a'}});
