import React,{useState} from 'react';
import {View,Text,TextInput,Pressable,Image,ScrollView,StyleSheet,useWindowDimensions,ImageSourcePropType} from 'react-native';
import {medir,BASE,BLOCOS} from './responsiveLayout';
export type Destino='media'|'spatial'|'ebook'|'animatedPDF'|'illustrate'|'animation'|'reader'|'voices'|'account'|'menu'|'narrar'|'notificacoes'|'microfone'|'enviar';
const P={
  fundo:require('./assets/approved/estudio-pecas/fundo.jpg'),marca:require('./assets/approved/estudio-pecas/marca.png'),livro:require('./assets/approved/estudio-pecas/livro.png'),
  menu:require('./assets/approved/estudio-pecas/botao-menu.jpg'),sino:require('./assets/approved/estudio-pecas/botao-sino.jpg'),brilho:require('./assets/approved/estudio-pecas/brilho.jpg'),
  mic:require('./assets/approved/estudio-pecas/botao-mic.jpg'),enviar:require('./assets/approved/estudio-pecas/botao-enviar.jpg'),
  leitor:require('./assets/approved/icon-leitor.png'),estudio:require('./assets/approved/icon-estudio.png'),vozes:require('./assets/approved/icon-vozes.png'),conta:require('./assets/approved/icon-conta.png'),
};
const CARTOES:{titulo:string;texto:string;arte:ImageSourcePropType;destino:Destino;destaque?:boolean}[]=[
  {titulo:'Criar\nMeu E-book',texto:'Crie seu e-book\ncom IA',arte:require('./assets/approved/estudio-pecas/arte-ebook.png'),destino:'ebook',destaque:true},
  {titulo:'Criar PDF\nAnimado',texto:'Converta seu PDF\nem uma experiência\ninterativa',arte:require('./assets/approved/estudio-pecas/arte-pdf.png'),destino:'animatedPDF'},
  {titulo:'Ilustrar',texto:'Crie imagens\núnicas com IA',arte:require('./assets/approved/estudio-pecas/arte-ilustrar.png'),destino:'illustrate'},
  {titulo:'Criar em 3D',texto:'Transforme ideias\nem modelos\n3D realistas',arte:require('./assets/approved/estudio-pecas/arte-3d.png'),destino:'spatial'},
  {titulo:'Narrar',texto:'Dê voz às suas\nhistórias com\nIA realista',arte:require('./assets/approved/estudio-pecas/arte-narrar.png'),destino:'narrar'},
  {titulo:'Animar',texto:'Dê movimento\ne vida às suas\ncriações',arte:require('./assets/approved/estudio-pecas/arte-animar.png'),destino:'animation'},
];
const ink='#082438',teal='#0c9ea6';
export default function ResponsiveStudio({onPress,prompt,onPrompt}:{onPress:(d:Destino)=>void;prompt:string;onPrompt:(t:string)=>void}){
  const {width:w,height:h}=useWindowDimensions();const m=medir(w,h);const u=m.u;const d=(n:number)=>n*u;
  const col=d(BASE);
  const Topo=<View style={{width:col,height:d(BLOCOS.topo),flexDirection:'row',alignItems:'flex-start',justifyContent:'space-between'}}>
    <Pressable accessibilityLabel="Menu lateral" onPress={()=>onPress('menu')} style={{marginLeft:d(36),marginTop:d(90)}}><Image source={P.menu} style={{width:d(102),height:d(102),borderRadius:d(51)}}/></Pressable>
    <Image source={P.marca} accessibilityLabel="PDF Animado — O PDF que ganha vida." style={{width:d(470),height:d(278),marginTop:d(12)}}/>
    <Pressable accessibilityLabel="Notificações" onPress={()=>onPress('notificacoes')} style={{marginRight:d(31),marginTop:d(86)}}><Image source={P.sino} style={{width:d(110),height:d(106),borderRadius:d(53)}}/></Pressable></View>;
  const Livro=<View style={{width:col,height:d(BLOCOS.livro),alignItems:'center'}}><Image source={P.livro} style={{width:d(755),height:d(266)}}/>
    <Pressable accessibilityLabel="Abrir reprodutor" onPress={()=>onPress('media')} style={{position:'absolute',left:d(150),top:0,width:d(320),height:d(250)}}/>
    <Pressable accessibilityLabel="Abrir Criar em 3D" onPress={()=>onPress('spatial')} style={{position:'absolute',left:d(470),top:0,width:d(330),height:d(250)}}/></View>;
  const Chamada=<View style={{width:col,height:d(BLOCOS.chamada),alignItems:'center',justifyContent:'center'}}>
    <Text style={{fontSize:d(50),fontWeight:'900',color:ink,letterSpacing:-d(1)}}>Sua imaginação. <Text style={{color:teal}}>Sem limites.</Text></Text>
    <Text style={{fontSize:d(27),color:'#1d3445',textAlign:'center',marginTop:d(8)}}>{'Crie, transforme e publique e-books e PDFs\ninterativos, incríveis e profissionais.'}</Text></View>;
  const Prompt=<View style={{width:col,height:d(BLOCOS.prompt),alignItems:'center',justifyContent:'center'}}>
    <View style={[s.vidro,{width:d(852),height:d(98),borderRadius:d(49),flexDirection:'row',alignItems:'center',paddingHorizontal:d(22)}]}>
      <Image source={P.brilho} style={{width:d(62),height:d(52)}}/><View style={{width:1,height:d(52),backgroundColor:'#b9d6df',marginHorizontal:d(14)}}/>
      <TextInput accessibilityLabel="Digite seu prompt" placeholder="Digite seu prompt..." placeholderTextColor="#5a7183" value={prompt} onChangeText={onPrompt} style={{flex:1,fontSize:d(27),color:ink}}/>
      <Pressable accessibilityLabel="Entrada por voz" onPress={()=>onPress('microfone')}><Image source={P.mic} style={{width:d(78),height:d(76),borderRadius:d(38)}}/></Pressable>
      <Pressable accessibilityLabel="Enviar" onPress={()=>onPress('enviar')} style={{marginLeft:d(12)}}><Image source={P.enviar} style={{width:d(90),height:d(88),borderRadius:d(44)}}/></Pressable></View></View>;
  const Cartoes=<View style={{width:col,flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',paddingHorizontal:d(22),rowGap:d(14)}}>
    {CARTOES.map(c=><Pressable key={c.titulo} accessibilityRole="button" accessibilityLabel={c.titulo.replace('\n',' ')} onPress={()=>onPress(c.destino)}
      style={[s.vidro,{width:d(440),height:d(186),borderRadius:d(40),flexDirection:'row',alignItems:'center',paddingLeft:d(14),overflow:'hidden'},c.destaque&&{backgroundColor:'#12a3aa',borderColor:'#8ff3f3'}]}>
      <Image source={c.arte} style={{width:d(178),height:d(166),borderRadius:d(20)}}/>
      <View style={{flex:1,marginLeft:d(10),marginRight:d(30)}}><Text style={{fontSize:d(32),fontWeight:'800',color:c.destaque?'#fff':ink,lineHeight:d(36)}}>{c.titulo}</Text>
        <Text style={{fontSize:d(19),color:c.destaque?'#e9fbfb':'#1d3445',marginTop:d(8),lineHeight:d(27)}}>{c.texto}</Text></View>
      <View style={{position:'absolute',right:d(18),bottom:d(18),width:d(42),height:d(42),borderRadius:d(21),backgroundColor:'rgba(255,255,255,0.92)',alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:d(30),color:ink,marginTop:-d(4)}}>›</Text></View>
    </Pressable>)}</View>;
  const abas:[string,ImageSourcePropType,Destino][]=[['Leitor',P.leitor,'reader'],['Estúdio',P.estudio,'menu'],['Vozes',P.vozes,'voices'],['Conta',P.conta,'account']];
  const Barra=<View style={{width:col,height:d(BLOCOS.barra),alignItems:'center',justifyContent:'center'}}>
    <View style={[s.vidro,{width:d(890),height:d(150),borderRadius:d(75),flexDirection:'row',alignItems:'center',justifyContent:'space-around',paddingHorizontal:d(12)}]}>
      {abas.map(([nome,icone,dest])=>{const ativo=nome==='Estúdio';return <Pressable key={nome} accessibilityRole="tab" accessibilityState={{selected:ativo}} onPress={()=>!ativo&&onPress(dest)}
        style={[{width:d(214),height:d(122),borderRadius:d(61),alignItems:'center',justifyContent:'center'},ativo&&{backgroundColor:'#0b9aa2'}]}>
        <Image source={icone} style={{width:d(64),height:d(64),tintColor:ativo?'#fff':ink}}/><Text style={{fontSize:d(27),color:ativo?'#fff':ink,fontWeight:ativo?'800':'500',marginTop:d(4)}}>{nome}</Text></Pressable>})}</View></View>;
  const fundo=<Image source={P.fundo} resizeMode="cover" style={StyleSheet.absoluteFill}/>;
  if(m.modo==='coluna')return <View style={s.raiz}>{fundo}<ScrollView contentContainerStyle={{alignItems:'center',justifyContent:'center',flexGrow:1}}>{Topo}{Livro}{Chamada}{Prompt}<View style={{height:d(BLOCOS.folga)}}/>{Cartoes}<View style={{height:d(BLOCOS.folga)}}/>{Barra}</ScrollView></View>;
  return <View style={s.raiz}>{fundo}<View style={{flex:1,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:d(BLOCOS.folga)}}>
    <View>{Topo}{Livro}{Chamada}{Prompt}</View>
    <View style={{justifyContent:'center'}}>{Cartoes}<View style={{height:d(BLOCOS.folga*2)}}/>{Barra}</View></View></View>;
}
const s=StyleSheet.create({raiz:{flex:1,backgroundColor:'#dff1f5'},vidro:{backgroundColor:'rgba(246,252,254,0.78)',borderWidth:2,borderColor:'#ffffff',shadowColor:'#2b7d8c',shadowOpacity:.16,shadowRadius:12,elevation:3}});
