// Desenha os textos animados por cima da página (editor do Criar meu PDF Animado e leitor).
// Recomeça a cada `visita` (abrir a página, tocar "Ver texto animado"); para sozinho no fim, com o texto parado e legível.
import React,{useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,StyleSheet,Text,View} from 'react-native';
import {fimDosTextos,fracaoTamanhoTexto,textoAnimadoQuadro,type TextoAnimado} from './textoAnimado';
export default function TextoAnimadoSobre({itens,visita}:{itens:TextoAnimado[];visita:string}){
 const [ms,setMs]=useState(0),[largura,setLargura]=useState(0),[altura,setAltura]=useState(0),reduzido=useRef(false);
 useEffect(()=>{let vivo=true;void AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(vivo)reduzido.current=v}).catch(()=>{});return()=>{vivo=false}},[]);
 const fim=fimDosTextos(itens);
 useEffect(()=>{setMs(0);if(!itens.length)return;const inicio=Date.now();const relogio=setInterval(()=>{const agora=Date.now()-inicio;setMs(agora);if(agora>=fim+50)clearInterval(relogio)},30);return()=>clearInterval(relogio)},[visita,fim,itens.length]);
 if(!itens.length)return null;
 return <View pointerEvents="none" style={s.root} onLayout={e=>{setLargura(e.nativeEvent.layout.width);setAltura(e.nativeEvent.layout.height)}}>
  {largura>0&&itens.map((item,i)=>{const q=textoAnimadoQuadro(item,ms,reduzido.current),fonte=Math.max(9,largura*fracaoTamanhoTexto[item.size]);
   // Vários textos no mesmo lugar: empilham (o de baixo sobe na base) em vez de ficarem um em cima do outro.
   const antes=itens.slice(0,i).filter(x=>x.position===item.position).length,degrau=antes*fonte*1.35;
   const topo=item.position==='topo'?altura*.08+degrau:item.position==='base'?altura*.8-degrau:altura*.42+degrau;
   return <Text key={item.id} accessibilityLabel={item.text} style={[s.texto,{top:topo,fontSize:fonte,lineHeight:fonte*1.2,color:item.color,opacity:q.opacity,
    textShadowColor:item.color==='#ffffff'||item.color==='#f2c14e'?'rgba(0,0,0,.65)':'rgba(255,255,255,.7)',
    transform:[{translateX:q.x*largura},{translateY:q.y*largura},{scale:q.scale}]}]}>{q.letras>=item.text.length?item.text:item.text.slice(0,q.letras)}</Text>})}
 </View>;
}
const s=StyleSheet.create({root:{position:"absolute",top:0,right:0,bottom:0,left:0,overflow:'hidden'},texto:{position:'absolute',left:'6%',right:'6%',textAlign:'center',fontWeight:'800',textShadowRadius:6,textShadowOffset:{width:0,height:1}}});
