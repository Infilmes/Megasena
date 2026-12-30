// PMI — peças comuns em Liquid Glass. Tudo é componente nativo: nada de fotografia de interface.
import {sombrear} from './sombra';
import React,{createContext,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {decidirGesto,type Gesto} from './gestoBarra';
import {Image,Modal,PanResponder,Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions,type ScrollViewProps,type StyleProp,type TextStyle,type ViewStyle} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Svg,{Rect} from 'react-native-svg';
import {fileiras,medidasDe,por,type Medidas} from './formato';
import {Icone,Selo,type NomeIcone} from './icones';
export {Icone,type NomeIcone} from './icones';
export {por,fileiras,type Medidas} from './formato';

export const cor={tinta:'#071a30',teal:'#009199',tealFundo:'#00737b',apoio:'#3b5868',rotulo:'#4d6f82',borda:'#ffffff',tracejado:'#6fb3bd',escuro:'#062b3a'};
export const fundos={
 tela:'radial-gradient(circle at 0% 0%, #fcfeff 0%, rgba(252,254,255,0) 45%), radial-gradient(circle at 90% 15%, #c6eaf1 0%, rgba(198,234,241,0) 45%), radial-gradient(circle at 5% 88%, #bde5e9 0%, rgba(189,229,233,0) 42%), linear-gradient(135deg, #f3f8fe 0%, #d9eef4 52%, #e9fdff 100%)',
 vidro:'linear-gradient(145deg, #ffffff 0%, #eef9fd 48%, #d8eff6 100%)',
 teal:'radial-gradient(circle at 22% 0%, #5ff3ea 0%, rgba(20,190,196,0.85) 28%, rgba(0,165,177,0) 60%), linear-gradient(160deg, #00aab6 0%, #008f98 55%, #00737b 85%, #0a9ca3 100%)',
 destaque:'radial-gradient(circle at 0% 0%, #9afcf6 0%, rgba(60,212,212,0.8) 26%, rgba(0,169,181,0) 58%), linear-gradient(150deg, #00b0bc 0%, #0098a2 55%, #006f77 100%)',
 redondoTeal:'radial-gradient(circle at 30% 18%, #7af4ee 0%, #00a9b4 48%, #006f78 100%)',
 selecionado:'linear-gradient(135deg, #a9f5ef 0%, #86d9e2 100%)',
 palco:'radial-gradient(circle at 35% 30%, #17707d 0%, #0a4656 45%, #042434 100%)',
};
const sombra='0 6px 16px rgba(44,112,132,0.16), inset 0 1px 6px rgba(255,255,255,0.95)';
const sombraTeal='0 6px 16px rgba(0,140,150,0.28), inset 0 0 6px rgba(130,250,244,0.55)';
const Ctx=createContext<Medidas>(medidasDe(430));
export const usePmi=()=>useContext(Ctx);

/** Raiz de toda tela da PMI: fundo, área segura, rolagem vertical e medidas do formato atual. */
export function Tela({children,rodapeFixo,sobre,refRolagem,testID,rolar=true,rolagem}:{children:ReactNode;rolar?:boolean;rolagem?:Pick<ScrollViewProps,'keyboardDismissMode'|'automaticallyAdjustKeyboardInsets'>;rodapeFixo?:ReactNode;sobre?:ReactNode;refRolagem?:React.Ref<any>;testID?:string}){
 const {width}=useWindowDimensions(),inset=useSafeAreaInsets(),util=width-inset.left-inset.right;const m=useMemo(()=>medidasDe(util),[util]);
 return <Ctx.Provider value={m}><View style={[s.raiz,{backgroundImage:fundos.tela} as ViewStyle]}>
  <ScrollView ref={refRolagem} testID={testID} scrollEnabled={rolar} automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" {...rolagem} keyboardShouldPersistTaps="handled" contentContainerStyle={{flexGrow:1,paddingTop:inset.top+m.d(12),paddingBottom:inset.bottom+m.d(24),paddingLeft:inset.left+m.margem,paddingRight:inset.right+m.margem,gap:m.vao}}>{children}</ScrollView>{inset.top>0&&<View pointerEvents="none" style={{position:'absolute',left:0,right:0,top:0,height:inset.top,backgroundColor:'rgba(240,249,253,0.94)'}}/>}{rodapeFixo}{sobre}</View></Ctx.Provider>}

export function T({children,tam=13,peso='400',c=cor.tinta,style,...r}:{children:ReactNode;tam?:number;peso?:TextStyle['fontWeight'];c?:string;style?:StyleProp<TextStyle>;numberOfLines?:number;testID?:string;accessibilityRole?:any;accessibilityLiveRegion?:any}){
 const m=usePmi();return <Text {...r} maxFontSizeMultiplier={1.6} style={[{fontSize:m.d(tam),fontWeight:peso,color:c,letterSpacing:Number(peso)>=700?-.2:0},style]}>{typeof children==='string'?children.replace(/([a-zà-ú]{3})-(?=[a-zà-ú]{4})/gi,'$1-\u200b'):children}</Text>}

export function Marca(){const m=usePmi(),l=m.d(por(m,153,182,216));return <View accessible accessibilityRole="image" accessibilityLabel="PMI — Plataforma Multimodal Integrada" style={{alignItems:'center'}}><Image source={require('../assets/pmi/marca.png')} style={{width:l,height:l*514/936}} resizeMode="contain"/><Text allowFontScaling={false} style={{color:'#000',fontSize:l*.0655,marginTop:l*.022}}>Plataforma Multimodal Integrada</Text></View>}

export function Redondo({icone,rotulo,onPress,teal=false,ponto=false,t,desligado=false,testID}:{icone:NomeIcone;rotulo:string;onPress:()=>void;teal?:boolean;ponto?:boolean;t?:number;desligado?:boolean;testID?:string}){
 const m=usePmi(),l=m.d(t??44);return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={rotulo} accessibilityState={{disabled:desligado}} disabled={desligado} hitSlop={6} onPress={onPress} style={({pressed})=>[{width:l,height:l,borderRadius:l/2,alignItems:'center',justifyContent:'center',borderWidth:1.2,borderColor:teal?'#9df3ef':cor.borda,backgroundColor:teal?cor.teal:'#eef9fd',backgroundImage:teal?fundos.redondoTeal:fundos.vidro,...sombrear(teal?sombraTeal:sombra)} as ViewStyle,pressed&&s.press,desligado&&s.off]}>
  <Icone nome={icone} t={l*.46} cor={teal?'#fff':cor.tinta}/>{ponto&&<View style={{position:'absolute',right:l*.02,top:l*.02,width:l*.22,height:l*.22,borderRadius:l*.11,backgroundColor:'#00b2ba',borderWidth:1.5,borderColor:'#fff'}}/>}</Pressable>}

export function Cabecalho({onVoltar,onMenu,onSino,novos=0,testVoltar,testSino,voltarDesligado=false}:{onVoltar?:()=>void;onMenu?:()=>void;onSino:()=>void;novos?:number;testVoltar?:string;testSino?:string;voltarDesligado?:boolean}){const m=usePmi(),t=por(m,43,43,54);
 return <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>{onVoltar?<Redondo t={t} icone="voltar" rotulo="Voltar" onPress={onVoltar} testID={testVoltar} desligado={voltarDesligado}/>:<Redondo t={t} icone="menu" rotulo="Menu lateral" onPress={onMenu??(()=>{})}/>}<Marca/><Redondo t={t} icone="sino" rotulo={novos?'Notificações, '+novos+' novas':'Notificações'} ponto={novos>0} onPress={onSino} testID={testSino}/></View>}

export function SeloTeal({icone,t}:{icone:NomeIcone;t:number}){return <View style={[{width:t,height:t,borderRadius:t*.26,alignItems:'center',justifyContent:'center',borderWidth:1.2,borderColor:'#7deeee',backgroundColor:cor.teal,backgroundImage:'radial-gradient(circle at 20% 8%, #a8fbf7 0%, rgba(40,196,204,0.8) 30%, rgba(0,160,178,0) 62%), linear-gradient(150deg, #06aebb 0%, #0498a8 55%, #0a7a96 100%)',...sombrear(sombraTeal),transform:[{rotate:'-3deg'}]} as ViewStyle]}><Selo nome={icone} t={t*.6}/></View>}

export function TituloTela({icone,titulo,sub,acoes}:{icone:NomeIcone;titulo:string;sub:string;acoes?:ReactNode}){const m=usePmi();
 return <View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:m.d(12),paddingVertical:m.d(6)}}><SeloTeal icone={icone} t={m.d(por(m,54,72,78))}/><View style={{flex:1,minWidth:m.d(180)}}><T accessibilityRole="header" tam={por(m,25,26,50)} peso="800" style={{letterSpacing:-1}}>{titulo}</T><T tam={por(m,12.5,13,20)} c={cor.apoio} style={{marginTop:m.d(2)}}>{sub}</T></View>{acoes}</View>}

