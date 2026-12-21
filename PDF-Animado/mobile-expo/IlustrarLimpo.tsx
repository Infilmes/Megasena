import React from 'react';
import {View,Text,TextInput,Pressable,Image,ScrollView,StyleSheet,useWindowDimensions,ImageSourcePropType} from 'react-native';
// Página de trabalho do Ilustrar: mesmos controles e ícones do layout aprovado,
// em fundo branco e limpo (decisão da dona em 09/12), com o mesmo motor adaptável
// do Estúdio: uma coluna em telas em pé, duas colunas em telas deitadas.
const I={
  logo:require('./assets/approved/ilustrar-pecas/logo.png'),hero:require('./assets/approved/ilustrar-pecas/hero.png'),
  voltar:require('./assets/approved/ilustrar-pecas/voltar.png'),ajuda:require('./assets/approved/ilustrar-pecas/ajuda.png'),
  brilho:require('./assets/approved/ilustrar-pecas/brilho.png'),mic:require('./assets/approved/ilustrar-pecas/mic.png'),
  imagem:require('./assets/approved/ilustrar-pecas/imagem.png'),
  camadas:require('./assets/approved/ilustrar-pecas/camadas.png'),recorte:require('./assets/approved/ilustrar-pecas/recorte.png'),
  foto:require('./assets/approved/ilustrar-pecas/foto.png'),nuvem:require('./assets/approved/ilustrar-pecas/nuvem.png'),
  variar:require('./assets/approved/ilustrar-pecas/variar.png'),editar:require('./assets/approved/ilustrar-pecas/editar.png'),
  aprimorar:require('./assets/approved/ilustrar-pecas/aprimorar.png'),
  exportar:require('./assets/approved/ilustrar-pecas/exportar.png'),
};
export const ESTILOS:{nome:string;img:ImageSourcePropType}[]=[
  {nome:'Realista',img:require('./assets/approved/ilustrar-pecas/estilo-realista.jpg')},{nome:'Cinemático',img:require('./assets/approved/ilustrar-pecas/estilo-cinematico.jpg')},
  {nome:'3D',img:require('./assets/approved/ilustrar-pecas/estilo-3d.jpg')},{nome:'Ilustração',img:require('./assets/approved/ilustrar-pecas/estilo-ilustracao.jpg')},
  {nome:'Arte Digital',img:require('./assets/approved/ilustrar-pecas/estilo-arte-digital.jpg')},{nome:'Aquarela',img:require('./assets/approved/ilustrar-pecas/estilo-aquarela.jpg')}];
