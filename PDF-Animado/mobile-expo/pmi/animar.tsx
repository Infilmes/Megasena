// Peças só da tela Animar: botão com nome de acessibilidade próprio, régua com valores reais, campo numérico e gráfico da curva.
import {sombrear} from './sombra';
import React,{useEffect,useRef,useState} from 'react';
import {PanResponder,Pressable,TextInput,View,type StyleProp,type ViewStyle} from 'react-native';
import Svg,{Circle,Defs,Line,LinearGradient,Path,Rect,Stop} from 'react-native-svg';
import {Deslizante,Icone,T,cor,fundos,por,usePmi,type NomeIcone} from './kit';
import {controles,moverPonto,pontoPerto} from './curva';
import type {Curve,Easing} from '../timelineModel';

export type PropsBt={rotulo?:string;a11y?:string;icone?:NomeIcone;onPress:()=>void;teal?:boolean;marcado?:boolean;desligado?:boolean;testID?:string;style?:StyleProp<ViewStyle>;pequeno?:boolean;expandido?:boolean};
export function Bt({rotulo,a11y,icone,onPress,teal=false,marcado,desligado=false,testID,style,pequeno=false,expandido}:PropsBt){const m=usePmi();
 return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={a11y??rotulo} accessibilityState={{disabled:desligado,...(marcado===undefined?{}:{selected:marcado}),...(expandido===undefined?{}:{expanded:expandido})}} disabled={desligado} onPress={onPress} style={({pressed})=>[{maxWidth:'100%',minHeight:Math.max(pequeno?34:38,m.d(pequeno?por(m,36,34,38):por(m,43,41,48))),borderRadius:m.d(por(m,14,14,18)),paddingHorizontal:m.d(por(m,8,6,8)),paddingVertical:m.d(5),flexDirection:'row',alignItems:'center',justifyContent:'center',gap:m.d(por(m,8,6,8)),borderWidth:1.2,borderColor:teal?'#7ff0ec':cor.borda,backgroundColor:teal?cor.teal:'#eef9fd',backgroundImage:teal?fundos.teal:fundos.vidro,...sombrear(teal?'0 6px 16px rgba(0,140,150,0.28), inset 0 0 6px rgba(130,250,244,0.55)':'0 4px 12px rgba(44,112,132,0.14), inset 0 1px 5px rgba(255,255,255,0.95)')} as ViewStyle,style,pressed&&{opacity:.72},desligado&&{opacity:.42}]}>
  {icone&&<Icone nome={icone} t={m.d(por(m,18,17,21))} cor={teal?'#fff':cor.tinta}/>}{!!rotulo&&<T tam={pequeno?por(m,11.5,11.5,14):por(m,12.5,12,15)} peso="700" c={teal?'#fff':cor.tinta} style={{textAlign:'center',flexShrink:1}}>{rotulo}</T>}</Pressable>}

export function Linha({children,style}:{children:React.ReactNode;style?:StyleProp<ViewStyle>}){const m=usePmi();return <View style={[{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:m.d(7)},style]}>{children}</View>}
export function Nota({children}:{children:React.ReactNode}){const m=usePmi();return <T tam={por(m,12,12,14.5)} c={cor.apoio}>{children}</T>}

/** Deslizante com valores reais (mínimo, máximo e passo). `onSoltar` grava uma vez só, no fim do gesto. */
export function Regua({rotulo,valor,min,max,passo=0,onMudar,onSoltar,desligado=false,testID}:{rotulo:string;valor:number;min:number;max:number;passo?:number;onMudar?:(v:number)=>void;onSoltar?:(v:number)=>void;desligado?:boolean;testID?:string}){
 const [vivo,setVivo]=useState<number|null>(null),faixa=Math.max(1e-9,max-min);
 const real=(f:number)=>{const v=min+f*faixa;return Math.min(max,Math.max(min,passo?Math.round(v/passo)*passo:v))};
 return <View style={{flexDirection:'row'}}><Deslizante testID={testID} rotulo={rotulo} desligado={desligado} valor={((vivo??valor)-min)/faixa} onMudar={f=>{const v=real(f);if(onSoltar)setVivo(v);onMudar?.(v)}} onSoltar={f=>{setVivo(null);onSoltar?.(real(f))}}/></View>}

/** Campo de número: grava ao confirmar ou sair do campo. Aceita vírgula. */
export function CampoNumero({rotulo,titulo,valor,casas=0,min,max,onGravar,desligado=false,testID}:{rotulo:string;titulo:string;valor:number;casas?:number;min:number;max:number;onGravar:(v:number)=>void;desligado?:boolean;testID?:string}){
 const m=usePmi(),texto=(v:number)=>String(Number(v.toFixed(casas))).replace('.',','),[t,setT]=useState(texto(valor)),foco=useRef(false);
 useEffect(()=>{if(!foco.current)setT(texto(valor))},[valor]);
 const gravar=()=>{foco.current=false;const v=Number(t.trim().replace(',','.'));if(!t.trim()||!Number.isFinite(v)||t.trim()===texto(valor)){setT(texto(valor));return}const n=Math.min(max,Math.max(min,v));setT(texto(n));onGravar(n)};
 return <View style={{gap:m.d(3)}}><T tam={por(m,10.5,10.5,12.5)} peso="700" c={cor.rotulo}>{titulo}</T><TextInput testID={testID} accessibilityLabel={rotulo} editable={!desligado} keyboardType="numbers-and-punctuation" returnKeyType="done" selectTextOnFocus value={t} onFocus={()=>{foco.current=true}} onChangeText={setT} onBlur={gravar} style={{minHeight:Math.max(34,m.d(38)),width:'100%',minWidth:0,borderRadius:m.d(11),backgroundColor:'rgba(255,255,255,0.75)',borderWidth:1,borderColor:'#cfe6ec',paddingHorizontal:m.d(8),paddingVertical:m.d(4),fontSize:m.d(por(m,13.5,13,15.5)),color:cor.tinta,opacity:desligado?.5:1}}/></View>}

