// Estação Digital (8ª tela da PMI): gravar, digitalizar e restaurar, assinar, e acessibilidade (texto<->voz).
import React,{useEffect,useRef,useState} from 'react';
import {Image,Modal,PanResponder,Pressable,ScrollView,StatusBar,TextInput,View,type LayoutChangeEvent} from 'react-native';
import Svg,{Line,Path,Polygon,Circle} from 'react-native-svg';
import * as DocumentPicker from 'expo-document-picker';
import DocumentScanner from 'react-native-document-scanner-plugin';
import {Directory,File,Paths} from 'expo-file-system';
import {Tela,Cabecalho,TituloTela,Abas,Secao,Botao,Grade,Seletor,Onda,Tracejado,AcoesFinais,AvisoFlutuante,T,cor,por,usePmi} from './pmi/kit';
import EstacaoGravar from './EstacaoGravar';
import GravadorVoz from './GravadorVoz';
import {NotificationsPanel} from './StudioHome';
import {avisar,avisosAtuais,assinarAvisos,lerTodos,naoLidos,type Aviso as AvisoSino} from './studioNotifications';
import {caminhoSuave,assinaturaValida,pdfDeImagens,type Traco} from './documentoPdf';
import {nomeEscaneado} from './escanearDocumento';
import {lerAssinaturaSalva,salvarAssinatura} from './AssinarDedo';
import {entregarAssinatura} from './assinaturaEntrega';
import {caber,decodificarImagem,type Imagem} from './profundidadeImagem';
import {codificarPng} from './zimageArquivos';
import {CANTOS_INICIAIS,contraste,moverCanto,perspectiva,recortar,restaurar,semAlfa,type Cantos} from './restauroDocumento';
import {escolherImagem} from './galeria';
import {narrar,type Narracao} from './narrarNativo';
import {estaInstalado,lerVozEscolhida,guardarVozEscolhida} from './vozesRapido';
import {listaVozes,rotuloVoz} from './vozesRapidoLogica';
import {waveformPeaks} from './pdfAnimadoNarration';
import {transcreverArquivo,type TrabalhoLegenda} from './mediaSubtitleNative';
import {segmentsToCues,cuesToSrt} from './mediaSubtitleGen';
import {uriDe} from './gravacoesArquivos';
import {compartilharArquivo} from './compartilhar';
import {lerProjeto,type ParteEstacao} from './estacaoProjeto';
import type {SubtitleCue} from './mediaSubtitles';
const erro=(e:unknown,p='Não foi possível concluir.')=>e instanceof Error&&e.message?e.message:p;
const pasta=()=>{const d=new Directory(Paths.document,'estacao-digital');d.create({idempotent:true,intermediates:true});return d};
const gravarTexto=(nome:string,t:string)=>{const f=new File(pasta(),nome);if(f.exists)f.delete();f.create();f.writeSync(t);return f.uri};
type Pagina={img:Imagem;uri:string;antes:Pagina|null};
let serie=0;
function novaPagina(img:Imagem,antes:Pagina|null):Pagina{const f=new File(Paths.cache,'pmi-digitalizar-'+Date.now()+'-'+(++serie)+'.png');f.create();f.writeSync(codificarPng(img.width,img.height,semAlfa(img)));return {img,uri:f.uri,antes:antes?{...antes,antes:antes.antes?{...antes.antes,antes:null}:null}:null}}
const respirar=()=>new Promise<void>(r=>setTimeout(r,40));
type Saida={rotulo:string;uri:string;nome:string};

