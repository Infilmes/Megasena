// Estúdio (tela inicial da PMI). Componentes reais em três composições: celular, tablet e computador/TV.
import {sombrear} from './pmi/sombra';
import React,{useEffect,useRef,useState} from 'react';
import {Modal,SafeAreaView,ScrollView,View,Text,Pressable,StyleSheet,Image,StatusBar,type ImageSourcePropType,type ViewStyle} from 'react-native';
import {studioEntries,type StudioRoute} from './studioNavigation';
import {palette} from './ApprovedGlass';
import {explicitIllustrationPrompt} from './approvedStudioModel';
import {rotearPrompt,AJUDA_PROMPT} from './studioPromptRouter';
import {entregarPedido} from './studioHandoff';
import {avisosAtuais,assinarAvisos,lerTodos,limparAvisos,naoLidos,quando,type Aviso} from './studioNotifications';
import {comecarDitado,type Ditado} from './dictationNative';
import {Tela,Cabecalho,CampoPedido,BarraInferior,Grade,Icone,SeloTeal,T,Aviso as Faixa,cor,fundos,por,usePmi,type NomeIcone} from './pmi/kit';
import EscolhaIdioma from './pmi/idiomaEscolha';
import type {ParteEstacao} from './estacaoProjeto';
type Navigate=(route:StudioRoute)=>void;
function NavigationEntries({onNavigate,omit}:{onNavigate:Navigate;omit?:StudioRoute}){return <>{studioEntries.filter(x=>x.route!==omit).map(x=><Pressable key={x.route} accessibilityRole="button" accessibilityLabel={x.label} style={s.menuItem} onPress={()=>onNavigate(x.route)}><Text style={s.label}>{x.label}</Text></Pressable>)}</>}
export function StudioDrawer({visible,onClose,onNavigate}:{visible:boolean;onClose:()=>void;onNavigate:Navigate}){return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}><View style={s.scrim}><SafeAreaView accessibilityViewIsModal style={s.drawer}><ScrollView contentContainerStyle={s.content}><Text accessibilityRole="header" style={s.title}>Menu</Text><Pressable accessibilityRole="button" accessibilityLabel="Fechar menu" onPress={onClose} style={s.menuItem}><Text style={s.label}>Fechar</Text></Pressable><NavigationEntries onNavigate={onNavigate}/><View style={{gap:8,marginTop:6}}><T peso="700">Idioma</T><EscolhaIdioma/></View></ScrollView></SafeAreaView><Pressable accessibilityRole="button" accessibilityLabel="Fechar menu lateral" style={s.outside} onPress={onClose}/></View></Modal>}
export function NotificationsPanel({visible,avisos,onClose}:{visible:boolean;avisos:readonly Aviso[];onClose:()=>void}){const agora=new Date();return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}><View style={s.scrim}><Pressable accessibilityRole="button" accessibilityLabel="Fechar avisos" style={s.outside} onPress={onClose}/><SafeAreaView accessibilityViewIsModal style={s.drawer}><ScrollView contentContainerStyle={s.content}><Text accessibilityRole="header" style={s.title}>Avisos</Text>{avisos.length===0&&<Text style={s.label}>Nenhum aviso por enquanto. Quando uma exportação terminar ou um livro entrar na biblioteca, aparece aqui.</Text>}{avisos.map(a=><View key={a.id} accessible accessibilityLabel={a.titulo+'. '+a.texto+'. '+quando(a.em,agora)} style={[s.menuItem,a.tipo==='erro'&&s.avisoErro]}><Text style={s.avisoTitulo}>{a.tipo==='sucesso'?'✓ ':a.tipo==='erro'?'! ':''}{a.titulo}</Text>{!!a.texto&&<Text style={s.avisoTexto}>{a.texto}</Text>}<Text style={s.avisoQuando}>{quando(a.em,agora)}</Text></View>)}{avisos.length>0&&<Pressable accessibilityRole="button" onPress={limparAvisos} style={s.menuItem}><Text style={s.label}>Limpar avisos</Text></Pressable>}<Pressable accessibilityRole="button" onPress={onClose} style={s.menuItem}><Text style={s.label}>Fechar</Text></Pressable></ScrollView></SafeAreaView></View></Modal>}
export type DestinoInicio={rota:StudioRoute;parte?:ParteEstacao;video?:boolean};
type Cartao={titulo:string;texto:string;arte?:ImageSourcePropType;icone?:NomeIcone;ir:DestinoInicio};
export const CARTOES:readonly Cartao[]=[
 {titulo:'Criar Meu E-book',texto:'Escreva e ilustre com IA',arte:require('./assets/pmi/arte-ebook.png'),ir:{rota:'ebook'}},
 {titulo:'Criar PDF Animado',texto:'Transforme documentos em experiências',arte:require('./assets/pmi/arte-pdf.png'),ir:{rota:'animatedPDF'}},
 {titulo:'Ilustrar',texto:'Crie imagens únicas com IA',arte:require('./assets/pmi/arte-ilustrar.png'),ir:{rota:'illustrate'}},
 {titulo:'Criar em 3D',texto:'Modele cenas realistas',arte:require('./assets/pmi/arte-3d.png'),ir:{rota:'spatial'}},
 {titulo:'Narrar',texto:'Dê voz às suas histórias',arte:require('./assets/pmi/arte-narrar.png'),ir:{rota:'narrate'}},
 {titulo:'Animar',texto:'Dê vida às suas criações',arte:require('./assets/pmi/arte-animar.png'),ir:{rota:'animation'}},
 {titulo:'Criar vídeo com IA',texto:'Crie vídeos de até 60 segundos',icone:'video',ir:{rota:'animation',video:true}},
 {titulo:'Gravar e transmitir',texto:'Aulas, voz, vídeo e ambiente',icone:'video',ir:{rota:'station',parte:'gravar'}},
 {titulo:'Digitalizar e restaurar',texto:'Recupere documentos',icone:'escanear',ir:{rota:'station',parte:'digitalizar'}},
 {titulo:'Assinar documentos',texto:'Assinatura manuscrita por toque',icone:'lapis',ir:{rota:'station',parte:'assinar'}},
 {titulo:'Acessibilidade',texto:'Texto, voz e transcrição',icone:'acessivel',ir:{rota:'station',parte:'acessibilidade'}},
 {titulo:'Reprodutor',texto:'Gerencie áudio e vídeo',icone:'tocar',ir:{rota:'media'}},
];
function CartaoFerramenta({c,destaque,onPress}:{c:Cartao;destaque:boolean;onPress:()=>void}){
 const m=usePmi(),lado=m.d(por(m,41,62,122)),raio=m.d(por(m,16,17,26)),seta=m.d(por(m,23,23,23));
 return <Pressable accessibilityRole="button" accessibilityLabel={c.titulo} accessibilityHint={c.texto} onPress={onPress} style={({pressed})=>[{minHeight:m.d(por(m,100,115,191)),borderRadius:raio,borderWidth:1.2,borderColor:destaque?'#8af7f2':cor.borda,backgroundColor:destaque?cor.teal:'#eef9fd',backgroundImage:destaque?fundos.destaque:fundos.vidro,...sombrear(destaque?'0 6px 18px rgba(0,140,150,0.3), inset 0 0 7px rgba(140,250,246,0.6)':'0 6px 16px rgba(44,112,132,0.16), inset 0 1px 6px rgba(255,255,255,0.95)'),flexDirection:'row',alignItems:'center',gap:m.d(por(m,8,9,12)),paddingLeft:m.d(por(m,10,13,16)),paddingRight:m.d(por(m,8,12,14)),paddingVertical:m.d(por(m,12,12,16)),flexGrow:1} as ViewStyle,pressed&&{opacity:.75}]}>
  {c.arte?<Image source={c.arte} resizeMode="contain" style={{width:lado,height:lado}}/>:<SeloTeal icone={c.icone!} t={lado*.96}/>}
  <View style={{flex:1,minWidth:0,paddingBottom:m.formato==='celular'&&m.w<400?24:m.d(por(m,8,0,0))}}><T tam={por(m,12.4,12.8,19)} peso="700" c={destaque?'#fff':cor.tinta} style={{letterSpacing:-.4}}>{c.titulo}</T><T tam={por(m,11.2,12,18)} c={destaque?'#e6fdfc':cor.apoio} style={{marginTop:m.d(3)}}>{c.texto}</T></View>
  <View style={{position:'absolute',right:m.d(8),bottom:m.d(8),width:seta,height:seta,borderRadius:seta/2,backgroundColor:destaque?'rgba(255,255,255,0.45)':'rgba(255,255,255,0.9)',alignItems:'center',justifyContent:'center'}}><Icone nome="avancar" t={seta*.6} cor={destaque?'#fff':cor.tinta}/></View>
 </Pressable>}