/** Gráfico da curva de easing. Os dois pontos brancos se arrastam com dedo, caneta ou mouse. */
export function GraficoCurva({nome,ease,curve,valorEm,onEditar,aoTocar}:{nome:string;ease:Easing;curve?:Curve;valorEm:(x:number)=>number;onEditar:(c:Curve)=>void;aoTocar:(b:boolean)=>void}){
 const m=usePmi(),[w,setW]=useState(260),h=m.d(por(m,140,150,152)),mx=m.d(20),my=m.d(18),cw=Math.max(1,w-2*mx),ch=h-2*my,c=controles(ease,curve);
 const ref=useRef({c,cw,ch,mx,my,onEditar,aoTocar});ref.current={c,cw,ch,mx,my,onEditar,aoTocar};
 const pan=useRef((()=>{let p:0|1|null=null,ini={x:0,y:0};const frac=(x:number,y:number)=>{const r=ref.current;return {x:(x-r.mx)/r.cw,y:1-(y-r.my)/r.ch}};
  const perto=(e:any)=>{const r=ref.current,f=frac(e.nativeEvent.locationX,e.nativeEvent.locationY);return pontoPerto(r.c,f.x,f.y,30/r.cw,30/r.ch)};
  const fim=()=>{p=null;ref.current.aoTocar(false)};
  return PanResponder.create({onStartShouldSetPanResponder:e=>perto(e)!==null,onMoveShouldSetPanResponder:()=>false,onPanResponderTerminationRequest:()=>false,
   onPanResponderGrant:e=>{p=perto(e);const r=ref.current;if(p===null)return;ini=p===0?{x:r.c[0],y:r.c[1]}:{x:r.c[2],y:r.c[3]};r.aoTocar(true)},
   onPanResponderMove:(_e,g)=>{const r=ref.current;if(p!==null)r.onEditar(moverPonto(r.c,p,ini.x+g.dx/r.cw,ini.y-g.dy/r.ch))},onPanResponderRelease:fim,onPanResponderTerminate:fim})})()).current;
 const X=(x:number)=>mx+x*cw,Y=(y:number)=>my+(1-y)*ch,pts=Array.from({length:49},(_,i)=>{const x=i/48;return X(x).toFixed(1)+' '+Y(Math.min(1,Math.max(0,valorEm(x)))).toFixed(1)}).join(' L'),g=cor.teal;
 return <View testID="animar-curva-grafico" accessible accessibilityLabel={'Gráfico da curva '+nome+'. Arraste os dois pontos para mudar.'} onLayout={e=>setW(Math.max(40,e.nativeEvent.layout.width))} {...pan.panHandlers} style={{height:h,borderRadius:m.d(12),overflow:'hidden',backgroundColor:'#e9f8fd',borderWidth:1.2,borderColor:'#fff'}}>
  <Svg width={w} height={h} pointerEvents="none"><Defs><LinearGradient id="pmi-curva" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#35d0d2" stopOpacity={.5}/><Stop offset="1" stopColor="#35d0d2" stopOpacity={.04}/></LinearGradient></Defs><Rect x={0} y={0} width={w} height={h} fill="none"/>
   {Array.from({length:9},(_,i)=><Line key={'v'+i} x1={w*(i+1)/10} x2={w*(i+1)/10} y1={0} y2={h} stroke="#bfe0ea" strokeWidth={1}/>)}{[1,2,3].map(i=><Line key={'h'+i} x1={0} x2={w} y1={h*i/4} y2={h*i/4} stroke="#bfe0ea" strokeWidth={1}/>)}
   <Path d={'M'+pts+' L'+X(1)+' '+h+' L'+X(0)+' '+h+' Z'} fill="url(#pmi-curva)"/><Path d={'M'+pts} stroke="#07b0b8" strokeWidth={m.d(4)} fill="none" strokeLinecap="round" strokeLinejoin="round"/>
   <Line x1={X(0)} y1={Y(0)} x2={X(c[0])} y2={Y(c[1])} stroke={g} strokeWidth={1.3} strokeDasharray="4 3"/><Line x1={X(1)} y1={Y(1)} x2={X(c[2])} y2={Y(c[3])} stroke={g} strokeWidth={1.3} strokeDasharray="4 3"/>
   {[0,1].map(i=><Circle key={i} cx={X(i)} cy={Y(i)} r={m.d(7)} fill={g} stroke="#fff" strokeWidth={m.d(3.5)}/>)}
   {[[c[0],c[1]],[c[2],c[3]]].map(([x,y],i)=><Circle key={'c'+i} cx={X(x)} cy={Y(y)} r={m.d(6.5)} fill="#fff" stroke={g} strokeWidth={2.2}/>)}</Svg></View>}
