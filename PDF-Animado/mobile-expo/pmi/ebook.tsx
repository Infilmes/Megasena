// PMI: peças só da tela "Criar meu e-book". Ficam fora da tela para não serem recriadas a cada letra (o teclado não fecha).
import {sombrear} from './sombra';
import React,{useRef,useState,type ReactNode} from 'react';
import {Image,PanResponder,Pressable,Text,TextInput,View,type ImageResizeMode,type StyleProp,type TextStyle,type ViewStyle} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import {Botao,Deslizante,Icone,Redondo,T,Vidro,cor,fundos,por,usePmi} from './kit';
import {daRegua,naRegua} from './ebookGrade';

const TRACOS={esquerda:['M4 6h16M4 10h10M4 14h16M4 18h10'],centro:['M4 6h16M7 10h10M4 14h16M7 18h10'],direita:['M4 6h16M10 10h10M4 14h16M10 18h10'],justificar:['M4 6h16M4 10h16M4 14h16M4 18h16'],
 lista:['M9 6h11M9 12h11M9 18h11','M4.500 6h.01M4.500 12h.01M4.500 18h.01'],pagina:['M6 3h12v18H6z','M9 7h6M9 11h6M9 15h4'],continuo:['M6 3h12v18H6z','M9 6.500h6M6 12h12M9 16.500h6'],abertura:['M2.500 5h8.500v14H2.500zM13 5h8.500v14H13z','M5 12h3.500M15.500 9h3.500M15.500 12h3.500M15.500 15h3.500']} as const;
export type NomeTraco=keyof typeof TRACOS;
export function Traco({nome,t,c=cor.tinta}:{nome:NomeTraco;t:number;c?:string}){return <Svg width={t} height={t} viewBox="0 0 24 24" fill="none">{TRACOS[nome].map((d,i)=><Path key={i} d={d} stroke={c} strokeWidth={nome==='lista'&&i===1?3:1.8} strokeLinecap="round" strokeLinejoin="round" fill="none"/>)}</Svg>}

/** Botão pequeno da barra de formatação e dos layouts. */
export function BotaoTraco({rot,ativo=false,onPress,letra,estiloLetra,traco,elo=false,style,desligado=false,papel='button',largura}:{largura?:number;rot:string;ativo?:boolean;onPress:()=>void;letra?:string;estiloLetra?:StyleProp<TextStyle>;traco?:NomeTraco;elo?:boolean;style?:StyleProp<ViewStyle>;desligado?:boolean;papel?:'button'|'radio'}){
 const m=usePmi(),c=ativo?'#fff':cor.tinta,t=m.d(por(m,18,19,21));
 return <Pressable accessibilityRole={papel} accessibilityLabel={rot} accessibilityState={papel==='radio'?{checked:ativo,disabled:desligado}:{selected:ativo,disabled:desligado}} disabled={desligado} onPress={onPress} style={({pressed})=>[{...(largura?{width:largura}:{flex:1,minWidth:0}),minHeight:m.d(por(m,42,43,50)),borderRadius:m.d(por(m,14,15,18)),alignItems:'center',justifyContent:'center',borderWidth:1.2,borderColor:ativo?'#7ff0ec':cor.borda,backgroundColor:ativo?cor.teal:'#eef9fd',backgroundImage:ativo?fundos.teal:fundos.vidro,...sombrear('0 4px 10px rgba(44,112,132,0.14)')} as ViewStyle,style,desligado&&{opacity:.42},pressed&&{opacity:.72}]}>
  {letra?<Text allowFontScaling={false} style={[{fontSize:m.d(por(m,15,16.500,18)),fontWeight:'700',color:c},estiloLetra]}>{letra}</Text>:elo?<Icone nome="elo" t={t} cor={c}/>:<Traco nome={traco!} t={t} c={c}/>}</Pressable>}

/** Régua do livro: mostra o valor enquanto arrasta e só grava ao soltar (um passo no Desfazer). */
export function Regua({rotulo,valor,min,max,passo,mostrar,onMudar,testID}:{rotulo:string;valor:number;min:number;max:number;passo:number;mostrar:(v:number)=>string;onMudar:(v:number)=>void;testID?:string}){
 const m=usePmi(),[vivo,setVivo]=useState<number|null>(null),atual=vivo??valor;
 return <View><View style={{flexDirection:'row',justifyContent:'space-between',gap:m.d(8)}}><T tam={por(m,12.5,12.5,17)} peso="700">{rotulo}</T><T tam={por(m,12.5,12.5,16)} c={cor.apoio}>{mostrar(atual)}</T></View>
  <View style={{flexDirection:'row'}}><Deslizante testID={testID} rotulo={rotulo+': '+mostrar(atual)} valor={naRegua(atual,min,max)} onMudar={v=>setVivo(daRegua(v,min,max,passo))} onSoltar={v=>{const n=daRegua(v,min,max,passo);setVivo(null);if(n!==valor)onMudar(n)}}/></View></View>}