/** Área de assinatura: o traço segue o dedo, a caneta ou o mouse com curva suave. */
function AreaAssinatura({tracos,setTracos,aoTocar}:{tracos:Traco[];setTracos:(f:(v:Traco[])=>Traco[])=>void;aoTocar:(b:boolean)=>void}){
 const m=usePmi(),[tam,setTam]=useState({w:300,h:140}),[atual,setAtual]=useState<Traco|null>(null),vivo=useRef<Traco|null>(null),origem=useRef({x:0,y:0}),tocar=useRef(aoTocar);tocar.current=aoTocar;
 const fim=()=>{const t=vivo.current;vivo.current=null;setAtual(null);if(t?.length)setTracos(v=>[...v,t]);tocar.current(false)};
 const pan=useRef(PanResponder.create({onStartShouldSetPanResponder:()=>true,onMoveShouldSetPanResponder:()=>true,onPanResponderTerminationRequest:()=>false,onShouldBlockNativeResponder:()=>true,
  onPanResponderGrant:e=>{const n=e.nativeEvent;origem.current={x:n.pageX-n.locationX,y:n.pageY-n.locationY};vivo.current=[{x:n.locationX,y:n.locationY}];setAtual([...vivo.current])},
  onPanResponderMove:e=>{if(!vivo.current)return;vivo.current.push({x:e.nativeEvent.pageX-origem.current.x,y:e.nativeEvent.pageY-origem.current.y});setAtual([...vivo.current])},onPanResponderRelease:fim,onPanResponderTerminate:fim})).current;
 const todos=atual?[...tracos,atual]:tracos;
 return <View testID="estacao-assinatura" accessible accessibilityLabel="Espaço para assinar" onTouchStart={()=>aoTocar(true)} onTouchEnd={()=>aoTocar(false)} onTouchCancel={()=>aoTocar(false)} onLayout={(e:LayoutChangeEvent)=>setTam({w:e.nativeEvent.layout.width,h:e.nativeEvent.layout.height})} {...pan.panHandlers} style={{height:m.d(por(m,136,136,134)),borderRadius:m.d(14),borderWidth:1.2,borderStyle:'dashed',borderColor:cor.tracejado,backgroundColor:'#fff',overflow:'hidden'}}>
  <Svg width={tam.w} height={tam.h} pointerEvents="none"><Line x1={14} y1={tam.h*.8} x2={tam.w-14} y2={tam.h*.8} stroke="#d5e3e8" strokeWidth={1}/><Path d={caminhoSuave(todos)} stroke="#0d2f45" strokeWidth={Math.max(2,Math.min(4,tam.w/150))} fill="none" strokeLinecap="round" strokeLinejoin="round"/></Svg>
  {!todos.length&&<View pointerEvents="none" style={{position:'absolute',left:0,right:0,bottom:m.d(6),alignItems:'center'}}><T tam={por(m,10.5,10.5,12.5)} c="#6d8390">Assine aqui</T></View>}</View>}

/** Marca o recorte (retângulo) ou os quatro cantos do papel (perspectiva) sobre a imagem. */
function MarcarCantos({pagina,modo,cantos,setCantos,aoTocar}:{pagina:Pagina;modo:'recortar'|'perspectiva'|null;cantos:Cantos;setCantos:(c:Cantos)=>void;aoTocar:(b:boolean)=>void}){
 const m=usePmi(),[w,setW]=useState(0),prop=pagina.img.width/pagina.img.height,alt=Math.min(m.d(420),w/prop),lar=alt*prop,ref=useRef({lar,alt,cantos,modo,setCantos,aoTocar});ref.current={lar,alt,cantos,modo,setCantos,aoTocar};
 const pega=useRef(-1),origem=useRef({x:0,y:0});
 const pan=useRef(PanResponder.create({onStartShouldSetPanResponder:()=>ref.current.modo!==null,onMoveShouldSetPanResponder:()=>ref.current.modo!==null,onPanResponderTerminationRequest:()=>false,onShouldBlockNativeResponder:()=>true,
  onPanResponderGrant:e=>{const r=ref.current,n=e.nativeEvent;origem.current={x:n.pageX-n.locationX,y:n.pageY-n.locationY};let melhor=-1,d=1e9;r.cantos.forEach((c,i)=>{const k=Math.hypot(c.x*r.lar-n.locationX,c.y*r.alt-n.locationY);if(k<d){d=k;melhor=i}});pega.current=melhor},
  onPanResponderMove:e=>{const r=ref.current;if(pega.current<0||!r.modo)return;r.setCantos(moverCanto(r.cantos,pega.current,{x:(e.nativeEvent.pageX-origem.current.x)/r.lar,y:(e.nativeEvent.pageY-origem.current.y)/r.alt},r.modo==='recortar'))},
  onPanResponderRelease:()=>ref.current.aoTocar(false),onPanResponderTerminate:()=>ref.current.aoTocar(false)})).current;
 return <View onLayout={e=>setW(e.nativeEvent.layout.width)} style={{alignItems:'center'}}>{w>0&&<View testID="estacao-documento" onTouchStart={()=>modo&&aoTocar(true)} onTouchEnd={()=>aoTocar(false)} onTouchCancel={()=>aoTocar(false)} {...pan.panHandlers} style={{width:lar,height:alt,borderRadius:m.d(8),overflow:'hidden',backgroundColor:'#fff'}}>
  <Image source={{uri:pagina.uri}} accessibilityLabel="Documento digitalizado" pointerEvents="none" style={{width:lar,height:alt}} resizeMode="stretch"/>
  {modo&&<Svg pointerEvents="none" width={lar} height={alt} style={{position:'absolute',left:0,top:0}}><Polygon points={cantos.map(c=>c.x*lar+','+c.y*alt).join(' ')} fill="rgba(0,176,186,0.18)" stroke="#00a5af" strokeWidth={2.5}/>{cantos.map((c,i)=><Circle key={i} cx={c.x*lar} cy={c.y*alt} r={11} fill="#fff" stroke="#00858e" strokeWidth={3}/>)}</Svg>}</View>}</View>}