export function Vidro({children,style,raio=14}:{children?:ReactNode;style?:StyleProp<ViewStyle>;raio?:number}){const m=usePmi();return <View style={[{backgroundColor:'#eef9fd',backgroundImage:fundos.vidro,borderWidth:1.2,borderColor:cor.borda,borderRadius:m.d(raio),...sombrear(sombra)} as ViewStyle,style]}>{children}</View>}

/** Cartão de seção: ícone, título e conteúdo. */
export function Secao({icone,titulo,children,style,testID,direita}:{icone:NomeIcone;titulo:string;children?:ReactNode;style?:StyleProp<ViewStyle>;testID?:string;direita?:ReactNode}){const m=usePmi();
 return <View testID={testID} style={style}><Vidro raio={por(m,16,16,24)} style={{padding:m.d(por(m,13,14,26)),gap:m.d(por(m,10,10,12)),flexGrow:1}}><View style={{flexDirection:'row',alignItems:'center',gap:m.d(8)}}><Icone nome={icone} t={m.d(por(m,18,18,20))} cor={cor.teal}/><T accessibilityRole="header" tam={por(m,15,15,24)} peso="700" style={{flex:1,letterSpacing:-.4}}>{titulo}</T>{direita}</View>{children}</Vidro></View>}

export type PropsBotao={rotulo:string;icone?:NomeIcone;onPress:()=>void;teal?:boolean;grande?:boolean;desligado?:boolean;style?:StyleProp<ViewStyle>;testID?:string;aba?:boolean;leve?:boolean;vertical?:boolean;/** Nome lido pelo leitor de tela, quando difere do texto. */nome?:string};
export function Botao({rotulo,icone,onPress,teal=false,grande=false,desligado=false,style,testID,aba=false,leve=false,vertical=false,nome}:PropsBotao){
 // Celular estreito: palavra comprida ao lado do ícone se partia; o ícone sobe quando o botão fica apertado.
 const m=usePmi(),[apertado,setApertado]=useState(false),emPe=vertical||apertado,tam=grande?por(m,15.5,15.5,18):por(m,11.5,12,15),alt=por(m,grande?46:42,40,grande?50:48);
 const palavra=Math.max(...rotulo.split(/[\s-]+/).map(x=>x.length));
 return <Pressable testID={testID} onLayout={e=>{if(!icone||vertical||m.w>=380)return;const livre=e.nativeEvent.layout.width-m.d(16)-m.d(18)-m.d(7)-4;setApertado(livre<palavra*m.d(tam)*.62)}} accessibilityRole={aba?'tab':'button'} accessibilityLabel={nome??rotulo} accessibilityState={{selected:teal,disabled:desligado}} disabled={desligado} onPress={onPress} style={({pressed})=>[{minHeight:m.d(alt),borderRadius:m.d(por(m,14,14,18)),paddingHorizontal:m.d(8),paddingVertical:m.d(6),flexDirection:emPe?'column':'row',alignItems:'center',justifyContent:'center',gap:m.d(emPe?4:7)} as ViewStyle,!leve||teal?{borderWidth:1.2,borderColor:teal?'#7ff0ec':cor.borda,backgroundColor:teal?cor.teal:'#eef9fd',backgroundImage:teal?fundos.teal:fundos.vidro,...sombrear(teal?sombraTeal:sombra)} as ViewStyle:{borderWidth:1.2,borderColor:'transparent'},style,pressed&&s.press,desligado&&s.off]}>
  {icone&&<Icone nome={icone} t={m.d(por(m,18,17,grande?22:20))} cor={teal?'#fff':cor.tinta}/>}<T tam={tam} peso="700" c={teal?'#fff':cor.tinta} style={{textAlign:'center',flexShrink:1}}>{rotulo}</T></Pressable>}