function Livro({onMedia,on3D}:{onMedia:()=>void;on3D:()=>void}){const m=usePmi();
 return <View style={{width:'100%',aspectRatio:3.25,borderRadius:m.d(por(m,16,8,8)),overflow:'hidden',backgroundColor:'#c3ecf2',backgroundImage:'radial-gradient(circle at 50% 30%, #eafcff 0%, rgba(234,252,255,0) 55%), linear-gradient(120deg, #cdeff5 0%, #7fdfe6 100%)'} as ViewStyle}><Image source={require('./assets/pmi/livro.jpg')} resizeMode="contain" accessibilityIgnoresInvertColors style={{position:'absolute',left:0,top:0,width:'100%',height:'100%'}}/>
  <View style={{flex:1,flexDirection:'row'}}><Pressable accessibilityRole="button" accessibilityLabel="Abrir reprodutor no livro" onPress={onMedia} style={{flex:1}}/><Pressable accessibilityRole="button" accessibilityLabel="Abrir Criar em 3D no livro" onPress={on3D} style={{flex:1}}/></View></View>}
function Chamada(){const m=usePmi(),centro=m.formato!=='tablet';const alin=centro?'center' as const:'left' as const;
 return <View><T accessibilityRole="header" tam={por(m,25.500,30,57)} peso="800" style={{textAlign:alin,letterSpacing:-m.d(1)}}>{'Sua imaginação.\n'}<Text style={{color:cor.teal}}>Sem limites.</Text></T><T tam={por(m,12.800,13,19)} c={cor.apoio} style={{textAlign:alin,marginTop:m.d(6),lineHeight:m.d(por(m,18.500,18,26))}}>Crie com voz, imagem, vídeo, 3D, documentos e IA. Tudo conectado em uma única plataforma.</T></View>}