/** Valor com − e +, para o ajuste exato. */
export function Passo({rotulo,valor,min,max,passo,onMudar}:{rotulo:string;valor:number;min:number;max:number;passo:number;onMudar:(v:number)=>void}){const m=usePmi(),r=(x:number)=>Math.round(x*100)/100;
 return <View style={{flexDirection:'row',alignItems:'center',gap:m.d(8)}}><T tam={por(m,13.5,13.5,17)} style={{flex:1}}>{rotulo}: {r(valor).toLocaleString('pt-BR')}</T><Botao rotulo="−" onPress={()=>onMudar(Math.max(min,r(valor-passo)))} desligado={valor<=min} style={{minWidth:m.d(46)}}/><Botao rotulo="+" onPress={()=>onMudar(Math.min(max,r(valor+passo)))} desligado={valor>=max} style={{minWidth:m.d(46)}}/></View>}

export function Campo({nome,valor,onMudar,varias=false}:{nome:string;valor:string;onMudar:(t:string)=>void;varias?:boolean}){const m=usePmi();
 return <View style={{gap:m.d(5)}}><T tam={por(m,12.5,12.5,16)} peso="700">{nome}</T><TextInput accessibilityLabel={nome} testID={'campo-'+nome} value={valor} onChangeText={onMudar} multiline={varias} style={[{minHeight:m.d(por(m,42,40,46)),borderRadius:m.d(12),backgroundColor:'rgba(255,255,255,0.8)',borderWidth:1,borderColor:'#fff',paddingHorizontal:m.d(13),paddingVertical:m.d(8),fontSize:Math.max(15,m.d(por(m,15,15,17))),color:cor.tinta},varias&&{minHeight:m.d(110),textAlignVertical:'top'}]}/></View>}

/** Caixa de ferramenta dentro das abas Imagens, IA, Layout, Tipografia e Configurações. */
export function Caixa({titulo,texto,children}:{titulo:string;texto?:string;children?:ReactNode}){const m=usePmi();
 return <Vidro raio={14} style={{padding:m.d(por(m,13,14,18)),gap:m.d(10),flexGrow:1}}><T accessibilityRole="header" tam={por(m,15,15,19)} peso="700">{titulo}</T>{!!texto&&<T tam={por(m,13.5,13.5,16.5)} c={cor.apoio} style={{lineHeight:m.d(por(m,19.500,19.500,24))}}>{texto}</T>}{children}</Vidro>}
export function Fila({children}:{children?:ReactNode}){const m=usePmi();return <View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:m.d(8)}}>{children}</View>}
export function Cores({cores,atual,rot,onPress}:{cores:readonly string[];atual?:string;rot:string;onPress:(c:string)=>void}){const m=usePmi(),l=m.d(por(m,40,38,40));
 return <Fila>{cores.map(x=><Pressable key={x} accessibilityRole="button" accessibilityLabel={rot+' '+x} accessibilityState={{selected:atual===x}} onPress={()=>onPress(x)} style={{width:l,height:l,borderRadius:l/2,alignItems:'center',justifyContent:'center',backgroundColor:x,borderWidth:atual===x?3:1.5,borderColor:atual===x?'#5fe3df':'#fff'}}>{atual===x&&<Icone nome="certo" t={l*.5} cor="#fff" traco={2.4}/>}</Pressable>)}</Fila>}

/** Situação do salvamento, com a marca de certo em tamanho normal. */
export function Salvamento({estado,ok}:{estado:string;ok:boolean}){const m=usePmi();
 return <View testID="ebook-salvamento" accessible accessibilityLiveRegion="polite" accessibilityLabel={'Salvamento automático · '+estado} style={{gap:m.d(6)}}><T tam={por(m,13,13,17)} c={cor.apoio}>Salvamento automático</T>
  <View style={{alignSelf:'flex-start',maxWidth:'100%',flexDirection:'row',alignItems:'center',gap:m.d(7),borderRadius:m.d(16),borderWidth:1,borderColor:'#fff',backgroundColor:'rgba(232,245,250,0.95)',paddingHorizontal:m.d(12),paddingVertical:m.d(7)}}><Icone nome={ok?'certo':'relogio'} t={m.d(16)} cor={cor.tealFundo} traco={2.2}/><T tam={por(m,12.5,12.5,15)} c={cor.apoio} style={{flexShrink:1}}>{estado}</T></View></View>}