/** Grade de n colunas com larguras iguais; a última fileira pode esticar ou guardar o lugar vazio. */
export function Grade({cols,children,vao,esticar=true}:{cols:number;children:ReactNode;vao?:number;esticar?:boolean}){const m=usePmi(),g=vao??m.d(7),itens=React.Children.toArray(children);
 return <View style={{gap:g}}>{fileiras(itens,cols).map((f,i)=><View key={i} style={{flexDirection:'row',gap:g}}>{f.map((x,j)=><View key={j} style={{flex:1,minWidth:0}}>{React.isValidElement<PropsBotao>(x)&&x.type===Botao?React.cloneElement(x,{style:[x.props.style,{flexGrow:1}]}):x}</View>)}{!esticar&&Array.from({length:cols-f.length},(_,j)=><View key={'v'+j} style={{flex:1}}/>)}</View>)}</View>}

/** Barra de abas em vidro; quebra em fileiras no celular quando não cabe. */
export function Abas<K extends string>({itens,ativa,onMudar,porFileira}:{itens:readonly {id:K;rotulo:string;icone:NomeIcone}[];ativa:K;onMudar:(k:K)=>void;porFileira?:number}){const m=usePmi(),n=m.formato==='celular'?(porFileira??4):itens.length;
 return <View accessibilityRole="tablist"><Vidro raio={por(m,18,18,28)} style={{padding:m.d(7),gap:m.d(5)}}>{fileiras(itens,n).map((f,i)=><View key={i} style={{flexDirection:'row',justifyContent:'center',gap:m.d(5)}}>{f.map(x=><Botao key={x.id} aba leve testID={'aba-'+x.id} rotulo={x.rotulo} icone={x.icone} teal={x.id===ativa} onPress={()=>onMudar(x.id)} style={{flex:1,minWidth:0,paddingHorizontal:m.d(4)}}/>)}</View>)}</Vidro></View>}

