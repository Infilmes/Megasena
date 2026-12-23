import React from 'react';
import {View,Text,TextInput,Pressable,Image,ScrollView,StyleSheet,useWindowDimensions,ImageSourcePropType} from 'react-native';
// Página do Ilustrar igual à imagem aprovada (docs/referencias-aprovadas-2026-12-07/06-ilustrar.png):
// estética Liquid Glass (fundo turquesa claro desfocado da própria arte aprovada, cartões de vidro translúcidos
// com borda branca, botões principais turquesa), logo P + "PDF Animado" no topo e a ilustração de cabeçalho.
// Medidas no mesmo sistema da arte (941 px de largura): tudo cresce junto em tablet e computador
// (uma coluna em pé; duas colunas deitado). A tela de resultado (IlustrarResultado) continua branca e limpa.
const I={
  fundo:require('./assets/approved/ilustrar-pecas/fundo.jpg'),
  logo:require('./assets/approved/ilustrar-pecas/logo.png'),hero:require('./assets/approved/ilustrar-pecas/hero.png'),
  voltar:require('./assets/approved/ilustrar-pecas/i-voltar.png'),ajuda:require('./assets/approved/ilustrar-pecas/i-ajuda.png'),
  brilho:require('./assets/approved/ilustrar-pecas/i-brilho.png'),mic:require('./assets/approved/ilustrar-pecas/i-mic.png'),
  imagem:require('./assets/approved/ilustrar-pecas/i-imagem.png'),enviar:require('./assets/approved/ilustrar-pecas/i-enviar.png'),
  camadas:require('./assets/approved/ilustrar-pecas/i-camadas.png'),recorte:require('./assets/approved/ilustrar-pecas/i-recorte.png'),
  foto:require('./assets/approved/ilustrar-pecas/i-foto.png'),nuvem:require('./assets/approved/ilustrar-pecas/i-nuvem.png'),
  variar:require('./assets/approved/ilustrar-pecas/i-variar.png'),editar:require('./assets/approved/ilustrar-pecas/i-editar.png'),
  aprimorar:require('./assets/approved/ilustrar-pecas/i-aprimorar.png'),salvar:require('./assets/approved/ilustrar-pecas/i-salvar.png'),
  exportar:require('./assets/approved/ilustrar-pecas/i-exportar.png'),
};
export const ESTILOS:{nome:string;img:ImageSourcePropType}[]=[
  {nome:'Realista',img:require('./assets/approved/ilustrar-pecas/estilo-realista.jpg')},{nome:'Cinemático',img:require('./assets/approved/ilustrar-pecas/estilo-cinematico.jpg')},
  {nome:'3D',img:require('./assets/approved/ilustrar-pecas/estilo-3d.jpg')},{nome:'Ilustração',img:require('./assets/approved/ilustrar-pecas/estilo-ilustracao.jpg')},
  {nome:'Arte Digital',img:require('./assets/approved/ilustrar-pecas/estilo-arte-digital.jpg')},{nome:'Aquarela',img:require('./assets/approved/ilustrar-pecas/estilo-aquarela.jpg')}];
