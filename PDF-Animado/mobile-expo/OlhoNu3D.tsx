import React,{useEffect,useMemo,useRef,useState} from 'react';
import {View,Text,Pressable,StyleSheet,Animated,PanResponder,ActivityIndicator,useWindowDimensions,AccessibilityInfo,ScrollView} from 'react-native';
import {DeviceMotion} from 'expo-sensors';
import {entradaAutomatica,poseCamada,entradaGiroscopio,MOVIMENTOS,nomeMovimento,type Movimento} from './olhoNu';
import {prepararCamadas,type CamadasProntas} from './olhoNuCamadas';
import {calcularProfundidade} from './profundidadeModelo';
import {escolherImagem} from './galeria';
import {palette} from './ApprovedGlass';
import type {Timeline} from './timelineModel';

/** Camada pronta para o Animar e o PDF Animado: foto + mapa (PNG cinza) com movimento automático. */
export function linhaDoTempoOlhoNu(foto:string,mapa:string,motion:Movimento,amount=1,duracao=6000):Timeline{
 return {duration:duracao,layers:[{id:'olhonu-'+Date.now().toString(36),name:'3D a olho nu',text:'',image:foto,kind:'depth3d',depth3d:{amount,motion,map:mapa},visible:true,start:0,end:duracao,tracks:{}}]};
}

/**
 * "3D a olho nu": a foto se mexe em profundidade. Mexa o celular (giroscópio), arraste com o dedo,
 * ou deixe a animação automática. Tudo calculado no aparelho, sem internet depois de instalar o modelo.
 */