/** Seletor (abre a lista em um painel). */
export function Seletor<K extends string|number>({rotulo,valor,opcoes,onMudar,desligado=false,testID,style}:{rotulo?:string;valor:K;opcoes:readonly {id:K;rotulo:string}[];onMudar:(k:K)=>void;desligado?:boolean;testID?:string;style?:StyleProp<ViewStyle>}){
 const m=usePmi(),[aberto,setAberto]=useState(false),atual=opcoes.find(o=>o.id===valor)?.rotulo??'';
 return <View style={[{flexDirection:'row',alignItems:'center',gap:m.d(10)},style]}>{rotulo&&<T tam={por(m,12.5,12.5,17)} peso="700" style={{minWidth:m.d(por(m,72,72,88))}}>{rotulo}</T>}
  <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={(rotulo?rotulo+': ':'')+atual+'. Abrir opções'} disabled={desligado} onPress={()=>setAberto(true)} style={[{flex:1,minHeight:m.d(por(m,38,36,42)),borderRadius:m.d(12),backgroundColor:'rgba(255,255,255,0.62)',borderWidth:1,borderColor:'rgba(255,255,255,0.9)',flexDirection:'row',alignItems:'center',paddingHorizontal:m.d(13)},desligado&&s.off]}><T tam={por(m,12.5,12.5,17)} style={{flex:1}} numberOfLines={1}>{atual}</T><Icone nome="seta" t={m.d(15)} traco={2.4}/></Pressable>
  <Modal visible={aberto} transparent animationType="fade" onRequestClose={()=>setAberto(false)}><Pressable accessible={false} accessibilityLabel="Fechar opções" onPress={()=>setAberto(false)} style={s.veu}><View accessibilityViewIsModal style={[s.lista,{maxWidth:m.d(420)}]}><ScrollView>{opcoes.map(o=><Pressable key={String(o.id)} accessibilityRole="menuitem" accessibilityState={{selected:o.id===valor}} onPress={()=>{setAberto(false);onMudar(o.id)}} style={[s.opcao,o.id===valor&&{backgroundColor:'#c3f3f1'}]}><T tam={15} peso={o.id===valor?'700':'400'}>{o.rotulo}</T></Pressable>)}</ScrollView></View></Pressable></Modal></View>}