type PropsCorpo={prompt:string;setPrompt:(t:string)=>void;submit:()=>void;microfone:()=>void;ouvindo:boolean;go:(d:DestinoInicio)=>void;notice:string;fechar:()=>void;pendentes:number;menu:()=>void;sino:()=>void};
function Corpo({prompt,setPrompt,submit,microfone,ouvindo,go,notice,fechar,pendentes,menu,sino}:PropsCorpo){
 const m=usePmi();
 const campo=<CampoPedido rotulo="Digite seu prompt" placeholder="Digite seu prompt…" valor={prompt} onMudar={setPrompt} onEnviar={submit} onMicrofone={microfone} ouvindo={ouvindo}/>;
 const livro=<Livro onMedia={()=>go({rota:'media'})} on3D={()=>go({rota:'spatial'})}/>;
 const ferramentas=<><T tam={por(m,11.800,12,12.500)} peso="700" c={cor.rotulo} style={{letterSpacing:m.d(1.100),marginTop:m.d(4)}}>FERRAMENTAS DO ESTÚDIO</T><Grade cols={por(m,2,3,3)} vao={m.d(por(m,10,10,11))} esticar={false}>{CARTOES.map((c,i)=><CartaoFerramenta key={c.titulo} c={c} destaque={i===0} onPress={()=>go(c.ir)}/>)}</Grade></>;
 return <><Cabecalho onMenu={menu} onSino={sino} novos={pendentes}/>
  {m.formato==='celular'?<>{livro}<Chamada/>{campo}<Faixa texto={notice} onFechar={fechar}/>{ferramentas}</>
  :m.formato==='tablet'?<><View style={{flexDirection:'row',alignItems:'center',gap:m.d(14),paddingVertical:m.d(12)}}><View style={{flex:47}}>{livro}</View><View style={{flex:50}}><Chamada/></View></View><View style={{paddingHorizontal:m.d(38)}}>{campo}</View><Faixa texto={notice} onFechar={fechar}/>{ferramentas}</>
  :<View style={{flexDirection:'row',gap:m.d(28),flexGrow:1}}><View style={{flex:33,justifyContent:'center',gap:m.d(60)}}>{livro}<Chamada/></View><View style={{flex:67,gap:m.d(13)}}>{campo}<Faixa texto={notice} onFechar={fechar}/>{ferramentas}</View></View>}
  <View style={{flexGrow:1}}/><BarraInferior ativa="studio" onIr={d=>go({rota:d})}/></>}
