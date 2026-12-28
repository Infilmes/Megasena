// Área de trabalho do Criar meu PDF Animado (tela aprovada 02-criar-pdf-animado.png):
// coluna "Páginas (N)" com miniaturas numeradas, página grande no meio com ‹ › e ampliar,
// coluna de ferramentas (Animar, Ilustrar, Texto Animado, Elementos 3D, Links Interativos, Botões)
// e a linha do tempo (▶, tempo, faixa de miniaturas, +). Tamanhos em unidades da arte (u = largura/941).
import React,{useEffect,useMemo,useRef,useState} from 'react';import {View,Text,Pressable,ScrollView,StyleSheet,Modal,SafeAreaView,Image,type ImageSourcePropType} from 'react-native';import {PdfPage,usePdfDocument} from 'react-native-pdf-jsi';import {localPDFPath} from './nativeReaderIdentity';import {pageGroup} from './creatorPageList';import {pagePreviewWindow} from './approvedWorkspaceModel';import PageEffectSurface from './PageEffectSurface';import {pageEffectFor,type PageEffect} from './pageEffects';import {PAGE_PLAYBACK_MS,formatClock,playbackPositionMs,playbackStep,playbackTotalMs} from './pdfAnimadoPlayback';import TextoAnimadoSobre from './TextoAnimadoSobre';import type {TextoAnimado} from './textoAnimado';
type Group=ReturnType<typeof pageGroup>;
const P={
 animar:require('./assets/approved/pdf-pecas/animar-branco.png'),ilustrar:require('./assets/approved/pdf-pecas/ferr-ilustrar.png'),texto:require('./assets/approved/pdf-pecas/ferr-texto.png'),
 cubo:require('./assets/approved/pdf-pecas/ferr-3d.png'),link:require('./assets/approved/pdf-pecas/ferr-link.png'),botoes:require('./assets/approved/pdf-pecas/ferr-botoes.png'),
 ampliar:require('./assets/approved/pdf-pecas/ampliar.png'),play:require('./assets/approved/pdf-pecas/play-branco.png'),mais:require('./assets/approved/pdf-pecas/mais.png'),
};
const ink='#0b2233',teal='#0f9ea6',tealEscuro='#0b7f87';
export default function PDFWorkspace({uri,count,group,busy,onSelect,onGroup,onTool,onLinks,onButtons,onText,effect=null,effectKey=0,effects=[],onAdd,u=0.42,textos=[],textoVisita=''}:{effect?:PageEffect|null;effectKey?:number;effects?:PageEffect[];onAdd?:()=>void;uri:string;count:number;group:Group;busy:boolean;onSelect:(n:number)=>void;onGroup:(n:number)=>void;onTool:(x:'animation'|'illustrate'|'spatial')=>void;onLinks:()=>void;onButtons:()=>void;onText?:()=>void;u?:number;textos?:TextoAnimado[];textoVisita?:string}){
 const [full,setFull]=useState(false),source=useMemo(()=>({filePath:localPDFPath(uri)}),[uri]);const {document}=usePdfDocument(source);const active=group.active,valid=!!document&&document.pageCount===count;
 const window=pagePreviewWindow(count,group.start,group.end,active);
 // Linha do tempo: reproduz o documento página a página, com o efeito de entrada de cada página.
 const [playing,setPlaying]=useState(false),[within,setWithin]=useState(0),activeRef=useRef(active),withinRef=useRef(0),fromTimer=useRef<number|null>(null);
 useEffect(()=>{activeRef.current=active;if(fromTimer.current!==active){withinRef.current=0;setWithin(0)}fromTimer.current=null},[active]);
 useEffect(()=>{if(busy||!valid)setPlaying(false)},[busy,valid]);
 useEffect(()=>{if(!playing)return;let last=Date.now();const timer=setInterval(()=>{const now=Date.now(),next=playbackStep(activeRef.current??1,withinRef.current,now-last,count);last=now;withinRef.current=next.withinMs;setWithin(next.withinMs);if(next.page!==activeRef.current){fromTimer.current=next.page;activeRef.current=next.page;onSelect(next.page)}if(next.ended)setPlaying(false)},200);return()=>clearInterval(timer)},[playing,count]);
 function togglePlay(){if(playing){setPlaying(false);return}if((active??1)>=count&&withinRef.current>=PAGE_PLAYBACK_MS){withinRef.current=0;setWithin(0);fromTimer.current=1;activeRef.current=1;onSelect(1)}else if(!active){activeRef.current=1;onSelect(1)}setPlaying(true)}
 const total=playbackTotalMs(count),position=playbackPositionMs(active??1,within,count),shown=playing?pageEffectFor(effects,count,(active??1)-1):effect;
 const fs=(n:number,min:number)=>Math.max(n*u,min),z=(n:number)=>n*u;
 // A página ocupa a coluna do meio (as setas ficam por cima das bordas, como na arte) e mantém a proporção da arte.
 const [larguraCentro,setLarguraCentro]=useState(0),pageW=Math.max(0,Math.min(larguraCentro-Math.max(z(52),30)*.9,z(420))),pageH=pageW*500/350;
 // Botão redondo de vidro (‹ › da página, ampliar, +).
 const redondo=(label:string,fn:()=>void,disabled:boolean,conteudo:React.ReactNode,tam=56,testID?:string)=><Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={fn} hitSlop={8} style={[s.redondo,{width:Math.max(z(tam),30),height:Math.max(z(tam),30),borderRadius:Math.max(z(tam),30)/2},disabled&&{opacity:.4}]}>{conteudo}</Pressable>;
 const seta=(t:string)=><Text style={{fontSize:fs(34,18),color:ink,fontWeight:'600',marginTop:-2}}>{t}</Text>;
 const thumb=(n:number,wide=false)=><Pressable key={n} accessibilityRole="button" accessibilityLabel={'Selecionar página '+n} accessibilityState={{selected:n===active}} disabled={busy} onPress={()=>onSelect(n)} style={wide?[s.tira,{width:Math.max(z(104),46),height:Math.max(z(62),30),borderRadius:z(12)},n===active&&s.tiraSel]:[s.thumb,{borderRadius:z(26),padding:z(8),gap:z(8)},n===active&&s.thumbSel]}>
  {!wide&&<View style={[s.num,{width:Math.max(z(36),16),height:Math.max(z(36),16),borderRadius:Math.max(z(36),16)/2},n===active&&{backgroundColor:tealEscuro}]}><Text style={{fontSize:fs(24,10),fontWeight:'700',color:n===active?'#fff':ink}}>{n}</Text></View>}
  <View style={{flex:wide?undefined:1,height:wide?'100%':z(140),width:wide?'100%':undefined,backgroundColor:'#fff',borderRadius:z(6),overflow:'hidden'}}>{valid&&document&&<PdfPage document={document} page={n-1} style={{height:'100%',width:'100%'}}/>}</View></Pressable>;
 const ferramenta=(label:string,rotulo:string,icone:ImageSourcePropType,fn:()=>void,principal=false,testID?:string)=><Pressable testID={testID} key={label} accessibilityRole="button" accessibilityLabel={label} disabled={busy||!active} onPress={fn} style={[s.ferr,{borderRadius:z(30),minHeight:Math.max(z(62),36),paddingHorizontal:Math.max(z(16),6),gap:Math.max(z(14),5)},principal&&s.ferrPrincipal,(busy||!active)&&{opacity:.4}]}><Image source={icone} resizeMode="contain" style={{width:Math.max(z(42),16),height:Math.max(z(42),16),tintColor:principal?'#ffffff':undefined}}/><Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.8} style={{flex:1,fontSize:fs(19,10),lineHeight:fs(22,12),color:principal?'#fff':ink,fontWeight:principal?'700':'500'}}>{rotulo}</Text></Pressable>;
 return <View style={{gap:z(22)}}>
  <View style={[s.colunas,{gap:z(14)}]}>
   <View style={[s.vidro,{width:Math.max(z(212),82),borderRadius:z(30),padding:z(12),gap:z(10)}]}>
    <Text style={{fontSize:fs(22,11),fontWeight:'700',color:ink,paddingLeft:z(10)}}>Páginas ({count})</Text>
    {group.groups>1&&<View style={s.linha}>{redondo('Páginas anteriores',()=>onGroup(group.current-1),busy||group.current===0,seta('‹'),40)}<Text style={{fontSize:fs(16,9),color:ink}}>{group.start}–{group.end}</Text>{redondo('Próximas páginas',()=>onGroup(group.current+1),busy||group.current+1>=group.groups,seta('›'),40)}</View>}
    <ScrollView style={{maxHeight:z(470)}} contentContainerStyle={{gap:z(10)}} nestedScrollEnabled>{group.pages.map(n=>thumb(n))}</ScrollView>
   </View>
   <View style={s.centro} onLayout={e=>setLarguraCentro(e.nativeEvent.layout.width)}>
    <View style={[s.pagina,{width:pageW,height:pageH,borderRadius:z(20)}]}>
     {valid&&active&&document&&pageW>0?<PageEffectSurface visitKey={active+':'+effectKey+':'+(playing?'play':'edit')} effect={shown} style={{height:pageH,width:pageW,flexGrow:0,flexShrink:0,flexBasis:'auto'}}><PdfPage document={document} page={active-1} style={{height:pageH,width:pageW}}/><TextoAnimadoSobre itens={textos} visita={active+':'+textoVisita+':'+effectKey+':'+(playing?'p':'e')}/></PageEffectSurface>:<Text style={[s.aguarda,{fontSize:fs(18,11)}]}>Aguardando página original.</Text>}
     <View style={{position:'absolute',right:z(10),bottom:z(10)}}>{redondo('Ampliar',()=>setFull(true),!valid||!active,<Image source={P.ampliar} style={{width:Math.max(z(34),16),height:Math.max(z(34),16)}}/>,56,'pdf-ampliar')}</View>
    </View>
    <View style={[s.setaLado,{left:0,top:pageH/2-Math.max(z(52),30)/2}]}>{redondo('Página anterior',()=>onSelect((active??1)-1),busy||!active||active<=1,seta('‹'),52,'pdf-pagina-anterior')}</View>
    <View style={[s.setaLado,{right:0,top:pageH/2-Math.max(z(52),30)/2}]}>{redondo('Próxima página',()=>onSelect((active??1)+1),busy||!active||active>=count,seta('›'),52,'pdf-pagina-proxima')}</View>
   </View>
   <View style={[s.vidro,{width:Math.max(z(190),112),borderRadius:z(30),padding:z(8),gap:z(12)}]}>
    {ferramenta('Animar','Animar',P.animar,()=>onTool('animation'),true,'pdf-ferr-animar')}
    {ferramenta('Ilustrar','Ilustrar',P.ilustrar,()=>onTool('illustrate'),false,'pdf-ferr-ilustrar')}
    {ferramenta('Texto animado','Texto Animado',P.texto,()=>onText?onText():onTool('animation'),false,'pdf-ferr-texto')}
    {ferramenta('Elementos 3D','Elementos 3D',P.cubo,()=>onTool('spatial'),false,'pdf-ferr-3d')}
    {ferramenta('Links interativos','Links Interativos',P.link,onLinks,false,'pdf-ferr-links')}
    {ferramenta('Botões','Botões',P.botoes,onButtons,false,'pdf-ferr-botoes')}
   </View>
  </View>
  <View style={[s.vidro,s.linha,{borderRadius:z(46),padding:z(14),gap:z(14)}]}>
   <Pressable testID="pdf-linha-tempo-play" accessibilityRole="button" accessibilityLabel={playing?'Pausar reprodução do PDF':'Reproduzir o PDF página a página'} disabled={busy||!valid} onPress={togglePlay} style={[s.play,{width:Math.max(z(74),36),height:Math.max(z(74),36),borderRadius:Math.max(z(74),36)/2},(busy||!valid)&&{opacity:.4}]}>{playing?<Text style={{color:'#fff',fontSize:fs(26,14),fontWeight:'800'}}>❚❚</Text>:<Image source={P.play} style={{width:Math.max(z(30),14),height:Math.max(z(30),14),marginLeft:z(4)}}/>}</Pressable>
   <Text accessibilityLiveRegion="polite" style={{fontSize:fs(19,10),color:ink}}>{formatClock(position)} / <Text style={{fontWeight:'700'}}>{formatClock(total)}</Text></Text>
   <View style={{flex:1,minWidth:z(200),gap:z(8)}}>
    <View style={[s.trilho,{height:Math.max(z(6),3)}]}><View style={[s.cheio,{width:(total?Math.min(100,position/total*100):0)+'%'}]}/><View style={[s.botaoTrilho,{left:(total?Math.min(100,position/total*100):0)+'%',width:Math.max(z(26),12),height:Math.max(z(26),12),borderRadius:Math.max(z(26),12)/2,marginLeft:-Math.max(z(26),12)/2,top:-Math.max(z(10),4.5)}]}/></View>
    <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={[s.linha,{gap:z(14)}]}>{window.map(n=>thumb(n,true))}</ScrollView>
   </View>
   {onAdd&&redondo('Adicionar conteúdo à página selecionada',()=>{setPlaying(false);onAdd()},busy||!active,<Image source={P.mais} style={{width:Math.max(z(32),15),height:Math.max(z(32),15)}}/>,60,'pdf-linha-tempo-mais')}
  </View>
  <Modal visible={full} onRequestClose={()=>setFull(false)}><SafeAreaView style={s.full}><Pressable accessibilityRole="button" accessibilityLabel="Fechar ampliação" onPress={()=>setFull(false)} style={s.fechar}><Text style={{color:ink,fontSize:16,fontWeight:'700'}}>‹  Fechar ampliação</Text></Pressable>{full&&valid&&active&&document&&<View style={{flex:1}}><PdfPage document={document} page={active-1} style={{flex:1,width:'100%'}}/><TextoAnimadoSobre itens={textos} visita={'ampliada:'+active+':'+textoVisita}/></View>}</SafeAreaView></Modal>
 </View>
}
const s=StyleSheet.create({
 vidro:{backgroundColor:'rgba(244,251,254,0.82)',borderWidth:1.5,borderColor:'#ffffff',shadowColor:'#2b7d8c',shadowOpacity:.14,shadowRadius:10,shadowOffset:{width:0,height:4},elevation:3},
 colunas:{flexDirection:'row',alignItems:'flex-start'},linha:{flexDirection:'row',alignItems:'center'},
 centro:{flex:1,alignItems:'center'},setaLado:{position:'absolute',zIndex:2},
 pagina:{backgroundColor:'#0b2233',overflow:'hidden',borderWidth:2,borderColor:'#ffffff',alignItems:'center',justifyContent:'center',shadowColor:'#0b2233',shadowOpacity:.25,shadowRadius:12,elevation:6},
 aguarda:{color:'#fff',textAlign:'center',padding:8},
 redondo:{backgroundColor:'rgba(255,255,255,0.92)',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#ffffff',shadowColor:'#2b7d8c',shadowOpacity:.2,shadowRadius:6,elevation:3},
 thumb:{flexDirection:'row',alignItems:'center',backgroundColor:'rgba(255,255,255,0.55)',borderWidth:2,borderColor:'transparent'},
 thumbSel:{borderColor:'#5fe0e4',backgroundColor:'rgba(160,240,240,0.45)',shadowColor:'#00c2c8',shadowOpacity:.5,shadowRadius:8},
 num:{alignItems:'center',justifyContent:'center'},
 tira:{backgroundColor:'#fff',overflow:'hidden',borderWidth:2,borderColor:'transparent'},tiraSel:{borderColor:teal,shadowColor:'#00c2c8',shadowOpacity:.6,shadowRadius:6},
 ferr:{flexDirection:'row',alignItems:'center',backgroundColor:'rgba(255,255,255,0.7)',borderWidth:1,borderColor:'#ffffff'},
 ferrPrincipal:{backgroundColor:teal,borderColor:'#7ff0ee',shadowColor:'#00c2c8',shadowOpacity:.6,shadowRadius:10,elevation:5},
 play:{backgroundColor:teal,alignItems:'center',justifyContent:'center',shadowColor:'#00c2c8',shadowOpacity:.6,shadowRadius:8,elevation:5},
 trilho:{borderRadius:3,backgroundColor:'#d0e4ec'},cheio:{height:'100%',borderRadius:3,backgroundColor:teal},botaoTrilho:{position:'absolute',backgroundColor:teal,borderWidth:2,borderColor:'#fff'},
 full:{flex:1,backgroundColor:'#ffffff'},fechar:{padding:14}
});