/** Controle deslizante de 0 a 1 (dedo, caneta ou mouse). */
export function Deslizante({valor,onMudar,onSoltar,rotulo,style,testID,desligado=false}:{valor:number;onMudar:(v:number)=>void;onSoltar?:(v:number)=>void;rotulo:string;style?:StyleProp<ViewStyle>;testID?:string;desligado?:boolean}){
 const m=usePmi(),larg=useRef(1),ini=useRef(0),v=Math.min(1,Math.max(0,valor||0)),ref=useRef({onMudar,onSoltar,desligado});ref.current={onMudar,onSoltar,desligado};
 const pr=useRef((()=>{const val=(x:number)=>Math.min(1,Math.max(0,x/larg.current));let ult=0,g:Gesto='espera';const mudar=(x:number)=>{ult=val(x);ref.current.onMudar(ult)};
  return PanResponder.create({onStartShouldSetPanResponder:()=>!ref.current.desligado,onMoveShouldSetPanResponder:(_e,k)=>!ref.current.desligado&&Math.abs(k.dx)>Math.abs(k.dy),onShouldBlockNativeResponder:()=>false,onPanResponderTerminationRequest:()=>g!=='arrasta',
   onPanResponderGrant:e=>{g='espera';ini.current=e.nativeEvent.locationX},onPanResponderMove:(_e,k)=>{g=decidirGesto(g,k.dx,k.dy);if(g==='arrasta')mudar(ini.current+k.dx)},
   onPanResponderRelease:()=>{if(g==='rola')return;if(g==='espera')mudar(ini.current);ref.current.onSoltar?.(ult)},onPanResponderTerminate:()=>{if(g==='arrasta')ref.current.onSoltar?.(ult)}})})()).current;
 const h=m.d(6),b=m.d(15);
 return <View testID={testID} accessible accessibilityRole="adjustable" accessibilityLabel={rotulo} accessibilityValue={{min:0,max:100,now:Math.round(v*100)}} accessibilityActions={[{name:'increment'},{name:'decrement'}]} onAccessibilityAction={e=>{const n=Math.min(1,Math.max(0,v+(e.nativeEvent.actionName==='increment'?.05:-.05)));onMudar(n);onSoltar?.(n)}} onLayout={e=>{larg.current=Math.max(1,e.nativeEvent.layout.width)}} {...pr.panHandlers} style={[{flex:1,minHeight:m.d(30),justifyContent:'center'},desligado&&s.off,style]}>
  <View pointerEvents="none" style={{height:h,borderRadius:h/2,backgroundColor:'#bcd9e1',overflow:'hidden'}}><View style={{width:`${v*100}%`,height:h,backgroundColor:'#0ab3b9',backgroundImage:'linear-gradient(90deg, #0597a2, #3fe0dc)'} as ViewStyle}/></View>
  <View pointerEvents="none" style={{position:'absolute',left:`${v*100}%`,marginLeft:-b*v,width:b,height:b,borderRadius:b/2,backgroundColor:'#dffbfb',borderWidth:1,borderColor:'#fff',...sombrear('0 2px 5px rgba(0,110,120,0.4)')} as ViewStyle}/></View>}

/** Forma de onda. Com `picos` (0..1) mostra o som real; sem picos, uma linha de repouso. */
export function Onda({picos,altura=26,style}:{picos?:readonly number[]|null;altura?:number;style?:StyleProp<ViewStyle>}){const m=usePmi(),h=m.d(altura),n=48,p=picos?.length?picos:null;
 return <View accessible accessibilityLabel={p?'Forma de onda do áudio':'Sem áudio ainda'} style={[{height:h,minWidth:m.d(80),alignItems:'center',justifyContent:'center'},style]}><Svg width="100%" height={h} viewBox={`0 0 ${n*4} 28`} preserveAspectRatio="xMidYMid meet">{Array.from({length:n},(_,i)=>{const v=p?Math.max(.1,Math.min(1,p[Math.floor(i*p.length/n)]??0)):.12;return <Rect key={i} x={i*4+.8} y={14-13*v} width={2.2} height={26*v} rx={1.1} fill={p?'#0a9ba3':'#7fbfc9'}/>})}</Svg></View>}