export type PropsEstacao={parte:ParteEstacao;onBack:()=>void;onAbrirPdf:(uri:string)=>void;onVozes:()=>void};
export default function EstacaoDigital(props:PropsEstacao){
 const rol=useRef<any>(null),[avisos,setAvisos]=useState<readonly AvisoSino[]>(avisosAtuais()),[sino,setSino]=useState(false),[livre,setLivre]=useState(true),[msg,setMsg]=useState('');
 useEffect(()=>assinarAvisos(l=>setAvisos(l)) as ()=>void,[]);
 return <Tela testID="estacao-rolagem" refRolagem={rol} rolar={livre} sobre={<><StatusBar barStyle="dark-content"/><NotificationsPanel visible={sino} avisos={avisos} onClose={()=>setSino(false)}/><AvisoFlutuante testID="estacao-aviso" texto={msg} onFechar={()=>setMsg('')}/></>}>
  <Cabecalho onVoltar={props.onBack} onSino={()=>{setSino(true);lerTodos()}} novos={naoLidos(avisos)}/><Conteudo {...props} setMsg={setMsg} rolagem={rol} aoTocar={b=>setLivre(!b)}/></Tela>}

function Conteudo({parte,onAbrirPdf,onVozes,rolagem,aoTocar,setMsg}:PropsEstacao&{setMsg:(t:string)=>void;rolagem:React.RefObject<any>;aoTocar:(b:boolean)=>void}){
 const m=usePmi(),vivo=useRef(true),[aba,setAba]=useState<ParteEstacao>(parte),[ocupado,setOcupado]=useState(false);
 const [saidas,setSaidas]=useState<Saida[]>([]),[exportar,setExportar]=useState(false);const guardarSaida=(s:Saida)=>setSaidas(v=>[s,...v.filter(x=>x.rotulo!==s.rotulo)]);
 const ys=useRef<Partial<Record<ParteEstacao,number>>>({}),base=useRef(0),feito=useRef(false);
 const irPara=(p:ParteEstacao)=>{setAba(p);if(m.formato!=='desktop'){const y=ys.current[p];if(y!==undefined)rolagem.current?.scrollTo({y:Math.max(0,base.current+y-8),animated:true})}};
 const marca=(p:ParteEstacao)=>(e:LayoutChangeEvent)=>{ys.current[p]=e.nativeEvent.layout.y;if(!feito.current&&p===parte&&parte!=='gravar'){feito.current=true;setTimeout(()=>vivo.current&&irPara(p),250)}};
 useEffect(()=>{vivo.current=true;return()=>{vivo.current=false;fala.current?.parar();trabalho.current?.cancelar()}},[]);
 async function fazer(f:()=>Promise<void>|void){if(ocupado)return;setOcupado(true);try{await respirar();await f()}catch(e){if(vivo.current)setMsg(erro(e))}finally{if(vivo.current)setOcupado(false)}}

 // ---- Digitalizar e restaurar ----
 const [paginas,setPaginas]=useState<Pagina[]>([]),[ip,setIp]=useState(0),[modo,setModo]=useState<'recortar'|'perspectiva'|null>(null),[cantos,setCantos]=useState<Cantos>(CANTOS_INICIAIS),[origem,setOrigem]=useState(false);
 const pg=paginas[ip];
 async function acrescentar(uris:string[]){const n:Pagina[]=[];for(const u of uris){const f=new File(u.startsWith('file:')?u:'file://'+u);if(!f.exists)throw Error('A imagem não foi encontrada.');n.push(novaPagina(caber(decodificarImagem(await f.bytes()),1800),null));await respirar()}if(!vivo.current)return;setPaginas(v=>{setIp(v.length);return [...v,...n]});setModo(null);setMsg(n.length===1?'Página pronta para ajustar.':n.length+' páginas prontas para ajustar.')}
 const capturar=()=>fazer(async()=>{const r=await DocumentScanner.scanDocument({croppedImageQuality:90});if(!r||r.status==='cancel'||!r.scannedImages?.length)return;await acrescentar(r.scannedImages)});
 const importar=()=>fazer(async()=>{const r=await escolherImagem({type:['image/jpeg','image/png'],copyToCacheDirectory:true,multiple:true});if(r.canceled||!r.assets?.length)return;await acrescentar(r.assets.map((a:{uri:string})=>a.uri))});
 const mudar=(f:(i:Imagem)=>Imagem,ok:string)=>{if(!pg){setMsg('Primeiro capture um documento ou importe uma imagem.');return}void fazer(()=>{const n=novaPagina(f(pg.img),pg);setPaginas(v=>v.map((x,i)=>i===ip?n:x));setModo(null);setCantos(CANTOS_INICIAIS);setMsg(ok)})};
 const marcar=(x:'recortar'|'perspectiva')=>{if(!pg){setMsg('Primeiro capture um documento ou importe uma imagem.');return}setCantos(CANTOS_INICIAIS);setModo(modo===x?null:x);setMsg(modo===x?'':x==='recortar'?'Arraste os cantos até a parte que você quer e toque em Aplicar.':'Leve cada bolinha a um canto do papel e toque em Aplicar.')};
 const salvarDocumento=()=>{if(!paginas.length){setMsg('Primeiro capture um documento ou importe uma imagem.');return}void fazer(async()=>{const nome=nomeEscaneado(),bytes=await pdfDeImagens(paginas.map(p=>codificarPng(p.img.width,p.img.height,semAlfa(p.img))),nome.replace(/\.pdf$/,''));const d=new Directory(Paths.document,'escaneados');d.create({idempotent:true,intermediates:true});let f=new File(d,nome),i=2;while(f.exists){f=new File(d,nome.replace(/\.pdf$/,' '+i+'.pdf'));i++}f.create();f.writeSync(bytes);if(f.size!==bytes.length)throw Error('O PDF não foi salvo por inteiro.');guardarSaida({rotulo:'Documento em PDF',uri:f.uri,nome:f.name});avisar({titulo:'Documento salvo',texto:f.name,tipo:'sucesso'});setMsg('Documento salvo em PDF: '+f.name)})};

 // ---- Assinar ----
 const [tracos,setTracos]=useState<Traco[]>([]),[salva,setSalva]=useState<Traco[]|null>(()=>lerAssinaturaSalva());
 const inserir=()=>{const t=tracos.length?tracos:salva;if(!t||!assinaturaValida(t)){setMsg('Faça a sua assinatura no espaço em branco.');return}void fazer(async()=>{const pdf=saidas.find(s=>s.rotulo==='Documento em PDF');let uri=pdf?.uri;if(!uri){const r=await DocumentPicker.getDocumentAsync({type:'application/pdf',copyToCacheDirectory:true});if(r.canceled)return;uri=r.assets[0].uri}if(tracos.length)try{salvarAssinatura(tracos);setSalva(tracos)}catch{/* guardar é opcional */}entregarAssinatura(t);onAbrirPdf(uri)})};

 // ---- Acessibilidade ----
 const [proj]=useState(()=>{try{const f=new File(pasta(),'projeto.json');return lerProjeto(f.exists?f.textSync():null)}catch{return lerProjeto(null)}});
 const [texto,setTexto]=useState(proj.texto),[transcricao,setTranscricao]=useState(proj.transcricao),[legendas,setLegendas]=useState<SubtitleCue[]>(proj.legendas),[voz,setVoz]=useState(()=>lerVozEscolhida()),[escolherVoz,setEscolherVoz]=useState(false);
 const fala=useRef<Narracao|null>(null),trabalho=useRef<TrabalhoLegenda|null>(null),[narrando,setNarrando]=useState(false),[transcrevendo,setTranscrevendo]=useState(false),[picos,setPicos]=useState<number[]|null>(null),[audio,setAudio]=useState<{uri:string;nome:string}|null>(null),[gravadorAberto,setGravadorAberto]=useState(false),[fonteAudio,setFonteAudio]=useState(false);
 const importarTexto=()=>fazer(async()=>{const r=await DocumentPicker.getDocumentAsync({type:'text/plain',copyToCacheDirectory:true});if(r.canceled)return;setTexto((await new File(r.assets[0].uri).text()).slice(0,20000))});
 async function narrarTexto(){
  if(narrando){fala.current?.parar();return}if(!texto.trim()){setMsg('Digite ou importe um texto para narrar.');return}
  if(!estaInstalado()){setMsg('As vozes ainda não foram baixadas neste aparelho. Abra Vozes para instalar.');return}
  setNarrando(true);try{const n=narrar(texto,voz,{ouvir:true,titulo:'Estação Digital',aoEstado:(t,f)=>{if(vivo.current)setMsg(t+' '+Math.round(f*100)+'%')}});fala.current=n;const r=await n.fim;if(!vivo.current)return;if(r){guardarSaida({rotulo:'Narração em áudio',uri:r.uri,nome:r.nome});setMsg((r.completa?'Narração pronta: ':'Narração parada antes do fim: ')+r.nome);try{setPicos(waveformPeaks(await new File(r.uri).bytes(),48))}catch{setPicos(null)}}else setMsg('Narração parada.')}
  catch(e){if(vivo.current)setMsg(erro(e))}finally{fala.current=null;if(vivo.current)setNarrando(false)}}
 const importarAudio=()=>fazer(async()=>{const r=await DocumentPicker.getDocumentAsync({type:['audio/*','video/*'],copyToCacheDirectory:true});if(r.canceled)return;setAudio({uri:r.assets[0].uri,nome:r.assets[0].name??'Áudio'});setMsg('Áudio escolhido. Toque em Transcrever.')});
 async function transcrever(){
  if(transcrevendo){trabalho.current?.cancelar();return}if(!audio){setMsg('Primeiro grave ou importe um áudio.');return}
  setTranscrevendo(true);try{const t=await transcreverArquivo(audio.uri,x=>vivo.current&&setMsg(x));trabalho.current=t;const r=await t.resultado;if(!vivo.current)return;setTranscricao(r.text);setLegendas(segmentsToCues(r.segments));setMsg('Transcrição pronta. Você pode corrigir o texto.')}
  catch(e){if(vivo.current)setMsg(erro(e))}finally{trabalho.current=null;if(vivo.current)setTranscrevendo(false)}}
 const gerarLegendas=()=>{if(!legendas.length){setMsg('Transcreva um áudio primeiro para gerar as legendas.');return}try{const nome='Legendas PMI.srt';guardarSaida({rotulo:'Legendas (.srt)',uri:gravarTexto(nome,cuesToSrt(legendas)),nome});setMsg('Legendas prontas ('+legendas.length+' falas). Toque em Exportar para compartilhar.')}catch(e){setMsg(erro(e))}};

 // ---- Projeto ----
 function salvarProjeto(){try{gravarTexto('projeto.json',JSON.stringify({versao:1,texto,transcricao,legendas}));setMsg('Projeto salvo neste aparelho: texto, transcrição e legendas.'+(paginas.length&&!saidas.some(s=>s.rotulo==='Documento em PDF')?' As páginas digitalizadas são guardadas em Salvar documento.':''))}catch(e){setMsg(erro(e))}}
 function previa(){const pdf=saidas.find(s=>s.rotulo==='Documento em PDF');if(pdf)onAbrirPdf(pdf.uri);else setMsg('Salve um documento para ver a prévia dele no Leitor.')}
 function abrirExportar(){let l=saidas;if(transcricao.trim())try{l=[...l.filter(s=>s.rotulo!=='Transcrição (.txt)'),{rotulo:'Transcrição (.txt)',uri:gravarTexto('Transcrição PMI.txt',transcricao),nome:'Transcrição PMI.txt'}]}catch(e){setMsg(erro(e))}setSaidas(l);if(l.length)setExportar(true);else setMsg('Ainda não há nada para exportar. Grave, digitalize, narre ou transcreva primeiro.')}

 const caixa={borderRadius:m.d(12),backgroundColor:'rgba(255,255,255,0.66)',padding:m.d(11),fontSize:m.d(por(m,14.5,13.5,16)),color:cor.tinta,textAlignVertical:'top' as const};
 const gravarSec=<EstacaoGravar onMensagem={setMsg} onVideo={(uri,nome)=>guardarSaida({rotulo:'Vídeo gravado',uri,nome})}/>;
 const digitalizarSec=<Secao testID="estacao-digitalizar" icone="escanear" titulo="Digitalizar e restaurar">
  {pg?<><MarcarCantos pagina={pg} modo={modo} cantos={cantos} setCantos={setCantos} aoTocar={aoTocar}/>
   {modo&&<Grade cols={2}><Botao rotulo="Cancelar" icone="fechar" onPress={()=>{setModo(null);setMsg('')}}/><Botao testID="estacao-aplicar" rotulo="Aplicar" icone="certo" teal desligado={ocupado} onPress={()=>mudar(i=>modo==='recortar'?recortar(i,cantos):perspectiva(i,cantos),modo==='recortar'?'Recorte aplicado.':'Papel endireitado.')}/></Grade>}
   <Grade cols={3}><Botao rotulo="Nova página" icone="mais" desligado={ocupado} onPress={()=>setOrigem(true)}/><Botao rotulo="Desfazer" icone="desfazer" desligado={!pg.antes||ocupado} onPress={()=>{setPaginas(v=>v.map((x,i)=>i===ip&&x.antes?x.antes:x));setMsg('Ajuste desfeito.')}}/><Botao rotulo="Tirar página" icone="lixeira" desligado={ocupado} onPress={()=>{setPaginas(v=>v.filter((_,i)=>i!==ip));setIp(i=>Math.max(0,i-1));setModo(null)}}/></Grade>
   {paginas.length>1&&<Seletor rotulo="Página" valor={ip} opcoes={paginas.map((_,i)=>({id:i,rotulo:(i+1)+' de '+paginas.length}))} onMudar={i=>{setIp(i);setModo(null)}}/>}</>
  :<Tracejado testID="estacao-capturar" icone="escanear" altura={por(m,95,90,88)} texto={'Capturar documento\nou importar imagem'} desligado={ocupado} onPress={()=>setOrigem(true)}/>}
  <Grade cols={2}><Botao rotulo="Recortar" icone="brilho" teal={modo==='recortar'} desligado={ocupado} onPress={()=>marcar('recortar')}/><Botao rotulo="Perspectiva" icone="cantos" teal={modo==='perspectiva'} desligado={ocupado} onPress={()=>marcar('perspectiva')}/><Botao rotulo="Restaurar" icone="brilho" desligado={ocupado} onPress={()=>mudar(restaurar,'Papel limpo: sombras e amarelado reduzidos.')}/><Botao rotulo="Contraste" icone="ajustes" desligado={ocupado} onPress={()=>mudar(contraste,'Contraste reforçado.')}/></Grade>
  <Botao testID="estacao-salvar-documento" rotulo="Salvar documento" icone="salvar" teal grande desligado={ocupado} onPress={salvarDocumento} style={{alignSelf:'flex-start',paddingHorizontal:m.d(16)}}/></Secao>;
 const assinarSec=<Secao testID="estacao-assinar" icone="lapis" titulo="Assinar documentos">
  <AreaAssinatura tracos={tracos} setTracos={setTracos} aoTocar={aoTocar}/>
  <Grade cols={3}><Botao rotulo="Limpar" icone="lixeira" onPress={()=>setTracos([])}/><Botao rotulo="Desfazer" icone="desfazer" onPress={()=>setTracos(v=>v.slice(0,-1))}/><Botao testID="estacao-inserir" rotulo="Inserir" icone="certo" teal desligado={ocupado} onPress={inserir}/></Grade>
  <T tam={por(m,12.5,12.5,17)} c={cor.apoio}>Use o dedo, caneta ou mouse, conforme o dispositivo.{salva&&!tracos.length?' Sem um traço novo, Inserir usa a sua assinatura guardada.':''}</T></Secao>;
 const textoAudio=<View style={{gap:m.d(8)}}><T tam={por(m,15,14,15.5)} peso="700">Texto para áudio</T><TextInput testID="estacao-texto" accessibilityLabel="Texto para narrar" multiline value={texto} onChangeText={setTexto} maxLength={20000} placeholder="Digite ou importe um texto…" placeholderTextColor="#5d7480" style={[caixa,{minHeight:m.d(56)}]}/><Grade cols={2}><Botao rotulo="Selecionar voz" icone="onda" onPress={()=>setEscolherVoz(v=>!v)}/><Botao testID="estacao-narrar" rotulo={narrando?'Parar':'Narrar'} icone={narrando?'parar':'microfone'} teal onPress={()=>void narrarTexto()}/></Grade>{escolherVoz&&<><Seletor rotulo="Voz" valor={voz} opcoes={listaVozes().map(v=>({id:v,rotulo:rotuloVoz(v)}))} onMudar={v=>{setVoz(v);try{guardarVozEscolhida(v)}catch{/* segue em memória */}}}/><Grade cols={2}><Botao rotulo="Importar texto" icone="documento" onPress={()=>void importarTexto()}/><Botao rotulo="Abrir Vozes" icone="onda" onPress={onVozes}/></Grade></>}</View>;
 const audioTexto=<View style={{gap:m.d(8)}}><T tam={por(m,15,14,15.5)} peso="700">Áudio para texto</T><Tracejado testID="estacao-audio" icone="microfone" altura={por(m,60,58,60)} texto={audio?audio.nome+'\nToque para trocar':'Gravar ou importar áudio'} onPress={()=>setFonteAudio(true)}/><Grade cols={2}><Botao testID="estacao-transcrever" rotulo={transcrevendo?'Parar':'Transcrever'} icone={transcrevendo?'parar':'texto'} teal onPress={()=>void transcrever()}/><Botao rotulo="Legendas" icone="documento" onPress={gerarLegendas}/></Grade>{!!transcricao&&<TextInput testID="estacao-transcricao" accessibilityLabel="Texto transcrito" multiline value={transcricao} onChangeText={setTranscricao} style={[caixa,{minHeight:m.d(80)}]}/>}</View>;
 const acessoSec=<Secao testID="estacao-acessibilidade" icone="acessivel" titulo="Acessibilidade, voz e narração">{m.formato==='celular'?<>{textoAudio}{audioTexto}</>:<View style={{flexDirection:'row',gap:m.d(12)}}><View style={{flex:1}}>{textoAudio}</View><View style={{flex:1}}>{audioTexto}</View></View>}<Onda picos={picos}/></Secao>;
 const folha=(visivel:boolean,fechar:()=>void,titulo:string,filhos:React.ReactNode)=><Modal visible={visivel} transparent animationType="fade" onRequestClose={fechar}><Pressable accessible={false} accessibilityLabel="Fechar" onPress={fechar} style={{flex:1,backgroundColor:'rgba(4,32,46,0.45)',justifyContent:'center',alignItems:'center',padding:18}}><Pressable accessible={false} accessibilityViewIsModal onPress={()=>{}} style={{width:'100%',maxWidth:m.d(460),maxHeight:'86%',backgroundColor:'#eef9fc',borderRadius:20,padding:16,gap:12}}><T tam={18} peso="700">{titulo}</T>{filhos}<Botao rotulo="Fechar" onPress={fechar}/></Pressable></Pressable></Modal>;
 return <><TituloTela icone="video" titulo="Estação Digital" sub="Capture o mundo. Transforme suas ideias. Grave, transmita, digitalize, restaure, assine e dê voz ao conhecimento."/>
  <Abas ativa={aba} onMudar={irPara} porFileira={3} itens={[{id:'gravar',rotulo:'Gravar e transmitir',icone:'video'},{id:'digitalizar',rotulo:'Digitalizar e restaurar',icone:'escanear'},{id:'assinar',rotulo:'Assinar',icone:'lapis'},{id:'acessibilidade',rotulo:'Acessibilidade',icone:'acessivel'}]}/>
  <View onLayout={e=>{base.current=e.nativeEvent.layout.y}} style={{gap:m.vao}}>
  {m.formato==='desktop'?<View style={{flexDirection:'row',gap:m.vao,alignItems:'flex-start'}}><View style={{flex:40}}>{gravarSec}</View><View style={{flex:60,gap:m.vao}}><View style={{flexDirection:'row',gap:m.vao,alignItems:'flex-start'}}><View style={{flex:1}}>{digitalizarSec}</View><View style={{flex:1}}>{assinarSec}</View></View>{acessoSec}</View></View>
  :m.formato==='tablet'?<><View onLayout={marca('gravar')}>{gravarSec}</View><View onLayout={e=>{marca('digitalizar')(e);marca('assinar')(e)}} style={{flexDirection:'row',gap:m.vao,alignItems:'flex-start'}}><View style={{flex:1}}>{digitalizarSec}</View><View style={{flex:1}}>{assinarSec}</View></View><View onLayout={marca('acessibilidade')}>{acessoSec}</View></>
  :<><View onLayout={marca('gravar')}>{gravarSec}</View><View onLayout={marca('digitalizar')}>{digitalizarSec}</View><View onLayout={marca('assinar')}>{assinarSec}</View><View onLayout={marca('acessibilidade')}>{acessoSec}</View></>}</View>
  <AcoesFinais itens={[{rotulo:'Salvar projeto',icone:'salvar',onPress:salvarProjeto},{rotulo:'Pré-visualizar',icone:'olho',onPress:previa},{rotulo:'Exportar',icone:'compartilhar',teal:true,onPress:abrirExportar}]}/>
  {folha(origem,()=>setOrigem(false),'Digitalizar',<Grade cols={2}><Botao rotulo="Capturar com a câmera" icone="camera" teal onPress={()=>{setOrigem(false);void capturar()}}/><Botao rotulo="Importar imagem" icone="imagem" onPress={()=>{setOrigem(false);void importar()}}/></Grade>)}
  {folha(fonteAudio,()=>setFonteAudio(false),'Áudio para texto',<Grade cols={2}><Botao rotulo="Gravar minha voz" icone="microfone" teal onPress={()=>{setFonteAudio(false);setGravadorAberto(true)}}/><Botao rotulo="Importar áudio ou vídeo" icone="pasta" onPress={()=>{setFonteAudio(false);void importarAudio()}}/></Grade>)}
  {folha(gravadorAberto,()=>setGravadorAberto(false),'Gravar',<ScrollView><GravadorVoz tituloSugerido="Transcrever" rotuloUsar="Usar esta gravação" usarAoSalvar aoUsar={g=>{setAudio({uri:uriDe(g),nome:g.nome});setGravadorAberto(false);setMsg('Gravação escolhida. Toque em Transcrever.')}}/></ScrollView>)}
  {folha(exportar,()=>setExportar(false),'O que você quer exportar?',<View style={{gap:8}}>{saidas.map(s=><Botao key={s.rotulo} rotulo={s.rotulo} icone="compartilhar" onPress={()=>{setExportar(false);void compartilharArquivo({uri:s.uri,nome:s.nome}).catch(e=>setMsg(erro(e)))}}/>)}</View>)}
 </>}
