import {sombrear} from './pmi/sombra';
import React,{useEffect,useRef,useState} from 'react';
import {Image,Pressable,StatusBar,View,type ImageSourcePropType,type ViewStyle} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {AcoesFinais,Aviso as Faixa,Cabecalho,CampoPedido,Grade,Icone,Redondo,Secao,T,Tela,TituloTela,Tracejado,Botao,cor,fundos,por,usePmi} from './pmi/kit';
import {ArteEstilo} from './pmi/ilustrar';
import {NotificationsPanel} from './StudioHome';
import {avisosAtuais,assinarAvisos,lerTodos,naoLidos,type Aviso} from './studioNotifications';
// Página do Ilustrar com a identidade PMI: componentes reais em três composições (celular, tablet e computador).
// Só apresentação: a lógica e o motor ficam em IlustrarTela, que conversa com esta página pelas mesmas props de antes.
export const ESTILOS:{nome:string;img:ImageSourcePropType}[]=[
  {nome:'Realista',img:require('./assets/approved/ilustrar-pecas/estilo-realista.jpg')},{nome:'Cinemático',img:require('./assets/approved/ilustrar-pecas/estilo-cinematico.jpg')},
  {nome:'3D',img:require('./assets/approved/ilustrar-pecas/estilo-3d.jpg')},{nome:'Ilustração',img:require('./assets/approved/ilustrar-pecas/estilo-ilustracao.jpg')},
  {nome:'Arte Digital',img:require('./assets/approved/ilustrar-pecas/estilo-arte-digital.jpg')},{nome:'Aquarela',img:require('./assets/approved/ilustrar-pecas/estilo-aquarela.jpg')}];
export const PROPORCOES=['9:16','16:9','1:1','4:5','3:4'];
export type Acao='voltar'|'ajuda'|'microfone'|'referencia'|'removerReferencia'|'enviar'|'gerar'|'verMais'|'variar'|'editar'|'aprimorar'|'salvar'|'exportar';
type Props={prompt:string;onPrompt:(t:string)=>void;estilo:string;onEstilo:(e:string)=>void;proporcao:string;onProporcao:(r:string)=>void;
  resultados:ImageSourcePropType[];selecionado:number;onSelecionar:(i:number)=>void;referencia?:string|null;ocupado?:boolean;mensagem?:string;onAcao:(a:Acao)=>void;
  /** Estilo escolhido em "Ver mais" (fora dos 6 da página): aparece no lugar do sexto, com a miniatura dele. */
  estiloExtra?:{nome:string;img:ImageSourcePropType}|null;
  /** Texto de "Resultados da geração" (ex.: "4 imagens • Hoje, 21:37"). */
  infoResultados?:string;ouvindo?:boolean;
  /** Folhas e avisos da tela, desenhados por cima com as medidas da PMI. */
  sobre?:React.ReactNode;onFecharMensagem?:()=>void};
export default function IlustrarLimpo(p:Props){
  const [avisos,setAvisos]=useState<readonly Aviso[]>(avisosAtuais()),[sino,setSino]=useState(false);
  useEffect(()=>{setAvisos(avisosAtuais());return assinarAvisos(l=>setAvisos(l))},[]);
  return <Tela testID="ilustrar-rolagem" sobre={<><StatusBar barStyle="dark-content"/><NotificationsPanel visible={sino} avisos={avisos} onClose={()=>setSino(false)}/>{!!p.mensagem&&<Mensagem texto={p.mensagem} onFechar={p.onFecharMensagem}/>}{p.sobre}</>}>
    <Cabecalho testVoltar="ilustrar-voltar" testSino="ilustrar-sino" onVoltar={()=>p.onAcao('voltar')} onSino={()=>{setSino(true);lerTodos()}} novos={naoLidos(avisos)}/><Pagina {...p}/></Tela>;
}
/** Aviso por cima da tela; toque para fechar. */
function Mensagem({texto,onFechar}:{texto:string;onFechar?:()=>void}){const m=usePmi(),inset=useSafeAreaInsets(),fechar=useRef(onFechar);fechar.current=onFechar;
  // Some sozinha depois de um tempo para não cobrir Salvar e Exportar.
  useEffect(()=>{const k=setTimeout(()=>fechar.current?.(),/instalado e conferido|Faltou|caiu|insuficiente|defeito/.test(texto)?30000:9000);return()=>clearTimeout(k)},[texto]);return <View pointerEvents="box-none" style={{position:'absolute',left:m.margem,right:m.margem,top:inset.top+m.d(124),alignItems:'center'}}><View style={{maxWidth:m.d(720)}}><Faixa testID="ilustrar-aviso" texto={texto} onFechar={onFechar}/></View></View>}