/** Área tracejada para soltar/escolher arquivo. */
export function Tracejado({icone,texto,onPress,altura=80,children,desligado=false,testID}:{icone:NomeIcone;texto:string;onPress:()=>void;altura?:number;children?:ReactNode;desligado?:boolean;testID?:string}){const m=usePmi();
 return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={texto.replace('\n',' ')} disabled={desligado} onPress={onPress} style={({pressed})=>[{minHeight:m.d(altura),borderRadius:m.d(14),borderWidth:1.2,borderStyle:'dashed',borderColor:cor.tracejado,alignItems:'center',justifyContent:'center',gap:m.d(5),padding:m.d(8)},pressed&&s.press,desligado&&s.off]}>{children??<><Icone nome={icone} t={m.d(por(m,24,22,26))} cor={cor.teal}/><T tam={por(m,12,12,14)} c={cor.apoio} style={{textAlign:'center'}}>{texto}</T></>}</Pressable>}

/** Campo de pedido com microfone e botões à direita. */
export function CampoPedido({valor,onMudar,placeholder,onEnviar,onMicrofone,ouvindo=false,extra,rotulo,estreito=false,testIDs,rotuloEnviar='Enviar prompt',rotuloMicrofone='Ditar por voz',limite=12000}:{testIDs?:{campo?:string;microfone?:string;enviar?:string};rotuloEnviar?:string;rotuloMicrofone?:string;limite?:number;valor:string;onMudar:(t:string)=>void;placeholder:string;onEnviar?:()=>void;onMicrofone:()=>void;ouvindo?:boolean;extra?:ReactNode;rotulo?:string;estreito?:boolean}){const m=usePmi(),t=por(m,37,42,estreito?44:54);
 return <Vidro raio={40} style={{flexDirection:'row',alignItems:'center',gap:m.d(por(m,8,9,10)),paddingLeft:m.d(14),paddingRight:m.d(por(m,13,13,14)),minHeight:m.d(por(m,57,estreito?54:63,estreito?64:74))}}><Icone nome="brilho" t={m.d(24)} cor={cor.teal}/><TextInput testID={testIDs?.campo} accessibilityLabel={rotulo??placeholder} placeholder={placeholder} placeholderTextColor="#6d7f8a" value={valor} onChangeText={onMudar} onSubmitEditing={onEnviar} returnKeyType="send" maxLength={limite} style={{flex:1,minWidth:0,fontSize:m.d(por(m,14.5,14,16)),color:cor.tinta,paddingVertical:m.d(8),paddingHorizontal:m.d(4)}}/>
  <Redondo testID={testIDs?.microfone} t={t} icone={ouvindo?'parar':'microfone'} rotulo={ouvindo?'Parar ditado':rotuloMicrofone} teal={ouvindo} onPress={onMicrofone}/>{extra}{onEnviar&&<Redondo testID={testIDs?.enviar} t={t} icone="tocar" rotulo={rotuloEnviar} teal onPress={onEnviar}/>}</Vidro>}

export type Destino='reader'|'studio'|'voices'|'account';
export function BarraInferior({ativa,onIr,sempre=false}:{ativa:Destino|null;onIr:(d:Destino)=>void;sempre?:boolean}){const m=usePmi(),largo=m.formato==='desktop';const itens:{id:Destino;r:string;i:NomeIcone}[]=[{id:'reader',r:'Leitor',i:'livro'},{id:'studio',r:'Estúdio',i:'camadas'},{id:'voices',r:'Vozes',i:'onda'},{id:'account',r:'Conta',i:'pessoa'}];
 return <View accessibilityRole="tablist"><Vidro raio={por(m,18,18,26)} style={{flexDirection:'row',padding:m.d(8),gap:m.d(4)}}>{itens.map(x=>{const a=x.id===ativa;return <Pressable key={x.id} accessibilityRole="tab" accessibilityLabel={x.r} accessibilityState={{selected:a}} onPress={()=>{if(!a||sempre)onIr(x.id)}} style={({pressed})=>[{flex:1,minHeight:m.d(52),borderRadius:m.d(por(m,18,16,20)),flexDirection:largo?'row':'column',gap:m.d(largo?8:3),alignItems:'center',justifyContent:'center',borderWidth:1.2,borderColor:'transparent'},a&&{borderColor:'#7ff0ec',backgroundColor:cor.teal,backgroundImage:fundos.teal,...sombrear(sombraTeal)} as ViewStyle,pressed&&s.press]}><Icone nome={x.i} t={m.d(23)} cor={a?'#fff':cor.tinta}/><T tam={13.5} peso="700" c={a?'#fff':cor.tinta}>{x.r}</T></Pressable>})}</Vidro></View>}