export const PROPORCOES=['9:16','16:9','1:1','4:5','3:4'];
const ink='#0b2233',cinza='#41566a',teal='#0e9aa2';
export type Acao='voltar'|'ajuda'|'microfone'|'referencia'|'removerReferencia'|'enviar'|'gerar'|'verMais'|'variar'|'editar'|'aprimorar'|'salvar'|'exportar';
export default function IlustrarLimpo(p:{prompt:string;onPrompt:(t:string)=>void;estilo:string;onEstilo:(e:string)=>void;proporcao:string;onProporcao:(r:string)=>void;
  resultados:ImageSourcePropType[];selecionado:number;onSelecionar:(i:number)=>void;referencia?:string|null;ocupado?:boolean;mensagem?:string;onAcao:(a:Acao)=>void;
  /** Estilo escolhido em "Ver mais" (fora dos 6 da arte): aparece no lugar do sexto, com a miniatura dele. */
  estiloExtra?:{nome:string;img:ImageSourcePropType}|null;
  /** Texto à direita de "Resultados da geração" (ex.: "4 imagens • Hoje, 21:37"). */
  infoResultados?:string;ouvindo?:boolean}){
  const {width:w,height:h}=useWindowDimensions();const deitada=w/h>1.05;
  const u=deitada?Math.min(w/(941*2+60),h/1180):Math.min(w/941,1.6);const d=(n:number)=>n*u;const col=d(941);
  const Ico=({src,t=44,cor}:{src:ImageSourcePropType;t?:number;cor?:string})=><Image source={src} style={{width:d(t),height:d(t),tintColor:cor}} resizeMode="contain"/>;
  const vidro={backgroundColor:'rgba(246,252,254,0.72)',borderWidth:d(2.5),borderColor:'rgba(255,255,255,0.95)',shadowColor:'#2b7d8c',shadowOpacity:.16,shadowRadius:d(14),shadowOffset:{width:0,height:d(4)},elevation:3};
  const turquesa={backgroundColor:teal,borderWidth:d(2.5),borderColor:'#7fe6ea',shadowColor:'#00a9b2',shadowOpacity:.45,shadowRadius:d(14),shadowOffset:{width:0,height:d(5)},elevation:5};
  // brilho de vidro na metade de cima dos botões turquesa (imita o degradê da arte)
  const Reflexo=({r}:{r:number})=><View pointerEvents="none" style={{position:'absolute',left:d(6),right:d(6),top:d(4),height:'46%',borderRadius:r,backgroundColor:'rgba(255,255,255,0.16)'}}/>;
  const Marca=({t=34}:{t?:number})=><View style={{position:'absolute',top:d(8),right:d(8),width:d(t),height:d(t),borderRadius:d(t/2),backgroundColor:teal,borderWidth:d(3),borderColor:'#fff',alignItems:'center',justifyContent:'center'}}><Text style={{color:'#fff',fontSize:d(t*.55),fontWeight:'900',marginTop:-d(2)}}>✓</Text></View>;
  const Redondo=({src,a,rot,id}:{src:ImageSourcePropType;a:Acao;rot:string;id:string})=><Pressable testID={id} accessibilityRole="button" accessibilityLabel={rot} onPress={()=>p.onAcao(a)}
    style={({pressed})=>[vidro,{width:d(92),height:d(92),borderRadius:d(46),alignItems:'center',justifyContent:'center'},pressed&&{opacity:.7}]}><Ico src={src} t={a==='voltar'?40:50}/></Pressable>;
  const Cartao=({children,estilo}:{children:React.ReactNode;estilo?:object})=><View style={[vidro,{borderRadius:d(34),padding:d(20)},estilo]}>{children}</View>;

  const Topo=<View style={{width:col,height:d(150),flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:d(50),paddingTop:d(14)}}>
    <Redondo src={I.voltar} a="voltar" rot="Voltar" id="ilustrar-voltar"/>
    <Image source={I.logo} accessibilityLabel="PDF Animado" style={{width:d(452),height:d(122)}} resizeMode="contain"/>
    <Redondo src={I.ajuda} a="ajuda" rot="Ajuda" id="ilustrar-ajuda"/></View>;
  const Titulo=<View style={{width:col,height:d(275),flexDirection:'row',alignItems:'center'}}>
    <View style={{position:'absolute',left:d(56),top:d(26)}}><Text style={{fontSize:d(78),fontWeight:'900',color:ink,letterSpacing:-d(1.5)}}>Ilustrar</Text>
      <Text style={{fontSize:d(26.5),color:'#1d3445',lineHeight:d(34),marginTop:d(4)}}>{'Crie imagens únicas e\nprofissionais com\nInteligência Artificial.'}</Text></View>
    <Image source={I.hero} accessibilityElementsHidden importantForAccessibility="no" style={{position:'absolute',right:d(8),top:-d(10),width:d(570),height:d(300)}} resizeMode="contain"/></View>;
  const Prompt=<View style={[vidro,{marginHorizontal:d(28),marginTop:d(6),height:d(116),borderRadius:d(58),flexDirection:'row',alignItems:'center',paddingLeft:d(20),paddingRight:d(14)}]}>
    <View style={[vidro,{width:d(74),height:d(74),borderRadius:d(37),alignItems:'center',justifyContent:'center',shadowOpacity:.08}]}><Ico src={I.brilho} t={54}/></View>
    <TextInput testID="ilustrar-campo" accessibilityLabel="Descreva sua imagem" placeholder="Descreva sua imagem..." placeholderTextColor="#4f6475" value={p.prompt} onChangeText={p.onPrompt} multiline={false} maxLength={2000}
      style={{flex:1,fontSize:d(29),color:ink,marginLeft:d(18),padding:0}}/>
    <Pressable testID="ilustrar-microfone" accessibilityRole="button" accessibilityLabel={p.ouvindo?'Parar ditado':'Entrada por voz'} onPress={()=>p.onAcao('microfone')}
      style={[vidro,{width:d(76),height:d(76),borderRadius:d(38),alignItems:'center',justifyContent:'center',marginLeft:d(8)},p.ouvindo&&{backgroundColor:'#ffe1e1'}]}><Ico src={I.mic} t={44} cor={p.ouvindo?'#c0392b':undefined}/></Pressable>
    <Pressable testID="ilustrar-referencia-campo" accessibilityRole="button" accessibilityLabel="Imagem de referência" onPress={()=>p.onAcao('referencia')}
      style={[vidro,{width:d(76),height:d(76),borderRadius:d(38),alignItems:'center',justifyContent:'center',marginLeft:d(10),overflow:'hidden'}]}>
      {p.referencia?<Image source={{uri:p.referencia}} style={{width:d(76),height:d(76)}}/>:<Ico src={I.imagem} t={44}/>}</Pressable>
    <Pressable testID="ilustrar-enviar" accessibilityRole="button" accessibilityLabel="Enviar" disabled={p.ocupado} onPress={()=>p.onAcao('enviar')}
      style={[turquesa,{width:d(88),height:d(88),borderRadius:d(44),alignItems:'center',justifyContent:'center',marginLeft:d(10)}]}><Reflexo r={d(40)}/><Ico src={I.enviar} t={46}/></Pressable></View>;

  const vistos=p.estiloExtra?[...ESTILOS.slice(0,5),p.estiloExtra]:ESTILOS;
  const Estilo=<Cartao estilo={{marginHorizontal:d(20),marginTop:d(24),paddingHorizontal:d(16),paddingBottom:d(14)}}>
    <View style={{flexDirection:'row',alignItems:'center',marginBottom:d(14),paddingHorizontal:d(16)}}><Ico src={I.camadas} t={42}/><Text style={{fontSize:d(32),fontWeight:'800',color:ink,marginLeft:d(14),flex:1}}>Estilo</Text>
      <Pressable testID="ilustrar-ver-mais" accessibilityRole="button" accessibilityLabel="Ver mais estilos" hitSlop={d(20)} onPress={()=>p.onAcao('verMais')}><Text style={{fontSize:d(25),color:ink}}>Ver mais  ›</Text></Pressable></View>
    <View style={{flexDirection:'row',justifyContent:'space-between'}}>{vistos.map(e=>{const sel=e.nome===p.estilo;return <Pressable key={e.nome} testID={'ilustrar-estilo-'+e.nome} accessibilityRole="radio" accessibilityLabel={'Estilo '+e.nome} accessibilityState={{checked:sel}} onPress={()=>p.onEstilo(e.nome)}
      style={[{width:d(146),alignItems:'center',borderRadius:d(26)},sel&&{...turquesa,padding:d(5),paddingBottom:0,width:d(160),marginHorizontal:-d(7)}]}>
      <View><Image source={e.img} style={{width:sel?d(146):d(138),height:sel?d(132):d(124),borderRadius:d(20)}}/>{sel&&<Marca/>}</View>
      <Text numberOfLines={1} style={{fontSize:d(22),color:sel?'#fff':ink,fontWeight:sel?'800':'500',marginTop:d(8),marginBottom:sel?d(8):0}}>{e.nome}</Text></Pressable>})}</View></Cartao>;

  const Prop=<View style={{flexDirection:'row',marginHorizontal:d(20),marginTop:d(20),gap:d(16)}}>
    <Cartao estilo={{flex:1.2,paddingHorizontal:d(18)}}><View style={{flexDirection:'row',alignItems:'center',marginBottom:d(16),paddingLeft:d(24)}}><Ico src={I.recorte} t={40}/><Text style={{fontSize:d(30),fontWeight:'800',color:ink,marginLeft:d(14)}}>Proporção</Text></View>
      <View style={{flexDirection:'row',justifyContent:'space-between'}}>{PROPORCOES.map(r=>{const sel=r===p.proporcao;const [a,b]=r.split(':').map(Number);const k=d(44)/Math.max(a,b);return <Pressable key={r} testID={'ilustrar-proporcao-'+r} accessibilityRole="radio" accessibilityLabel={'Proporção '+r} accessibilityState={{checked:sel}} onPress={()=>p.onProporcao(r)}
        style={[vidro,{width:d(86),height:d(108),borderRadius:d(20),alignItems:'center',justifyContent:'center'},sel&&turquesa]}>
        {sel&&<Reflexo r={d(16)}/>}<View style={{width:a*k,height:b*k,borderWidth:d(3.5),borderColor:sel?'#fff':ink,borderRadius:d(7)}}/><Text style={{fontSize:d(23),color:sel?'#fff':ink,marginTop:d(10),fontWeight:'600'}}>{r}</Text></Pressable>})}</View></Cartao>
    <Cartao estilo={{flex:1,paddingHorizontal:d(16)}}><View style={{flexDirection:'row',alignItems:'center',marginBottom:d(12),paddingLeft:d(12)}}><Ico src={I.foto} t={40}/><Text numberOfLines={1} adjustsFontSizeToFit style={{flex:1,fontSize:d(26),fontWeight:'800',color:ink,marginLeft:d(12)}}>Imagem de referência</Text></View>
      <Pressable testID="ilustrar-referencia" accessibilityRole="button" accessibilityLabel={p.referencia?'Trocar imagem de referência':'Enviar imagem de referência'} onPress={()=>p.onAcao('referencia')}
        style={{borderWidth:d(2.5),borderStyle:'dashed',borderColor:'#7d93a3',borderRadius:d(22),height:d(124),alignItems:'center',justifyContent:'center',overflow:'hidden',flexDirection:'row'}}>
        {p.referencia?<><Image source={{uri:p.referencia}} style={{width:d(104),height:d(104),borderRadius:d(14)}}/><Text style={{fontSize:d(21),color:ink,marginLeft:d(12),flexShrink:1}}>{'Referência\nescolhida'}</Text></>
          :<View style={{alignItems:'center'}}><Ico src={I.nuvem} t={50}/><Text style={{fontSize:d(21.5),color:ink,textAlign:'center',marginTop:d(4),lineHeight:d(27)}}>{'Enviar imagem\n(PNG, JPG, WEBP)'}</Text></View>}</Pressable>
      {p.referencia&&<Pressable testID="ilustrar-referencia-remover" accessibilityRole="button" accessibilityLabel="Remover imagem de referência" hitSlop={d(16)} onPress={()=>p.onAcao('removerReferencia')}
        style={{position:'absolute',right:d(18),bottom:d(18),width:d(44),height:d(44),borderRadius:d(22),backgroundColor:'rgba(11,34,51,.8)',alignItems:'center',justifyContent:'center'}}><Text style={{color:'#fff',fontSize:d(26),fontWeight:'800',marginTop:-d(3)}}>×</Text></Pressable>}</Cartao></View>;

  const Gerar=<Pressable testID="ilustrar-gerar" accessibilityRole="button" accessibilityLabel="Gerar imagem" disabled={p.ocupado} onPress={()=>p.onAcao('gerar')}
    style={[turquesa,{alignSelf:'center',marginTop:d(26),width:d(706),height:d(98),borderRadius:d(49),flexDirection:'row',alignItems:'center',justifyContent:'center',opacity:p.ocupado?.65:1}]}>
    <Reflexo r={d(45)}/><Image source={I.brilho} style={{width:d(62),height:d(58),tintColor:'#fff'}} resizeMode="contain"/><Text style={{fontSize:d(42),color:'#fff',fontWeight:'800',marginLeft:d(18)}}>{p.ocupado?'Gerando…':'Gerar imagem'}</Text></Pressable>;

  const Botao=({src,txt,a,cheio,id,seta}:{src:ImageSourcePropType;txt:string;a:Acao;cheio?:boolean;id:string;seta?:boolean})=><Pressable testID={id} accessibilityRole="button" accessibilityLabel={txt} onPress={()=>p.onAcao(a)}
    style={({pressed})=>[{flex:1,height:d(cheio||seta?100:84),borderRadius:d(50),flexDirection:'row',alignItems:'center',justifyContent:'center'},cheio?turquesa:vidro,pressed&&{opacity:.75}]}>
    {cheio&&<Reflexo r={d(46)}/>}<Image source={src} style={{width:d(cheio||seta?46:40),height:d(cheio||seta?46:40)}} resizeMode="contain"/>
    <Text style={{fontSize:d(cheio||seta?38:30),color:cheio?'#fff':ink,fontWeight:cheio||seta?'800':'600',marginLeft:d(18)}}>{txt}</Text>
    {seta&&<Text style={{position:'absolute',right:d(40),fontSize:d(30),color:ink,fontWeight:'700'}}>⌄</Text>}</Pressable>;
  const Resultados=<Cartao estilo={{marginHorizontal:d(20),marginTop:d(26),paddingHorizontal:d(16)}}>
    <View style={{flexDirection:'row',alignItems:'center',marginBottom:d(14),paddingLeft:d(18)}}><Ico src={I.foto} t={40}/><Text style={{fontSize:d(28),fontWeight:'800',color:ink,marginLeft:d(14),flex:1}}>Resultados da geração</Text>
      <Text style={{fontSize:d(21),color:cinza}}>{p.infoResultados??(p.resultados.length+' '+(p.resultados.length===1?'imagem':'imagens'))}</Text></View>
    {p.resultados.length?<View style={{flexDirection:'row',gap:d(12)}}>{p.resultados.map((r,i)=>{const sel=i===p.selecionado;return <Pressable key={i} testID={'ilustrar-resultado-'+i} accessibilityRole="button" accessibilityLabel={'Resultado '+(i+1)} accessibilityState={{selected:sel}} onPress={()=>p.onSelecionar(i)}
      style={[{flex:1,maxWidth:d(224),borderRadius:d(22),padding:d(4)},sel&&{backgroundColor:'#29c1c8',shadowColor:'#00b3bb',shadowOpacity:.5,shadowRadius:d(10)}]}><Image source={r} style={{width:'100%',aspectRatio:1.21,borderRadius:d(18)}}/>{sel&&<Marca t={38}/>}</Pressable>})}</View>
      :<View style={{height:d(184),borderRadius:d(22),backgroundColor:'rgba(255,255,255,.45)',alignItems:'center',justifyContent:'center',paddingHorizontal:d(30)}}><Text style={{fontSize:d(24),color:cinza,textAlign:'center'}}>{p.mensagem||'Suas imagens aparecem aqui.'}</Text></View>}
    <View style={{flexDirection:'row',gap:d(24),marginTop:d(22),marginBottom:d(4),paddingHorizontal:d(14)}}><Botao id="ilustrar-variar" src={I.variar} txt="Variar" a="variar"/><Botao id="ilustrar-editar" src={I.editar} txt="Editar" a="editar"/><Botao id="ilustrar-aprimorar" src={I.aprimorar} txt="Aprimorar" a="aprimorar"/></View></Cartao>;
  const Rodape=<View style={{flexDirection:'row',gap:d(24),marginHorizontal:d(34),marginTop:d(24),marginBottom:d(34)}}><Botao id="ilustrar-salvar" src={I.salvar} txt="Salvar" a="salvar" cheio/><Botao id="ilustrar-exportar" src={I.exportar} txt="Exportar" a="exportar" seta/></View>;
  const fundo=<Image source={I.fundo} resizeMode="cover" style={StyleSheet.absoluteFill}/>;
  if(!deitada) return <View style={s.raiz}>{fundo}<ScrollView contentContainerStyle={{alignItems:'center',paddingBottom:d(10)}}><View style={{width:col}}>{Topo}{Titulo}{Prompt}{Estilo}{Prop}{Gerar}{Resultados}{Rodape}</View></ScrollView></View>;
  return <View style={s.raiz}>{fundo}<ScrollView contentContainerStyle={{flexDirection:'row',justifyContent:'center',gap:d(30),paddingVertical:d(10)}}>
    <View style={{width:col}}>{Topo}{Titulo}{Prompt}{Estilo}{Prop}{Gerar}</View>
    <View style={{width:col,paddingTop:d(150)}}>{Resultados}{Rodape}</View></ScrollView></View>;
}
const s=StyleSheet.create({raiz:{flex:1,backgroundColor:'#dff1f5'}});