export default function StudioHome({onNavigate,onIllustratePrompt,onEstacao,onVideoIA}:{onNavigate:Navigate;onIllustratePrompt:(prompt:string)=>void;onEstacao:(parte:ParteEstacao)=>void;onVideoIA:()=>void}){
 const [drawer,setDrawer]=useState(false),[prompt,setPrompt]=useState(''),[notice,setNotice]=useState('');
 function go(route:StudioRoute){setDrawer(false);onNavigate(route)}
 const [avisos,setAvisos]=useState<readonly Aviso[]>(avisosAtuais()),[avisosAbertos,setAvisosAbertos]=useState(false),[ouvindo,setOuvindo]=useState(false);const ditado=useRef<Ditado|null>(null);
 useEffect(()=>{setAvisos(avisosAtuais());const sair=assinarAvisos(l=>setAvisos(l));return()=>{sair();ditado.current?.parar()}},[]);
 function abrirAvisos(){setAvisosAbertos(true);lerTodos()}
 async function microfone(){if(ditado.current){ditado.current.parar();ditado.current=null;setOuvindo(false);return}setOuvindo(true);const d=await comecarDitado(prompt,setPrompt,(msg,fim)=>{if(fim){ditado.current=null;setOuvindo(false)}setNotice(msg)});if(d)ditado.current=d;else setOuvindo(false)}
 function submit(){ditado.current?.parar();const pedido=rotearPrompt(prompt,explicitIllustrationPrompt);if(!pedido){setNotice(AJUDA_PROMPT);return}if(pedido.destino==='illustrate'){onIllustratePrompt(pedido.texto);return}entregarPedido(pedido.destino,pedido.texto);setNotice('');go(pedido.destino==='voices'?'narrate':pedido.destino)}
 const ir=(d:DestinoInicio)=>{if(d.parte)onEstacao(d.parte);else if(d.video)onVideoIA();else go(d.rota)};
 return <Tela testID="estudio-rolagem" sobre={<><StatusBar barStyle="dark-content"/><StudioDrawer visible={drawer} onClose={()=>setDrawer(false)} onNavigate={go}/><NotificationsPanel visible={avisosAbertos} avisos={avisos} onClose={()=>setAvisosAbertos(false)}/></>}>
  <Corpo prompt={prompt} setPrompt={setPrompt} submit={submit} microfone={()=>void microfone()} ouvindo={ouvindo} go={ir} notice={notice} fechar={()=>setNotice('')} pendentes={naoLidos(avisos)} menu={()=>setDrawer(true)} sino={abrirAvisos}/></Tela>}
const s=StyleSheet.create({content:{padding:12,gap:12,paddingBottom:24},title:{fontSize:23,fontWeight:'800',color:palette.ink},label:{color:palette.ink,fontWeight:'600'},menuItem:{backgroundColor:palette.panel,padding:14,borderRadius:16,borderWidth:1,borderColor:'#fff'},scrim:{flex:1,backgroundColor:'rgba(0,0,0,0.45)',flexDirection:'row'},drawer:{width:'82%',maxWidth:360,backgroundColor:palette.background},outside:{flex:1},avisoErro:{borderColor:'#d9534f'},avisoTitulo:{color:palette.ink,fontWeight:'800',fontSize:15},avisoTexto:{color:'#1d3445',fontSize:14,marginTop:3},avisoQuando:{color:'#5b7181',fontSize:12,marginTop:4}});