export default function OlhoNu3D({onBack,onPDF}:{onBack:()=>void;onPDF?:(t:Timeline)=>void}){
 const [foto,setFoto]=useState<string|null>(null),[mapa,setMapa]=useState<string|null>(null),[cam,setCam]=useState<CamadasProntas|null>(null);
 const [busy,setBusy]=useState(false),[progresso,setProgresso]=useState(0),[status,setStatus]=useState('Escolha uma foto. A profundidade é calculada no próprio celular.');
 const [mov,setMov]=useState<Movimento>('orbita'),[giro,setGiro]=useState(true),[auto,setAuto]=useState(true),[forca,setForca]=useState(1);
 const {width:W,height:H}=useWindowDimensions();
 const caixa=useMemo(()=>{if(!cam)return {w:0,h:0};const maxW=W-24,maxH=H*.58,r=cam.width/cam.height;return maxW/maxH>r?{w:maxH*r,h:maxH}:{w:maxW,h:maxW/r}},[cam,W,H]);
 const valores=useMemo(()=>cam?cam.camadas.map(()=>({x:new Animated.Value(0),y:new Animated.Value(0),s:new Animated.Value(1)})):[],[cam]);
 const dedo=useRef({x:0,y:0,ativo:false}),sensor=useRef({x:0,y:0}),repouso=useRef<number|null>(null);
 const pan=useMemo(()=>PanResponder.create({onStartShouldSetPanResponder:()=>true,onMoveShouldSetPanResponder:()=>true,
  onPanResponderGrant:()=>{dedo.current.ativo=true},onPanResponderMove:(_,g)=>{dedo.current.x=Math.max(-1,Math.min(1,g.dx/(caixa.w*.4||1)));dedo.current.y=Math.max(-1,Math.min(1,g.dy/(caixa.h*.4||1)))},
  onPanResponderRelease:()=>{dedo.current={x:0,y:0,ativo:false}},onPanResponderTerminate:()=>{dedo.current={x:0,y:0,ativo:false}}}),[caixa]);
 // giroscópio (DeviceMotion: rotação beta/gamma em radianos); a primeira leitura vira a posição de repouso
 useEffect(()=>{if(!cam||!giro)return;let sub:{remove:()=>void}|null=null,vivo=true;
  DeviceMotion.isAvailableAsync().then(ok=>{if(!ok||!vivo){if(vivo&&!ok)setStatus('Este aparelho não tem sensor de movimento: use o dedo ou a animação automática.');return}
   DeviceMotion.setUpdateInterval(16);sub=DeviceMotion.addListener(m=>{const r=m.rotation;if(!r)return;if(repouso.current===null)repouso.current=r.beta;const e=entradaGiroscopio(r.beta,r.gamma,repouso.current);sensor.current.x+=(e.x-sensor.current.x)*.25;sensor.current.y+=(e.y-sensor.current.y)*.25})}).catch(()=>{});
  return()=>{vivo=false;sub?.remove();sensor.current={x:0,y:0};repouso.current=null}},[cam,giro]);
 // laço de desenho: soma automática + giroscópio + dedo e aplica a pose de cada camada
 useEffect(()=>{if(!cam)return;let quadro=0,vivo=true;const t0=Date.now();let reduzido=false;AccessibilityInfo.isReduceMotionEnabled().then(v=>{reduzido=v}).catch(()=>{});
  const passo=()=>{if(!vivo)return;const a=auto&&!dedo.current.ativo&&!reduzido?entradaAutomatica(mov,Date.now()-t0):{x:0,y:0,avanco:0};
   const e={x:dedo.current.ativo?dedo.current.x:a.x*(giro?.5:1)+(giro?sensor.current.x:0),y:dedo.current.ativo?dedo.current.y:a.y*(giro?.5:1)+(giro?sensor.current.y:0),avanco:a.avanco};
   cam.camadas.forEach((c,i)=>{const p=poseCamada(c.z,e,forca);valores[i].x.setValue(p.dx*caixa.w);valores[i].y.setValue(p.dy*caixa.h);valores[i].s.setValue(p.escala)});
   quadro=requestAnimationFrame(passo)};
  quadro=requestAnimationFrame(passo);return()=>{vivo=false;cancelAnimationFrame(quadro)}},[cam,valores,mov,auto,giro,forca,caixa]);
 async function escolher(){if(busy)return;setBusy(true);setCam(null);try{
  const r=await escolherImagem({type:['image/jpeg','image/png']});if(r.canceled||!r.assets?.length)return;const uri=r.assets[0].uri;
  const p=await calcularProfundidade(uri,(f,t)=>{setProgresso(f);setStatus(t)});
  setStatus('Montando as camadas de profundidade…');const c=await prepararCamadas(uri,p.mapaPngUri);
  setFoto(uri);setMapa(p.mapaPngUri);setCam(c);setStatus(`Pronto (profundidade em ${(p.ms/1000).toFixed(1)} s). Mexa o celular ou arraste a foto.`)
 }catch(e){setStatus(e instanceof Error?e.message:String(e))}finally{setBusy(false);setProgresso(0)}}
 const botao=(rotulo:string,fn:()=>void,ativo=false,desligado=false)=><Pressable accessibilityRole="button" accessibilityState={{selected:ativo,disabled:desligado}} disabled={desligado} onPress={fn} style={[s.botao,ativo&&s.ativo,desligado&&{opacity:.4}]}><Text style={[s.texto,ativo&&{color:'#fff'}]}>{rotulo}</Text></Pressable>;
 return <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" style={s.raiz} contentContainerStyle={s.corpo}>
  <View style={s.linha}>{botao('Voltar',onBack,false,busy)}<Text accessibilityRole="header" style={s.titulo}>3D a olho nu</Text></View>
  {cam?<View {...pan.panHandlers} accessibilityLabel="Foto em 3D. Arraste para mover." style={{width:caixa.w,height:caixa.h,overflow:'hidden',borderRadius:14,alignSelf:'center',backgroundColor:'#000'}}>
   {cam.camadas.map((c,i)=><Animated.Image key={c.uri} source={{uri:c.uri}} resizeMode="stretch" style={[StyleSheet.absoluteFill,{transform:[{translateX:valores[i].x},{translateY:valores[i].y},{scale:valores[i].s}]}]}/>)}
  </View>:<View style={[s.vazio,{height:H*.4}]}>{busy?<ActivityIndicator color="#33d6ba" size="large"/>:<Text style={s.texto}>Nenhuma foto ainda.</Text>}</View>}
  {busy&&progresso>0&&<View style={s.barra}><View style={[s.preenche,{width:`${Math.round(progresso*100)}%`}]}/></View>}
  <Text accessibilityLiveRegion="polite" style={s.texto}>{status}</Text>
  {botao('Escolher foto (galeria ou arquivos)',()=>void escolher(),false,busy)}
  <Text style={s.sub}>Movimento automático</Text>
  <View style={s.linha}>{MOVIMENTOS.map(m=><React.Fragment key={m}>{botao(nomeMovimento[m],()=>setMov(m),mov===m,!cam)}</React.Fragment>)}{botao(auto?'Automático: ligado':'Automático: desligado',()=>setAuto(v=>!v),auto,!cam)}</View>
  <View style={s.linha}>{botao(giro?'Giroscópio: ligado':'Giroscópio: desligado',()=>setGiro(v=>!v),giro,!cam)}{botao('Efeito suave',()=>setForca(.6),forca===.6,!cam)}{botao('Efeito normal',()=>setForca(1),forca===1,!cam)}{botao('Efeito forte',()=>setForca(1.4),forca===1.4,!cam)}</View>
  {onPDF&&botao('Levar para o PDF Animado (camada animada)',()=>{if(foto&&mapa)onPDF(linhaDoTempoOlhoNu(foto,mapa,mov,forca))},false,!cam||busy)}
  <Text style={s.nota}>Modelo: Depth Anything V2 Small (Apache-2.0), baixado uma vez (27 MB) e conferido por SHA-256.</Text>
 </ScrollView>;
}
const s=StyleSheet.create({raiz:{flex:1,backgroundColor:palette.background},corpo:{padding:12,gap:10,paddingBottom:40},linha:{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'center'},titulo:{color:palette.ink,fontSize:24,fontWeight:'800'},sub:{color:palette.ink,fontSize:16,fontWeight:'700'},texto:{color:palette.ink,fontSize:14},nota:{color:palette.ink,fontSize:12,opacity:.75},
 botao:{backgroundColor:palette.panel,paddingVertical:10,paddingHorizontal:12,borderRadius:14},ativo:{backgroundColor:palette.active,borderColor:'#33d6ba',borderWidth:2},vazio:{alignItems:'center',justifyContent:'center',borderRadius:14,backgroundColor:palette.panel},
 barra:{height:8,borderRadius:4,backgroundColor:palette.panel,overflow:'hidden'},preenche:{height:8,backgroundColor:'#33d6ba'}});