/** Botões finais da tela: ocupam a largura no celular e no tablet; à direita no computador. */
export function AcoesFinais({itens}:{itens:PropsBotao[]}){const m=usePmi();
 if(m.formato==='desktop')return <View style={{flexDirection:'row',justifyContent:'flex-end',gap:m.d(8)}}>{itens.map(b=><Botao key={b.rotulo} {...b} grande style={{paddingHorizontal:m.d(16)}}/>)}</View>;
 return <Grade cols={m.formato==='celular'?Math.min(3,itens.length):itens.length}>{itens.map(b=><Botao key={b.rotulo} {...b} grande/>)}</Grade>}

/** Aviso de situação da tela, lido pelo leitor de tela. */
export function Aviso({texto,onFechar,testID}:{texto:string;onFechar?:()=>void;testID?:string}){const m=usePmi();return texto?<Pressable testID={testID} accessibilityLiveRegion="polite" accessibilityLabel={texto} onPress={onFechar} style={{backgroundColor:'rgba(7,43,58,0.93)',borderRadius:m.d(14),paddingVertical:m.d(11),paddingHorizontal:m.d(14)}}><T c="#fff" tam={13}>{texto}</T></Pressable>:null}

/** Aviso que aparece no alto da tela, onde quer que a pessoa esteja na rolagem; some sozinho ou com um toque. */
export function AvisoFlutuante({texto,onFechar,testID}:{texto:string;onFechar:()=>void;testID?:string}){const m=usePmi(),inset=useSafeAreaInsets(),fechar=useRef(onFechar);fechar.current=onFechar;
 useEffect(()=>{if(!texto)return;const t=setTimeout(()=>fechar.current(),9000);return()=>clearTimeout(t)},[texto]);
 return texto?<View pointerEvents="box-none" style={{position:'absolute',left:m.margem,right:m.margem,top:inset.top+m.d(10),alignItems:'center'}}><View style={{width:'100%',maxWidth:m.d(560)}}><Aviso testID={testID} texto={texto} onFechar={onFechar}/></View></View>:null}

/** Palco escuro das prévias. */
export function Palco({children,proporcao=1.72,style}:{children?:ReactNode;proporcao?:number;style?:StyleProp<ViewStyle>}){const m=usePmi();return <View style={[{width:'100%',aspectRatio:proporcao,borderRadius:m.d(16),borderWidth:2,borderColor:'#fff',overflow:'hidden',backgroundColor:cor.escuro,backgroundImage:fundos.palco} as ViewStyle,style]}>{children}</View>}

const s=StyleSheet.create({raiz:{flex:1,backgroundColor:'#dff1f6'},press:{opacity:.72},off:{opacity:.42},veu:{flex:1,backgroundColor:'rgba(4,32,46,0.45)',alignItems:'center',justifyContent:'center',padding:20},lista:{width:'100%',maxHeight:'75%',backgroundColor:'#f3fbfd',borderRadius:18,borderWidth:1.5,borderColor:'#fff',overflow:'hidden'},opcao:{paddingVertical:14,paddingHorizontal:18,borderBottomWidth:1,borderBottomColor:'#dcebf0'}});

/** Para telas que ainda têm raiz própria: dá as medidas do formato atual às peças do kit. */
export function Medir({children}:{children:ReactNode}){const {width}=useWindowDimensions(),inset=useSafeAreaInsets(),util=width-inset.left-inset.right,m=useMemo(()=>medidasDe(util),[util]);return <Ctx.Provider value={m}>{children}</Ctx.Provider>}
export const estiloFundo={backgroundColor:'#dff2f7',backgroundImage:fundos.tela} as ViewStyle;
export const estiloVidro={backgroundColor:'#eef9fd',backgroundImage:fundos.vidro,borderWidth:1.2,borderColor:cor.borda,...sombrear(sombra)} as ViewStyle;
export function TopoPMI({onVoltar}:{onVoltar:()=>void}){return <Medir><View style={{flexDirection:'row',alignItems:'center'}}><View style={{width:48}}><Redondo icone="voltar" rotulo="Voltar" onPress={onVoltar}/></View><View style={{flex:1}}><Marca/></View><View style={{width:48}}/></View></Medir>}