export const PROPORCOES=['9:16','16:9','1:1','4:5','3:4'];
const ink='#0b2233',cinza='#5b6b78',teal='#0f9ea6',linha='#e3ebef';
export type Acao='voltar'|'ajuda'|'microfone'|'referencia'|'enviar'|'gerar'|'verMais'|'variar'|'editar'|'aprimorar'|'salvar'|'exportar';
export default function IlustrarLimpo(p:{prompt:string;onPrompt:(t:string)=>void;estilo:string;onEstilo:(e:string)=>void;proporcao:string;onProporcao:(r:string)=>void;
  resultados:ImageSourcePropType[];selecionado:number;onSelecionar:(i:number)=>void;referencia?:string|null;ocupado?:boolean;mensagem?:string;onAcao:(a:Acao)=>void}){
  const {width:w,height:h}=useWindowDimensions();const deitada=w/h>1.05;
  const u=deitada?Math.min(w/(941*2+60),h/1160):Math.min(w/941,1.6);const d=(n:number)=>n*u;const col=d(941);
  const Ico=({src,t=44}:{src:ImageSourcePropType;t?:number})=><Image source={src} style={{width:d(t),height:d(t)}} resizeMode="contain"/>;
  const Redondo=({src,a,rot}:{src:ImageSourcePropType;a:Acao;rot:string})=><Pressable accessibilityRole="button" accessibilityLabel={rot} onPress={()=>p.onAcao(a)} style={[s.borda,{width:d(86),height:d(86),borderRadius:d(43),alignItems:'center',justifyContent:'center'}]}><Ico src={src} t={44}/></Pressable>;
  const Cartao=({children,estilo}:{children:React.ReactNode;estilo?:any})=><View style={[s.borda,{borderRadius:d(30),padding:d(22)},estilo]}>{children}</View>;
  const Topo=<View style={{width:col,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:d(40),paddingTop:d(24)}}>
    <Redondo src={I.voltar} a="voltar" rot="Voltar"/><Image source={I.logo} accessibilityLabel="PDF Animado" style={{width:d(420),height:d(110)}} resizeMode="contain"/><Redondo src={I.ajuda} a="ajuda" rot="Ajuda"/></View>;
  const Titulo=<View style={{width:col,flexDirection:'row',alignItems:'center',paddingHorizontal:d(48),marginTop:d(8)}}>
    <View style={{flex:1}}><Text style={{fontSize:d(76),fontWeight:'900',color:ink,letterSpacing:-d(1)}}>Ilustrar</Text>
      <Text style={{fontSize:d(26),color:cinza,lineHeight:d(34),marginTop:d(6)}}>{'Crie imagens únicas e\nprofissionais com\nInteligência Artificial.'}</Text></View>
    <Image source={I.hero} style={{width:d(470),height:d(260)}} resizeMode="contain"/></View>;
  const Prompt=<View style={[s.borda,{marginHorizontal:d(30),marginTop:d(10),height:d(104),borderRadius:d(52),flexDirection:'row',alignItems:'center',paddingHorizontal:d(22)}]}>
    <Ico src={I.brilho} t={56}/><TextInput accessibilityLabel="Descreva sua imagem" placeholder="Descreva sua imagem..." placeholderTextColor="#8a98a3" value={p.prompt} onChangeText={p.onPrompt} style={{flex:1,fontSize:d(28),color:ink,marginLeft:d(14)}}/>
    <Pressable accessibilityLabel="Entrada por voz" onPress={()=>p.onAcao('microfone')} style={{marginHorizontal:d(8)}}><Ico src={I.mic} t={60}/></Pressable>
    <Pressable accessibilityLabel="Imagem de referência" onPress={()=>p.onAcao('referencia')} style={{marginHorizontal:d(8)}}><Ico src={I.imagem} t={60}/></Pressable>
    <Pressable accessibilityLabel="Enviar" onPress={()=>p.onAcao('enviar')} style={{width:d(84),height:d(84),borderRadius:d(42),backgroundColor:teal,alignItems:'center',justifyContent:'center',marginLeft:d(6)}}><Text style={{color:'#fff',fontSize:d(36),marginLeft:d(5)}}>▶</Text></Pressable></View>;
  const Estilo=<Cartao estilo={{marginHorizontal:d(20),marginTop:d(22)}}><View style={{flexDirection:'row',alignItems:'center',marginBottom:d(14)}}><Ico src={I.camadas} t={40}/><Text style={{fontSize:d(32),fontWeight:'800',color:ink,marginLeft:d(12),flex:1}}>Estilo</Text>
      <Pressable onPress={()=>p.onAcao('verMais')}><Text style={{fontSize:d(24),color:ink}}>Ver mais  ›</Text></Pressable></View>
    <View style={{flexDirection:'row',justifyContent:'space-between'}}>{ESTILOS.map(e=>{const sel=e.nome===p.estilo;return <Pressable key={e.nome} accessibilityRole="radio" accessibilityState={{checked:sel}} onPress={()=>p.onEstilo(e.nome)} style={{alignItems:'center',width:d(136)}}>
      <View style={[{borderRadius:d(22),padding:d(4)},sel&&{backgroundColor:teal}]}><Image source={e.img} style={{width:d(126),height:d(118),borderRadius:d(18)}}/></View>
      <Text style={{fontSize:d(21),color:sel?teal:ink,fontWeight:sel?'800':'500',marginTop:d(8)}}>{e.nome}</Text></Pressable>})}</View></Cartao>;
  const Prop=<View style={{flexDirection:'row',marginHorizontal:d(20),marginTop:d(18),gap:d(16)}}>
    <Cartao estilo={{flex:1.1}}><View style={{flexDirection:'row',alignItems:'center',marginBottom:d(14)}}><Ico src={I.recorte} t={38}/><Text style={{fontSize:d(30),fontWeight:'800',color:ink,marginLeft:d(12)}}>Proporção</Text></View>
      <View style={{flexDirection:'row',justifyContent:'space-between'}}>{PROPORCOES.map(r=>{const sel=r===p.proporcao;const [a,b]=r.split(':').map(Number);const k=d(40)/Math.max(a,b);return <Pressable key={r} accessibilityRole="radio" accessibilityState={{checked:sel}} onPress={()=>p.onProporcao(r)}
        style={[{width:d(80),height:d(104),borderRadius:d(18),alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:linha,backgroundColor:'#fff'},sel&&{backgroundColor:teal,borderColor:teal}]}>
        <View style={{width:a*k,height:b*k,borderWidth:d(3),borderColor:sel?'#fff':ink,borderRadius:d(5)}}/><Text style={{fontSize:d(22),color:sel?'#fff':ink,marginTop:d(8),fontWeight:'600'}}>{r}</Text></Pressable>})}</View></Cartao>
    <Cartao estilo={{flex:1}}><View style={{flexDirection:'row',alignItems:'center',marginBottom:d(12)}}><Ico src={I.foto} t={38}/><Text style={{fontSize:d(26),fontWeight:'800',color:ink,marginLeft:d(10)}}>Imagem de referência</Text></View>
      <Pressable accessibilityLabel="Enviar imagem de referência" onPress={()=>p.onAcao('referencia')} style={{borderWidth:d(2),borderStyle:'dashed',borderColor:'#9fb1bc',borderRadius:d(20),height:d(118),alignItems:'center',justifyContent:'center'}}>
        <Ico src={I.nuvem} t={46}/><Text style={{fontSize:d(21),color:ink,textAlign:'center',marginTop:d(4)}}>{p.referencia?p.referencia:'Enviar imagem\n(PNG, JPG, WEBP)'}</Text></Pressable></Cartao></View>;
  const Gerar=<Pressable accessibilityRole="button" accessibilityLabel="Gerar imagem" disabled={p.ocupado} onPress={()=>p.onAcao('gerar')} style={{alignSelf:'center',marginTop:d(26),width:d(700),height:d(96),borderRadius:d(48),backgroundColor:teal,flexDirection:'row',alignItems:'center',justifyContent:'center',opacity:p.ocupado?.6:1}}>
    <Text style={{fontSize:d(40),color:'#fff',fontWeight:'800'}}>✦  {p.ocupado?'Gerando…':'Gerar imagem'}</Text></Pressable>;
  const Botao=({src,txt,a,cheio,glifo}:{src?:ImageSourcePropType;txt:string;a:Acao;cheio?:boolean;glifo?:string})=><Pressable accessibilityRole="button" accessibilityLabel={txt} onPress={()=>p.onAcao(a)} style={[{flex:1,height:d(84),borderRadius:d(42),flexDirection:'row',alignItems:'center',justifyContent:'center'},cheio?{backgroundColor:teal}:s.borda]}>
    {src?<Image source={src} style={{width:d(40),height:d(40)}} resizeMode="contain"/>:<Text style={{fontSize:d(38),color:cheio?'#fff':ink}}>{glifo}</Text>}<Text style={{fontSize:d(30),color:cheio?'#fff':ink,fontWeight:'700',marginLeft:d(12)}}>{txt}</Text></Pressable>;
  const Resultados=<Cartao estilo={{marginHorizontal:d(20),marginTop:d(24)}}><View style={{flexDirection:'row',alignItems:'center',marginBottom:d(14)}}><Ico src={I.foto} t={38}/><Text style={{fontSize:d(28),fontWeight:'800',color:ink,marginLeft:d(12),flex:1}}>Resultados da geração</Text>
      <Text style={{fontSize:d(21),color:cinza}}>{p.resultados.length} {p.resultados.length===1?'imagem':'imagens'}</Text></View>
    {p.resultados.length?<View style={{flexDirection:'row',gap:d(12)}}>{p.resultados.map((r,i)=><Pressable key={i} onPress={()=>p.onSelecionar(i)} style={[{flex:1,borderRadius:d(20),padding:d(3)},i===p.selecionado&&{backgroundColor:teal}]}><Image source={r} style={{width:'100%',aspectRatio:.85,borderRadius:d(17)}}/></Pressable>)}</View>
      :<View style={{height:d(190),borderRadius:d(20),backgroundColor:'#f6f9fa',alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:d(24),color:cinza,textAlign:'center'}}>{p.mensagem||'Suas imagens aparecem aqui.'}</Text></View>}
    <View style={{flexDirection:'row',gap:d(14),marginTop:d(18)}}><Botao src={I.variar} txt="Variar" a="variar"/><Botao src={I.editar} txt="Editar" a="editar"/><Botao src={I.aprimorar} txt="Aprimorar" a="aprimorar"/></View></Cartao>;
  const Rodape=<View style={{flexDirection:'row',gap:d(18),marginHorizontal:d(30),marginTop:d(22),marginBottom:d(30)}}><Botao glifo="⤓" txt="Salvar" a="salvar" cheio/><Botao src={I.exportar} txt="Exportar  ⌄" a="exportar"/></View>;
  if(!deitada) return <View style={s.raiz}><ScrollView contentContainerStyle={{alignItems:'center'}}><View style={{width:col}}>{Topo}{Titulo}{Prompt}{Estilo}{Prop}{Gerar}{Resultados}{Rodape}</View></ScrollView></View>;
  return <View style={s.raiz}><ScrollView contentContainerStyle={{flexDirection:'row',justifyContent:'center',gap:d(30),paddingVertical:d(10)}}>
    <View style={{width:col}}>{Topo}{Titulo}{Prompt}{Estilo}{Prop}{Gerar}</View>
    <View style={{width:col,paddingTop:d(130)}}>{Resultados}{Rodape}</View></ScrollView></View>;
}
const s=StyleSheet.create({raiz:{flex:1,backgroundColor:'#ffffff'},borda:{backgroundColor:'#fff',borderWidth:1,borderColor:linha,shadowColor:'#0b2233',shadowOpacity:.05,shadowRadius:10,shadowOffset:{width:0,height:2},elevation:1}});