function Pagina(p:Props){
  const m=usePmi(),largo=m.formato==='desktop',a=p.onAcao;
  const vistos=p.estiloExtra?[...ESTILOS.slice(0,5),p.estiloExtra]:ESTILOS;
  const ajuda=<Redondo testID="ilustrar-ajuda" t={por(m,40,42,50)} icone="ajuda" rotulo="Ajuda" onPress={()=>a('ajuda')}/>;
  const campo=<CampoPedido rotulo="Descreva sua imagem" placeholder="Descreva sua imagem…" valor={p.prompt} onMudar={p.onPrompt} onEnviar={()=>{if(!p.ocupado)a('enviar')}} onMicrofone={()=>a('microfone')} ouvindo={p.ouvindo} testIDs={{campo:'ilustrar-campo',microfone:'ilustrar-microfone',enviar:'ilustrar-enviar'}} rotuloEnviar="Enviar" rotuloMicrofone="Entrada por voz" limite={2000}
    extra={p.referencia?<Pressable testID="ilustrar-referencia-campo" accessibilityRole="button" accessibilityLabel="Imagem de referência" onPress={()=>a('referencia')} style={{width:m.d(por(m,37,42,54)),height:m.d(por(m,37,42,54)),borderRadius:m.d(30),overflow:'hidden',borderWidth:1.5,borderColor:'#7ff0ec'}}><Image source={{uri:p.referencia}} style={{width:'100%',height:'100%'}}/></Pressable>
      :<Redondo testID="ilustrar-referencia-campo" t={por(m,37,42,54)} icone="imagem" rotulo="Imagem de referência" onPress={()=>a('referencia')}/>}/>;
  const estilo=<Secao icone="camadas" titulo="Estilo" style={{flexGrow:1}} direita={<Botao testID="ilustrar-ver-mais" icone="avancar" rotulo="Ver mais" onPress={()=>a('verMais')} style={{paddingHorizontal:m.d(13)}}/>}>
    <Grade cols={3} vao={m.d(por(m,8,8,9))}>{vistos.map((e,i)=>{const sel=e.nome===p.estilo;return <Pressable key={e.nome} testID={'ilustrar-estilo-'+e.nome} accessibilityRole="radio" accessibilityLabel={'Estilo '+e.nome} accessibilityState={{checked:sel}} onPress={()=>p.onEstilo(e.nome)}
      style={({pressed})=>[{borderRadius:m.d(13),padding:m.d(4),borderWidth:1.6,borderColor:sel?'#5fe6e4':'rgba(255,255,255,0.9)',backgroundColor:sel?'#bdf6f3':'rgba(255,255,255,0.5)'} as ViewStyle,pressed&&{opacity:.75}]}>
      {p.estiloExtra&&i===5?<Image source={e.img} resizeMode="cover" style={{width:'100%',aspectRatio:1.3,borderRadius:m.d(10)}}/>:<ArteEstilo nome={e.nome}/>}
      <T tam={por(m,12,11.5,13)} peso={sel?'700':'500'} numberOfLines={2} style={{textAlign:'center',marginVertical:m.d(4)}}>{e.nome}</T></Pressable>})}</Grade></Secao>;
  const proporcao=<Secao icone="cantos" titulo="Proporção"><View accessibilityRole="radiogroup" style={{flexDirection:'row',gap:m.d(6)}}>{PROPORCOES.map(r=>{const sel=r===p.proporcao,[x,y]=r.split(':').map(Number),k=m.d(17)/Math.max(x,y);return <Pressable key={r} testID={'ilustrar-proporcao-'+r} accessibilityRole="radio" accessibilityLabel={'Proporção '+r} accessibilityState={{checked:sel}} onPress={()=>p.onProporcao(r)}
      style={({pressed})=>[{flex:1,minWidth:0,minHeight:Math.max(46,m.d(54)),borderRadius:m.d(14),alignItems:'center',justifyContent:'center',gap:m.d(5),borderWidth:1.2,borderColor:sel?'#7ff0ec':cor.borda,backgroundColor:sel?cor.teal:'#eef9fd',backgroundImage:sel?fundos.teal:fundos.vidro,...sombrear('0 4px 12px rgba(44,112,132,0.14)')} as ViewStyle,pressed&&{opacity:.75}]}>
      <View style={{height:m.d(17),justifyContent:'center'}}><View style={{width:x*k,height:y*k,borderWidth:1.6,borderColor:sel?'#fff':cor.tinta,borderRadius:m.d(3)}}/></View><T tam={por(m,11.5,11.5,13)} peso="700" c={sel?'#fff':cor.tinta}>{r}</T></Pressable>})}</View></Secao>;
  const referencia=<Secao icone="imagem" titulo="Imagem de referência" style={{flexGrow:1}}>
    {p.referencia?<View style={{flexDirection:'row',alignItems:'center',gap:m.d(12)}}><Image accessibilityLabel="Referência escolhida" source={{uri:p.referencia}} resizeMode="cover" style={{width:m.d(84),height:m.d(84),borderRadius:m.d(12)}}/><View style={{flex:1,gap:m.d(7)}}><Botao testID="ilustrar-referencia" icone="imagem" rotulo="Trocar imagem de referência" onPress={()=>a('referencia')}/><Botao testID="ilustrar-referencia-remover" icone="fechar" rotulo="Remover imagem de referência" onPress={()=>a('removerReferencia')}/></View></View>
      :<Tracejado testID="ilustrar-referencia" icone="compartilhar" altura={por(m,92,92,90)} texto={'Enviar imagem\nPNG, JPG, WEBP'} onPress={()=>a('referencia')}/>}</Secao>;
  const gerar=<Botao testID="ilustrar-gerar" grande teal icone="brilho" rotulo={p.ocupado?'Gerando…':'Gerar imagem'} desligado={p.ocupado} onPress={()=>a('gerar')}/>;
  const n=p.resultados.length,colunas=por(m,2,n>2&&m.w>=760?4:2,2);
  const acoesImagem=<Grade cols={3}>{[<Botao key="v" testID="ilustrar-variar" icone="copiar" rotulo="Variar" onPress={()=>a('variar')}/>,<Botao key="e" testID="ilustrar-editar" icone="ajustes" rotulo="Editar" onPress={()=>a('editar')}/>,<Botao key="a" testID="ilustrar-aprimorar" icone="brilho" rotulo="Aprimorar" onPress={()=>a('aprimorar')} style={{paddingHorizontal:m.d(4)}}/>]}</Grade>;
  const resultados=<Secao icone="imagem" titulo="Resultados da geração" style={{flexGrow:n&&!largo?0:1}}>
    <T tam={por(m,11.5,11.5,13)} c={cor.rotulo}>{n?(p.infoResultados??n+(n===1?' imagem':' imagens')):'As imagens criadas ficam guardadas neste aparelho.'}</T>
    {n?<View style={{flexGrow:1}}><Grade cols={Math.min(colunas,Math.max(1,n===1?1:colunas))} vao={m.d(por(m,8,9,12))} esticar={false}>{p.resultados.map((r,i)=>{const sel=i===p.selecionado;return <Pressable key={i} testID={'ilustrar-resultado-'+i} accessibilityRole="button" accessibilityLabel={'Resultado '+(i+1)} accessibilityState={{selected:sel}} onPress={()=>p.onSelecionar(i)}
        style={({pressed})=>[{borderRadius:m.d(16),borderWidth:3,borderColor:sel?'#2ccfd1':'transparent',overflow:'hidden',backgroundColor:'#cfe9f0'},pressed&&{opacity:.8}]}><Image source={r} resizeMode={n===1?'contain':'cover'} style={{width:'100%',aspectRatio:n===1?por(m,1.1,1.7,1.45):por(m,1.21,colunas===4?.9:1.21,1.4)}}/>
        {sel&&<View style={{position:'absolute',top:m.d(8),right:m.d(8),width:m.d(30),height:m.d(30),borderRadius:m.d(15),backgroundColor:cor.teal,borderWidth:2,borderColor:'#fff',alignItems:'center',justifyContent:'center'}}><Icone nome="certo" t={m.d(17)} cor="#fff" traco={2.6}/></View>}</Pressable>})}</Grade></View>
      :<View style={{flexGrow:1,minHeight:m.d(por(m,170,210,420)),borderRadius:m.d(16),borderWidth:1.2,borderColor:'#fff',backgroundColor:'rgba(255,255,255,0.4)',alignItems:'center',justifyContent:'center',gap:m.d(10),padding:m.d(20)}}><Icone nome="imagem" t={m.d(por(m,38,44,64))} cor="#5fb4bd" traco={1.2}/><T tam={por(m,13.5,14,18)} peso="700" style={{textAlign:'center'}}>Suas imagens aparecem aqui.</T><T tam={por(m,12,12,15)} c={cor.apoio} style={{textAlign:'center',maxWidth:m.d(460)}}>Descreva a imagem, escolha o estilo e a proporção e toque em Gerar imagem.</T></View>}
    {acoesImagem}</Secao>;
  const finais=<AcoesFinais itens={[{rotulo:'Salvar',icone:'salvar',testID:'ilustrar-salvar',onPress:()=>a('salvar')},{rotulo:'Exportar',icone:'compartilhar',teal:true,testID:'ilustrar-exportar',onPress:()=>a('exportar')}]}/>;
  return <><TituloTela icone="imagem" titulo="Ilustrar" sub="Crie imagens únicas e profissionais com inteligência artificial." acoes={ajuda}/>{campo}
    {m.formato==='celular'?<>{estilo}{proporcao}{referencia}{gerar}{resultados}</>
    :largo?<View style={{flexDirection:'row',gap:m.vao,flexGrow:1}}><View style={{flex:29,minWidth:0,gap:m.vao}}>{estilo}{proporcao}{referencia}{gerar}</View><View style={{flex:71,minWidth:0}}>{resultados}</View></View>
    :<><View style={{flexDirection:'row',gap:m.vao}}><View style={{flex:1,minWidth:0}}>{estilo}</View><View style={{flex:1,minWidth:0,gap:m.vao}}>{proporcao}{referencia}{gerar}</View></View>{resultados}</>}
    {finais}</>;
}