/** Capa do livro, na proporção da página que vai para o PDF. */
export function CapaLivro({imagem,fit='contain',mostrarTexto=true,titulo,subtitulo,autor,corTitulo,largura}:{imagem?:string;fit?:ImageResizeMode;mostrarTexto?:boolean;titulo:string;subtitulo:string;autor:string;corTitulo:string;largura:number|`${number}%`}){const m=usePmi(),r=m.d(12);
 return <View style={{alignSelf:'center',width:largura,aspectRatio:420/747,borderRadius:r,overflow:'hidden',backgroundColor:cor.escuro,...sombrear('0 8px 18px rgba(10,60,80,0.28)')} as ViewStyle}>
  {imagem?<Image source={{uri:imagem}} resizeMode={fit} accessibilityLabel="Imagem da capa" style={{width:'100%',height:'100%'}}/>
   :<View accessible accessibilityLabel={'Capa sem imagem: '+(titulo||'sem título')} style={{flex:1,backgroundImage:fundos.palco,padding:m.d(14),justifyContent:'space-between'} as ViewStyle}><T tam={por(m,18,18,24)} peso="800" c="#d9fbfa" style={{textAlign:'center'}}>{titulo.trim()||'Título do livro'}</T>{!!subtitulo.trim()&&<T tam={por(m,13,13,16)} c="#d8e6ee" style={{textAlign:'center'}}>{subtitulo}</T>}<T tam={por(m,13,13,16)} peso="700" c="#fff" style={{textAlign:'center'}}>{autor.trim()||'Autor'}</T></View>}
  {!!imagem&&mostrarTexto&&<View pointerEvents="none" style={{position:'absolute',left:0,right:0,top:'31%',paddingVertical:m.d(6),backgroundColor:'rgba(255,255,255,0.88)'}}><T tam={por(m,14,14,18)} peso="800" c={corTitulo} style={{textAlign:'center'}}>{titulo}</T></View>}</View>}

// Alça ⋮⋮ para arrastar o capítulo. Fica com o gesto até soltar (a rolagem da tela não rouba o arraste).
type PropsAlca={rotulo:string;onInicio:()=>void;onMover:(dx:number,dy:number)=>void;onSoltar:(dx:number,dy:number)=>void;onCancelar:()=>void;onSubir:()=>void;onDescer:()=>void};
export function Alca({rotulo,onInicio,onMover,onSoltar,onCancelar,onSubir,onDescer}:PropsAlca){
 const m=usePmi(),cb=useRef({onInicio,onMover,onSoltar,onCancelar});cb.current={onInicio,onMover,onSoltar,onCancelar};
 const pr=useRef(PanResponder.create({onStartShouldSetPanResponder:()=>true,onStartShouldSetPanResponderCapture:()=>true,onMoveShouldSetPanResponder:()=>true,onMoveShouldSetPanResponderCapture:()=>true,onPanResponderTerminationRequest:()=>false,
  onPanResponderGrant:()=>cb.current.onInicio(),onPanResponderMove:(_,g)=>cb.current.onMover(g.dx,g.dy),onPanResponderRelease:(_,g)=>cb.current.onSoltar(g.dx,g.dy),onPanResponderTerminate:()=>cb.current.onCancelar()})).current;
 const p=m.d(3.4);
 return <View {...pr.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel={rotulo} accessibilityHint="Segure e arraste para mudar a ordem" accessibilityActions={[{name:'decrement',label:'Subir'},{name:'increment',label:'Descer'}]} onAccessibilityAction={e=>e.nativeEvent.actionName==='decrement'?onSubir():onDescer()} style={{alignSelf:'stretch',width:m.d(30),alignItems:'center',justifyContent:'center'}}><View pointerEvents="none" style={{width:p*2.8,flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:p}}>{Array.from({length:6},(_,i)=><View key={i} style={{width:p,height:p,borderRadius:p/2,backgroundColor:cor.tealFundo}}/>)}</View></View>}

export function CartaoCapitulo({titulo,rotulo,ativo,alvo,arrastando,onPress,alca}:{titulo:string;rotulo:string;ativo:boolean;alvo:boolean;arrastando:boolean;onPress:()=>void;alca:PropsAlca}){const m=usePmi();
 return <View style={[{flexGrow:1,flexDirection:'row',borderRadius:m.d(por(m,13,13,14)),borderWidth:1.2,borderColor:cor.borda,backgroundColor:'#eef9fd',backgroundImage:ativo?fundos.selecionado:fundos.vidro,...sombrear('0 3px 8px rgba(44,112,132,0.12)')} as ViewStyle,alvo&&!arrastando&&{borderColor:cor.teal,borderStyle:'dashed'},arrastando&&{opacity:.9}]}>
  <Pressable accessibilityRole="button" accessibilityLabel={(ativo?'✓ ':'')+rotulo} accessibilityState={{selected:ativo}} onPress={onPress} style={({pressed})=>[{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:m.d(por(m,8,10,10)),paddingLeft:m.d(por(m,11,13,13)),paddingVertical:m.d(por(m,8,9,10)),minHeight:m.d(por(m,46,40,42))},pressed&&{opacity:.7}]}><Icone nome="documento" t={m.d(por(m,18,18,18))} cor={cor.teal}/><T tam={por(m,12,12.5,17)} peso="700" style={{flex:1,minWidth:0}}>{titulo}</T></Pressable><Alca {...alca}/></View>}

export function NavCapitulo({texto,anterior,proximo}:{texto:string;anterior?:()=>void;proximo?:()=>void}){const m=usePmi(),t=por(m,43,43,52),nada=()=>{};
 return <View style={{flexDirection:'row',alignItems:'center',gap:m.d(8)}}><Redondo t={t} icone="voltar" rotulo="Capítulo anterior" desligado={!anterior} onPress={anterior??nada}/><T tam={por(m,16,16,17)} peso="700" style={{flex:1,textAlign:'center'}}>{texto}</T><Redondo t={t} icone="avancar" rotulo="Próximo capítulo" desligado={!proximo} onPress={proximo??nada}/></View>}
