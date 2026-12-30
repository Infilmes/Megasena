// Leitor (tirado de App.tsx sem mudar o comportamento original) com:
// biblioteca de livros (capa e última página), efeito de folhear ao trocar página (respeita movimento reduzido
// e não substitui o efeito próprio do livro), preferências (letra, zoom, tema, velocidade da narração) e
// "Ler em voz alta" com as vozes do Rápido (vozesRapido.ts, só leitura) quando a página não tem narração embutida.
// A narração aprovada do livro continua tocando os arquivos prontos; a dissolução da ilustração (NativeDepthOverlay) não foi tocada.
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {AccessibilityInfo,Alert,Animated,Easing,Image,Linking,Modal,ScrollView,View,Text,Pressable,StyleSheet,SafeAreaView} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {useAudioPlaylist,useAudioPlaylistStatus} from 'expo-audio';
import {Directory,File,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import {contiguousNarration,prepareNarration} from './nativeNarrationQueue';
import {PdfView,withPdfDocument,type PdfViewRef} from 'react-native-pdf-jsi';
import {openLocalPublication,localAudioFile,type Publication,type Track} from './nativePublication';
import {completeVoices,reviewVoices} from '../packages/visual-engine/src/embeddedNarration';
import {prepareLocalDocument,verifyNativePage} from './nativeReaderIdentity';
import {loadIllustration,selectIllustration,type NativeIllustration} from './nativeIllustration';
import {NativeDepthOverlay} from './NativeDepthOverlay';
import NativePageMedia from './PageMediaView';
import NativePageAnimation from './NativePageAnimation';
import PageEffectSurface from './PageEffectSurface';
import {pageEffectFor} from './pageEffects';
import ReaderNotes from './ReaderNotes';
import ReaderCheckpoint from './ReaderCheckpoint';
import {actionsForPage} from './pageActions';
import {pageLinksFor} from './pageLinks';
import TextoAnimadoSobre from './TextoAnimadoSobre';
import {textosDaPagina} from './textoAnimado';
import {PageVisit} from './pageVisit';
import {StudioDrawer} from './StudioHome';
import {previewStart,type CreatorPreview} from './creatorPreview';
import type {StudioRoute} from './studioNavigation';
import {readingIdentity} from './readingNotes';
import {lerBiblioteca,gravarBiblioteca,registrarLivro,atualizarPagina,removerLivro,tituloDoArquivo,descricaoLivro,type LivroBiblioteca} from './readerLibrary';
import {lerPreferencias,passo,podeMudar,rotulo,coresDoTema,PADRAO_LEITOR,type PreferenciasLeitor} from './readerPrefs';
import {sentidoFolhear,usarFolhear,quadroFolhear,duracaoFolhear} from './pageFlip';
import {estaInstalado,lerEmVozAlta,lerVozEscolhida,type Leitura} from './vozesApp';
import {avisar} from './studioNotifications';
import Svg,{Path,Circle,Rect} from 'react-native-svg';
import {PDFDocument} from 'pdf-lib';
import {Brand,BottomNavigation} from './ApprovedGlass';
import {estiloFundo} from './pmi/kit';
import AssinarDedo from './AssinarDedo';
import PosicionarAssinatura,{BotoesTamanho,retanguloPagina} from './PosicionarAssinatura';
import {assinarPdf,dataBrasil,proporcao,limitarLugar,type Lugar,type Traco} from './documentoPdf';
import {escanearParaPdf,gravarAssinado} from './escanearDocumento';
import {compartilharArquivo} from './compartilhar';
import {haAssinatura,retirarAssinatura} from './assinaturaEntrega';

/** Ícone de máquina fotográfica do botão Escanear. */
function IconeCamera({cor}:{cor:string}){return <Svg width={46} height={38} viewBox="0 0 46 38"><Rect x={2} y={8} width={42} height={28} rx={6} fill="none" stroke={cor} strokeWidth={3}/><Path d="M14 8 L18 2 H28 L32 8" fill="none" stroke={cor} strokeWidth={3} strokeLinejoin="round"/><Circle cx={23} cy={22} r={8} fill="none" stroke={cor} strokeWidth={3}/><Circle cx={37} cy={14} r={1.8} fill={cor}/></Svg>}

export type ReaderProps={preview?:CreatorPreview;onClosePreview?:()=>void;onNavigate:(route:StudioRoute)=>void;onMedia:()=>void;onEbook:()=>void;onAnimation:()=>void;onVoices:()=>void;onAccount:()=>void;onAnimatedPDF:()=>void;onSpatial:()=>void;initialPDF:string|null;onConsumedPDF:()=>void};

// ---- Gravação local (Documents) ----
const pastaLeitor=()=>{const d=new Directory(Paths.document,'pdfanimado-leitor-v1');d.create({idempotent:true,intermediates:true});return d};
const pastaSub=(nome:string)=>{const d=new Directory(pastaLeitor(),nome);d.create({idempotent:true,intermediates:true});return d};
function lerTexto(nome:string){try{const f=new File(pastaLeitor(),nome);return f.exists?f.textSync():null}catch{return null}}
function gravarTexto(nome:string,texto:string){const f=new File(pastaLeitor(),nome);if(!f.exists)f.create();f.writeSync(texto)}
const digest=async(bytes:Uint8Array)=>Array.from(new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256,Uint8Array.from(bytes))),b=>b.toString(16).padStart(2,'0')).join('');
async function identidadeDoArquivo(path:string){const f=new File('file://'+path.split('/').map(encodeURIComponent).join('/')),size=f.size;return readingIdentity(size,async(start,n)=>{const h=f.open();try{h.offset=start;return await h.readBytes(n)}finally{await h.close()}},digest)}
/** Guarda uma cópia do PDF na biblioteca (o cache do sistema pode ser apagado) e a capa da 1ª página. */
async function guardarNaBiblioteca(path:string,id:string):Promise<{arquivo:string;capa:string|null}>{
 const origem=new File('file://'+path.split('/').map(encodeURIComponent).join('/'));
 const livros=pastaSub('livros'),destino=new File(livros,id+'.pdf');
 if(origem.uri!==destino.uri&&(!destino.exists||destino.size!==origem.size)){if(destino.exists)destino.delete();origem.copySync(destino)}
 let capa:string|null=null;
 const arqCapa=new File(pastaSub('capas'),id+'.jpg');
 if(arqCapa.exists)capa=arqCapa.uri;
 else try{const [img]=await withPdfDocument(path,d=>d.renderThumbnails({pages:[0],maxWidth:240,format:'jpeg',quality:80}));if(img){const f=new File(img.uri);f.copySync(arqCapa);capa=arqCapa.uri}}catch{capa=null}
 return {arquivo:destino.uri,capa};
}
async function textoDaPagina(pub:Publication|null,path:string,page:number){
 const doManifesto=pub?.manifest.pageTexts?.[String(page)];if(typeof doManifesto==='string'&&doManifesto.trim())return doManifesto;
 return (await withPdfDocument(path,d=>d.extractText(page)))??'';
}

export default function ReaderStudio({preview,onClosePreview,onNavigate,onMedia,onEbook,onAnimation,onVoices,onAccount,onAnimatedPDF,onSpatial,initialPDF,onConsumedPDF}:ReaderProps){
 const [pub,setPub]=useState<Publication|null>(null),[path,setPath]=useState<string|null>(null),[page,setPage]=useState(0),[count,setCount]=useState(0),[verified,setVerified]=useState(false),[status,setStatus]=useState('Importe o PDF Animado armazenado neste aparelho.'),[busy,setBusy]=useState(false);
 const [notesOpen,setNotesOpen]=useState(false),[drawerOpen,setDrawerOpen]=useState(false);
 const pendingStart=useRef<number|null>(null),revision=useRef(0),documentRevision=useRef(0),audio=useAudioPlaylist({loop:'none'}),viewer=useRef<PdfViewRef>(null);
 const audioStatus=useAudioPlaylistStatus(audio);const [audioPages,setAudioPages]=useState<Track[]>([]);const [preparing,setPreparing]=useState(false);
 const alive=useRef(true),importing=useRef(false);useEffect(()=>{alive.current=true;return()=>{alive.current=false;++revision.current;++documentRevision.current;leitura.current?.parar()}},[]);
 // ---- Novos estados: preferências, biblioteca, folhear, leitura em voz alta ----
 const [prefs,setPrefs]=useState<PreferenciasLeitor>(()=>lerPreferencias(lerTexto('preferencias.json')));
 const [prefsOpen,setPrefsOpen]=useState(false),[libraryOpen,setLibraryOpen]=useState(false);
 const [biblioteca,setBiblioteca]=useState<LivroBiblioteca[]>(()=>lerBiblioteca(lerTexto('biblioteca.json')));
 const livroAtual=useRef<string|null>(null);
 const [reduced,setReduced]=useState(false);
 const flip=useRef(new Animated.Value(1)).current,[flipDir,setFlipDir]=useState<1|-1|0>(0),lastPage=useRef<number|null>(null);
 const leitura=useRef<Leitura|null>(null),[lendo,setLendo]=useState(false),leituraAuto=useRef<number|null>(null);
 function mudarPrefs(next:PreferenciasLeitor){setPrefs(next);try{gravarTexto('preferencias.json',JSON.stringify(next))}catch(e){setStatus('Preferência não gravada: '+String(e))}}
 function mudarBiblioteca(fn:(l:LivroBiblioteca[])=>LivroBiblioteca[]){setBiblioteca(atual=>{const next=fn(atual);if(next!==atual)try{gravarTexto('biblioteca.json',gravarBiblioteca(next))}catch{/* lista segue em memória */}return next})}
 function pararLeitura(){leituraAuto.current=null;leitura.current?.parar();leitura.current=null;setLendo(false)}
 function pauseNarration(){++revision.current;audio.pause();setPreparing(false);pararLeitura()}
 function resetNarration(){pauseNarration();audio.clear();setAudioPages([])}
 const [art,setArt]=useState<NativeIllustration|null>(null);const seen=useRef(new PageVisit()),visualRevision=useRef(0);
 useEffect(()=>{seen.current.reset();setArt(null)},[pub]);
 useEffect(()=>{const token=++visualRevision.current;setArt(null);if(!pub||!verified)return;seen.current.enter(page);if(seen.current.has(page))return;void loadIllustration(pub,page).then(value=>{if(token===visualRevision.current&&value){setArt(value)}}).catch(e=>{if(token===visualRevision.current)setStatus(String(e))});return()=>{++visualRevision.current}},[pub,page,verified]);
 async function reviewArt(){if(!pub||!verified||seen.current.has(page))return;const token=++visualRevision.current;try{const value=await loadIllustration(pub,page,true);if(token===visualRevision.current&&value){setArt(value)}}catch(e){if(token===visualRevision.current)setStatus(String(e))}}
 const source=useMemo(()=>path?{filePath:path}:null,[path]);
 const tracks=pub&&verified?(pub.manifest.reviewOnly===true&&pub.manifest.releaseApproved===false?reviewVoices({manifest:pub.manifest,readResource:async()=>{throw Error('Native reader uses byte resources')}}):completeVoices({manifest:pub.manifest,readResource:async()=>{throw Error('Native reader uses byte resources')}})):[];
 const currentTrack=tracks[0]?.find(t=>t.pageIndex===page);
 async function openDocument(uri:string){
  const token=++documentRevision.current;setNotesOpen(false);resetNarration();setPub(null);setPath(null);setVerified(false);setPage(0);setCount(0);livroAtual.current=null;lastPage.current=null;
  const current=()=>alive.current&&documentRevision.current===token;
  try{const result=await prepareLocalDocument(uri,openLocalPublication,current);if(!result||!current())return;setPub(result.publication);setPath(result.path);setStatus('Abrindo páginas originais do PDF local.')}
  catch(e){if(current())setStatus(e instanceof Error?e.message:'Falha ao abrir arquivo.')}
 }
 async function importPDF(){
  if(importing.current)return;importing.current=true;setBusy(true);
  try{const pick=await DocumentPicker.getDocumentAsync({type:'application/pdf',copyToCacheDirectory:true});if(!pick.canceled&&alive.current){nomeImportado.current=pick.assets[0].name??null;irPara.current=null;await openDocument(pick.assets[0].uri)}}
  catch(e){if(alive.current)setStatus(e instanceof Error?e.message:'Falha ao abrir arquivo.')}
  finally{importing.current=false;if(alive.current)setBusy(false)}
 }
 const nomeImportado=useRef<string|null>(null);

 // Escanear documento e assinar com o dedo
 const [assinarAberto,setAssinarAberto]=useState(false),[tracos,setTracos]=useState<Traco[]|null>(null),[lugar,setLugar]=useState<Lugar>({pagina:0,x:0.5,y:0.72,largura:0.35});
 const [areaPapel,setAreaPapel]=useState({w:300,h:400}),[aspecto,setAspecto]=useState(1.414),[ultimoAssinado,setUltimoAssinado]=useState<string|null>(null);
 const bytesAtuais=useRef<Uint8Array|null>(null);
 async function escanear(){
  if(importing.current)return;importing.current=true;setBusy(true);
  try{const uri=await escanearParaPdf();if(uri&&alive.current){nomeImportado.current=tituloDoArquivo(uri);irPara.current=null;setStatus('Documento escaneado e salvo em PDF.');await openDocument(uri)}}
  catch(e){if(alive.current)setStatus('Escanear: '+(e instanceof Error?e.message:String(e)))}
  finally{importing.current=false;if(alive.current)setBusy(false)}
 }
 async function prepararAssinatura(t:Traco[]){
  setAssinarAberto(false);if(!path)return;
  try{const b=await new File(path.startsWith('file:')?path:'file://'+path).bytes();const doc=await PDFDocument.load(b);const pg=doc.getPage(page);
   if(pg.getRotation().angle%180!==0)throw Error('esta página está girada; a assinatura ainda não pode ser posta nela.');
   const {width,height}=pg.getSize();bytesAtuais.current=b;const asp=height/width;setAspecto(asp);
   const l={pagina:page,x:0.5,y:0.72,largura:0.35};const r=retanguloPagina(areaPapel,asp);setLugar(limitarLugar(l,l.largura*r.w*proporcao(t)/r.h));setTracos(t);
   setStatus('Arraste a assinatura até o lugar certo e toque em Assinar aqui.')}
  catch(e){setStatus('Assinar: '+(e instanceof Error?e.message:String(e)))}
 }
 // Assinatura feita na Estação Digital: assim que o PDF abre e é conferido, entra direto no ajuste de lugar.
 useEffect(()=>{if(!verified||!path||!haAssinatura())return;const t=retirarAssinatura();if(t)void prepararAssinatura(t)},[verified,path]);
 async function carimbar(){
  if(!tracos||!bytesAtuais.current||!path)return;setBusy(true);
  try{const out=await assinarPdf(bytesAtuais.current,tracos,lugar,dataBrasil());const uri=gravarAssinado(nomeImportado.current??tituloDoArquivo(path),out);
   setTracos(null);bytesAtuais.current=null;setUltimoAssinado(uri);nomeImportado.current=tituloDoArquivo(uri);irPara.current=lugar.pagina;await openDocument(uri);setStatus('PDF assinado salvo. O original não foi alterado.')}
  catch(e){setStatus('Assinar: '+(e instanceof Error?e.message:String(e)))}
  finally{if(alive.current)setBusy(false)}
 }
 useEffect(()=>{if(!initialPDF||importing.current)return;importing.current=true;setBusy(true);onConsumedPDF();irPara.current=null;nomeImportado.current=null;void openDocument(initialPDF).finally(()=>{importing.current=false;if(alive.current)setBusy(false)})},[initialPDF]);
 async function listen(track:Track){if(!pub||!verified)return;resetNarration();const token=++revision.current;const current=()=>alive.current&&token===revision.current;setPreparing(true);try{const sequence=contiguousNarration(tracks[0]??[],track);const uris=await prepareNarration(sequence,t=>localAudioFile(pub,t),current);if(!uris||!current())return;for(const uri of uris)audio.add({uri});setAudioPages(sequence);aplicarVelocidade(prefs.velocidade);audio.play();setStatus(track.voiceName+' | narração local contínua')}catch(e){if(current()){audio.clear();setAudioPages([]);setStatus(e instanceof Error?e.message:'Falha de áudio.')}}finally{if(current())setPreparing(false)}}
 function acceptPage(next:number,total:number){
  try{verifyNativePage(next,total,pub?.manifest.pageCount);setPage(next);setCount(total);setVerified(true);setStatus(pub?'PDF e manifesto correspondentes.':'PDF convencional aberto localmente.')}
  catch(e){resetNarration();setVerified(false);setCount(0);setStatus(e instanceof Error?e.message:'Identidade de página inválida.')}
 }
 // Velocidade da narração embutida: preferência de escuta, não altera a gravação aprovada. 1x = como antes.
 function aplicarVelocidade(v:number){try{if(audio.playbackRate!==v)audio.playbackRate=v}catch{/* aparelho sem ajuste de velocidade */}}
 useEffect(()=>{if(audioPages.length)aplicarVelocidade(prefs.velocidade)},[prefs.velocidade,audioPages.length]);
 // Zoom da página.
 useEffect(()=>{if(verified)viewer.current?.zoomTo(prefs.zoom,{animated:!reduced})},[prefs.zoom,verified,path]);
 // Movimento reduzido.
 useEffect(()=>{let ok=true;void AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(ok)setReduced(v)}).catch(()=>{});const sub=AccessibilityInfo.addEventListener('reduceMotionChanged',v=>setReduced(v));return()=>{ok=false;sub.remove()}},[]);
 const viewGeneration=documentRevision.current;
 const efeitoProprio=pub&&verified?pageEffectFor(pub.manifest.pageEffects,count,page):null;
 // Folhear: só quando a página muda de verdade e o livro não tem efeito próprio.
 useEffect(()=>{if(!verified)return;const sentido=sentidoFolhear(lastPage.current,page);lastPage.current=page;flip.stopAnimation();
  if(!usarFolhear(prefs.folhear,sentido,!!efeitoProprio)){flip.setValue(1);setFlipDir(0);return}
  setFlipDir(sentido);flip.setValue(0);const a=Animated.timing(flip,{toValue:1,duration:duracaoFolhear(reduced),easing:Easing.out(Easing.cubic),useNativeDriver:true});a.start(({finished})=>{if(finished)setFlipDir(0)});return()=>a.stop()},[page,verified]);
 // Biblioteca: registra o livro aberto (cópia, capa, última página).
 useEffect(()=>{if(preview||!verified||!path||!count)return;let ok=true;const gen=viewGeneration;void(async()=>{try{const id=await identidadeDoArquivo(path);if(!ok||documentRevision.current!==gen)return;const guardado=await guardarNaBiblioteca(path,id);if(!ok||documentRevision.current!==gen)return;livroAtual.current=id;const ja=biblioteca.some(x=>x.id===id);mudarBiblioteca(l=>atualizarPagina(registrarLivro(l,{id,titulo:pub?.manifest.title?.trim()||tituloDoArquivo(nomeImportado.current??path),arquivo:guardado.arquivo,capa:guardado.capa,paginas:count},new Date()),id,page));if(!ja)avisar({titulo:'Livro na biblioteca',texto:pub?.manifest.title?.trim()||tituloDoArquivo(nomeImportado.current??path),tipo:'info'})}catch(e){if(ok)setStatus('Biblioteca: '+(e instanceof Error?e.message:String(e)))}})();return()=>{ok=false}},[verified,path,count]);
 useEffect(()=>{const id=livroAtual.current;if(id&&verified)mudarBiblioteca(l=>atualizarPagina(l,id,page))},[page,verified]);
 async function abrirDaBiblioteca(item:LivroBiblioteca){setLibraryOpen(false);const f=new File(item.arquivo);if(!f.exists){mudarBiblioteca(l=>removerLivro(l,item.id));setStatus('O arquivo de "'+item.titulo+'" não está mais neste aparelho e saiu da biblioteca.');return}
  if(importing.current)return;importing.current=true;setBusy(true);nomeImportado.current=item.titulo;irPara.current=item.ultimaPagina;try{await openDocument(item.arquivo)}finally{importing.current=false;if(alive.current)setBusy(false)}}
 const irPara=useRef<number|null>(null);
 useEffect(()=>{if(verified&&irPara.current!==null){const p=irPara.current;irPara.current=null;if(p>0&&p<count)viewer.current?.goToPage(p)}},[verified,count]);
 function esquecer(item:LivroBiblioteca){Alert.alert('Tirar da biblioteca?',item.titulo,[{text:'Cancelar',style:'cancel'},{text:'Tirar',style:'destructive',onPress:()=>{mudarBiblioteca(l=>removerLivro(l,item.id));for(const u of [item.arquivo,item.capa])if(u&&u.includes('pdfanimado-leitor-v1')&&livroAtual.current!==item.id)try{new File(u).delete()}catch{/* já apagado */}}}])}
 // Ler em voz alta (sem narração embutida): página atual e segue para as próximas até parar.
 async function lerEmVoz(p:number){
  if(!path||!verified)return;
  if(!estaInstalado()){setStatus('Para ler em voz alta, instale as vozes em Vozes.');return}
  pararLeitura();const gen=documentRevision.current;leituraAuto.current=p;setLendo(true);
  try{let atual=p;while(alive.current&&leituraAuto.current===atual&&documentRevision.current===gen){
   const texto=(await textoDaPagina(pub,path,atual)).trim();if(leituraAuto.current!==atual)break;
   if(texto){setStatus('Lendo a página '+(atual+1)+'…');const l=lerEmVozAlta(texto,lerVozEscolhida(),{velocidade:prefs.velocidade,aoEstado:m=>{if(leituraAuto.current===atual)setStatus('Página '+(atual+1)+': '+m)}});leitura.current=l;await l.fim;if(leitura.current!==l||leituraAuto.current!==atual)break}
   else setStatus('A página '+(atual+1)+' não tem texto para ler.');
   if(atual+1>=count){setStatus('Leitura em voz alta concluída.');break}
   atual+=1;leituraAuto.current=atual;viewer.current?.goToPage(atual)}
  }catch(e){setStatus('Leitura em voz alta: '+(e instanceof Error?e.message:String(e)))}
  finally{if(documentRevision.current===gen&&alive.current){leitura.current=null;leituraAuto.current=null;setLendo(false)}}
 }
 // Se a pessoa trocar de página na mão, a leitura em voz alta para.
 useEffect(()=>{if(leituraAuto.current!==null&&leituraAuto.current!==page)pararLeitura()},[page]);
 const cores=coresDoTema(prefs.tema),k=prefs.letra;
 const button=(label:string,action:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={action} style={[s.button,{backgroundColor:cores.botao},disabled&&s.disabled]}><Text style={[s.buttonText,{color:cores.botaoTexto,fontSize:15*k}]}>{label}</Text></Pressable>;
 const sub=[s.subtitle,{color:cores.texto,fontSize:14*k}];
 const q=quadroFolhear(flipDir,0,reduced),v=(a:number,b:number)=>flip.interpolate({inputRange:[0,1],outputRange:[a,b],extrapolate:'clamp'});
 const giro=flip.interpolate({inputRange:[0,1],outputRange:[q.giroY+'deg','0deg'],extrapolate:'clamp'});
 const ajuste=(nome:string,campo:'letra'|'zoom'|'velocidade')=><View style={s.row}><Text style={[sub,s.prefLabel]}>{nome}: {rotulo(prefs[campo])}</Text>{button('−',()=>mudarPrefs(passo(prefs,campo,-1)),!podeMudar(prefs,campo,-1))}{button('+',()=>mudarPrefs(passo(prefs,campo,1)),!podeMudar(prefs,campo,1))}</View>;
 const claro=prefs.tema==='claro';
 return <View style={[s.root,claro?estiloFundo:{backgroundColor:cores.fundo}]}><SafeAreaView style={{flex:1}}><View style={s.body}>
  {(!source||preview)&&<View style={s.topoMarca}>{<Brand escuro={!claro}/>}</View>}
  <View style={s.topo}>{preview?button('Voltar ao projeto',()=>{pauseNarration();onClosePreview?.()}):button('Menu lateral',()=>setDrawerOpen(true))}{button('Preferências',()=>setPrefsOpen(true))}</View>{!preview&&!source&&<ScrollView testID="leitor-inicio" style={{flex:1}} contentContainerStyle={{gap:14,paddingBottom:8}}>
  <Pressable testID="escanear-documento" accessibilityRole="button" accessibilityLabel="Escanear documento. Tire uma foto para escanear." disabled={busy} onPress={()=>void escanear()} style={[s.scan,{backgroundColor:cores.painel},busy&&s.disabled]}><IconeCamera cor={cores.titulo}/><Text style={[s.scanText,{color:cores.texto,fontSize:16*k}]}>Tire uma foto para escanear</Text></Pressable>
  <View style={s.row}>{button(busy?'Verificando…':'Abrir PDF local',()=>void importPDF(),busy)}{button('Biblioteca ('+biblioteca.length+')',()=>setLibraryOpen(true))}</View>
  {biblioteca.length>0&&<ScrollView horizontal keyboardShouldPersistTaps="handled" style={s.shelf} contentContainerStyle={s.shelfContent}>{biblioteca.slice(0,12).map(item=><Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Abrir '+item.titulo+', '+descricaoLivro(item)} onPress={()=>void abrirDaBiblioteca(item)} style={[s.book,{backgroundColor:cores.painel}]}>{item.capa?<Image source={{uri:item.capa}} style={s.cover} resizeMode="cover"/>:<View style={[s.cover,s.noCover]}><Text style={s.noCoverText}>PDF</Text></View>}<Text numberOfLines={2} style={[s.bookTitle,{color:cores.texto,fontSize:13*k}]}>{item.titulo}</Text><Text style={[s.bookPage,{color:cores.texto,fontSize:11*k}]}>{descricaoLivro(item)}</Text></Pressable>)}</ScrollView>}</ScrollView>}
  {source&&!preview&&<View style={s.row}>{button('Fechar PDF',()=>{documentRevision.current++;resetNarration();setTracos(null);setPub(null);setPath(null);setVerified(false);setPage(0);setCount(0);setStatus('')})}{button('Biblioteca ('+biblioteca.length+')',()=>setLibraryOpen(true))}</View>}
  {source&&<><Text style={sub}>{(pub?.manifest.reviewOnly?'REVISÃO PRIVADA · NÃO LIBERADO':pub?.manifest.title||'PDF')+' · '+(count?'Página '+(page+1)+' de '+count:'Abrindo páginas…')}</Text>
   <Animated.View onLayout={e=>setAreaPapel({w:e.nativeEvent.layout.width,h:e.nativeEvent.layout.height})} style={[s.paper,{backgroundColor:cores.papel},flipDir!==0&&{opacity:v(q.opacidade,1),transform:[{perspective:1200},{translateX:v(q.deslocX,0)},{rotateY:giro}]}]}><PageEffectSurface visitKey={viewGeneration+":"+page} effect={efeitoProprio}><PdfView key={viewGeneration} ref={viewer} style={s.pdf} source={source} horizontal enablePaging fitPolicy="page"
    onLoad={({pageCount})=>{if(documentRevision.current!==viewGeneration)return;try{const start=preview?previewStart(preview,pageCount):0;pendingStart.current=start||null;if(start)viewer.current?.goToPage(start);else acceptPage(0,pageCount)}catch(e){setStatus(String(e));setVerified(false)}}}
    onPageChange={({page:next,pageCount})=>{if(documentRevision.current!==viewGeneration)return;if(pendingStart.current!==null&&next!==pendingStart.current)return;pendingStart.current=null;acceptPage(next,pageCount)}}
    onError={error=>{if(documentRevision.current===viewGeneration){resetNarration();setVerified(false);setStatus(error.message)}}}/>{pub&&verified&&<TextoAnimadoSobre itens={textosDaPagina((pub.manifest as {pageTextAnimations?:unknown}).pageTextAnimations,count,page)} visita={viewGeneration+':'+page}/>}</PageEffectSurface>{tracos&&<PosicionarAssinatura tracos={tracos} area={areaPapel} aspecto={aspecto} pagina={lugar.pagina} lugar={lugar} onLugar={setLugar}/>}{flipDir!==0&&!reduced&&<Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[s.flipShade,{opacity:v(q.sombra,0)}]}/>}</Animated.View>
   {tracos&&<View style={s.row}><BotoesTamanho lugar={lugar} onLugar={setLugar} alturaFracao={l=>{const r=retanguloPagina(areaPapel,aspecto);return l.largura*r.w*proporcao(tracos)/r.h}}/>{button(busy?'Assinando…':'Assinar aqui',()=>void carimbar(),busy)}{button('Cancelar assinatura',()=>{setTracos(null);bytesAtuais.current=null})}</View>}
   <ScrollView testID="leitor-controles" style={s.controles} contentContainerStyle={{gap:10}}>
   {/* Primeiro da lista: em tela pequena (iPhone SE) ficava escondido atrás da barra de baixo. */}
   {verified&&!currentTrack&&<View style={s.row}>{lendo?button('Parar leitura em voz alta',pararLeitura):button('Ler em voz alta',()=>{resetNarration();void lerEmVoz(page)})}</View>}
   <View style={s.row}>{button('Anterior',()=>viewer.current?.goToPage(page-1),!verified||page===0)}{button('Próxima',()=>viewer.current?.goToPage(page+1),!verified||page+1>=count)}</View>
   {!preview&&verified&&path&&count>0&&<ReaderCheckpoint key={viewGeneration} path={path} count={count} page={page} onGo={p=>viewer.current?.goToPage(p)}/>}
   <View style={s.row}>{button(preparing?'Verificando áudio…':'Ouvir a partir desta página',()=>{if(currentTrack)void listen(currentTrack)},!currentTrack||preparing)}{button('Pausar',pauseNarration,!preparing&&!audioPages.length)}{button('Continuar narração',()=>audio.play(),preparing||!audioPages.length||audioStatus.playing)}</View>
   {audioPages[audioStatus.currentIndex]&&<Text style={sub}>Narração: {audioPages[audioStatus.currentIndex].voiceName} · página {audioPages[audioStatus.currentIndex].pageIndex+1}</Text>}
   {!tracos&&verified&&path&&<View style={s.row}>{button('Assinar com o dedo',()=>{pauseNarration();setAssinarAberto(true)})}{ultimoAssinado&&button('Compartilhar PDF assinado',()=>void compartilharArquivo({uri:ultimoAssinado,nome:tituloDoArquivo(ultimoAssinado)+'.pdf'}).catch(e=>setStatus(String(e))))}</View>}
   {verified&&button('Notas e marcadores',()=>setNotesOpen(true))}
   {pub&&verified&&actionsForPage(pub.manifest.pageActions,count,page).map(action=><React.Fragment key={action.id}>{button(action.label,()=>viewer.current?.goToPage(action.destinationPage))}</React.Fragment>)}
   {pub&&verified&&pageLinksFor(pub.manifest.pageLinks,count,page).map(link=><React.Fragment key={link.id}>{button(link.label,()=>Alert.alert('Abrir endereço externo?',link.url,[{text:'Cancelar',style:'cancel'},{text:'Abrir',onPress:()=>{void Linking.openURL(link.url).catch(e=>setStatus(String(e)))}}]))}</React.Fragment>)}
   {pub&&verified&&<NativePageAnimation key={viewGeneration+':animation:'+page} publication={pub} page={page}/>}
   {pub&&verified&&<NativePageMedia key={viewGeneration+':'+page} publication={pub} page={page}/>}
   {pub&&verified&&!seen.current.has(page)&&selectIllustration(pub,page,true)&&button('Visualizar arte pendente (revisão)',()=>void reviewArt())}
   </ScrollView>
  </>}
  <Text accessibilityLiveRegion="polite" style={sub}>{status}</Text>
 </View>{art&&<NativeDepthOverlay asset={art} onPresented={()=>{if(art.page===page)seen.current.mark(art.page)}} onClose={()=>setArt(null)} onError={message=>{setArt(null);setStatus('3D indisponível: '+message)}}/>}{notesOpen&&verified&&path&&<ReaderNotes key={viewGeneration} path={path} count={count} page={page} onGo={p=>viewer.current?.goToPage(p)} onClose={()=>setNotesOpen(false)}/>}<StudioDrawer visible={drawerOpen} onClose={()=>setDrawerOpen(false)} onNavigate={next=>{setDrawerOpen(false);if(next!=='reader')pauseNarration();onNavigate(next)}}/>
 <AssinarDedo visivel={assinarAberto} onFechar={()=>setAssinarAberto(false)} onPronto={t=>void prepararAssinatura(t)}/>
 <Modal visible={prefsOpen} transparent animationType={reduced?'fade':'slide'} onRequestClose={()=>setPrefsOpen(false)}><View style={s.scrim}><SafeAreaView accessibilityViewIsModal style={[s.sheet,{backgroundColor:cores.painel}]}><ScrollView contentContainerStyle={s.sheetBody}>
  <Text accessibilityRole="header" style={[s.sheetTitle,{color:cores.titulo,fontSize:22*k}]}>Preferências de leitura</Text>
  {ajuste('Tamanho da letra','letra')}
  {ajuste('Zoom da página','zoom')}
  {ajuste('Velocidade da narração','velocidade')}
  <View style={s.row}><Text style={[sub,s.prefLabel]}>Tema: {prefs.tema==='escuro'?'escuro':'claro'}</Text>{button(prefs.tema==='escuro'?'Usar tema claro':'Usar tema escuro',()=>mudarPrefs({...prefs,tema:prefs.tema==='escuro'?'claro':'escuro'}))}</View>
  <View style={s.row}><Text style={[sub,s.prefLabel]}>Folhear ao trocar de página: {prefs.folhear?'ligado':'desligado'}{reduced?' (movimento reduzido: só esmaece)':''}</Text>{button(prefs.folhear?'Desligar':'Ligar',()=>mudarPrefs({...prefs,folhear:!prefs.folhear}))}</View>
  <View style={s.row}>{button('Voltar ao padrão',()=>mudarPrefs({...PADRAO_LEITOR}))}{button('Fechar',()=>setPrefsOpen(false))}</View>
 </ScrollView></SafeAreaView></View></Modal>
 <Modal visible={libraryOpen} transparent animationType={reduced?'fade':'slide'} onRequestClose={()=>setLibraryOpen(false)}><View style={s.scrim}><SafeAreaView accessibilityViewIsModal style={[s.sheet,{backgroundColor:cores.painel}]}><ScrollView contentContainerStyle={s.sheetBody}>
  <Text accessibilityRole="header" style={[s.sheetTitle,{color:cores.titulo,fontSize:22*k}]}>Biblioteca</Text>
  {biblioteca.length===0&&<Text style={sub}>Os PDFs que você abrir aparecem aqui, com a capa e a página onde parou.</Text>}
  {biblioteca.map(item=><View key={item.id} style={s.libRow}><Pressable accessibilityRole="button" accessibilityLabel={'Abrir '+item.titulo+', '+descricaoLivro(item)} onPress={()=>void abrirDaBiblioteca(item)} style={s.libOpen}>{item.capa?<Image source={{uri:item.capa}} style={s.libCover} resizeMode="cover"/>:<View style={[s.libCover,s.noCover]}><Text style={s.noCoverText}>PDF</Text></View>}<View style={s.libText}><Text numberOfLines={2} style={[s.bookTitle,{color:cores.texto,fontSize:15*k}]}>{item.titulo}</Text><Text style={[s.bookPage,{color:cores.texto,fontSize:13*k}]}>{descricaoLivro(item)}</Text></View></Pressable>{button('Tirar',()=>esquecer(item))}</View>)}
  {button('Fechar',()=>setLibraryOpen(false))}
 </ScrollView></SafeAreaView></View></Modal>
 {!preview&&<BottomNavigation active="reader" onNavigate={onNavigate}/>}
 </SafeAreaView></View>
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#07192c'},body:{flex:1,paddingHorizontal:16,paddingTop:12,paddingBottom:6,gap:10},title:{color:'#33d6ba',fontSize:30,fontWeight:'700'},subtitle:{color:'#c0cddd',fontSize:14},paper:{flex:1,minHeight:180,backgroundColor:'#fffdf6',borderRadius:14,overflow:'hidden'},pdf:{flex:1},row:{flexDirection:'row',gap:12,flexWrap:'wrap',alignItems:'center'},button:{backgroundColor:'#16645e',paddingVertical:12,paddingHorizontal:16,borderRadius:20,borderWidth:1,borderColor:'rgba(255,255,255,0.95)',shadowColor:'#0a4c5a',shadowOpacity:0.12,shadowRadius:8,shadowOffset:{width:0,height:3},elevation:2},disabled:{opacity:0.4},buttonText:{color:'white',fontSize:15,fontWeight:'600'},
 topo:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:10,flexGrow:0,flexShrink:0},topoMarca:{flexDirection:'row',alignItems:'center',justifyContent:'center',flexGrow:0,flexShrink:0,minHeight:60},
 scan:{flexDirection:'row',alignItems:'center',gap:14,padding:14,borderRadius:16},scanText:{fontWeight:'700',flexShrink:1},
 controles:{flexGrow:0,flexShrink:0,minHeight:110,maxHeight:'34%'},
 flipShade:{position:'absolute',top:0,right:0,bottom:0,left:0,backgroundColor:'#000'},
 shelf:{flexGrow:0},shelfContent:{gap:12,paddingVertical:4},book:{width:120,borderRadius:12,padding:8,gap:4},cover:{width:104,height:140,borderRadius:8,backgroundColor:'#fffdf6'},noCover:{alignItems:'center',justifyContent:'center'},noCoverText:{color:'#16645e',fontWeight:'800',fontSize:20},bookTitle:{fontWeight:'700'},bookPage:{opacity:0.85},
 scrim:{flex:1,backgroundColor:'rgba(0,0,0,0.5)',justifyContent:'flex-end'},sheet:{maxHeight:'85%',borderTopLeftRadius:22,borderTopRightRadius:22},sheetBody:{padding:20,gap:14},sheetTitle:{fontWeight:'800'},prefLabel:{flexShrink:1,minWidth:160},
 libRow:{flexDirection:'row',alignItems:'center',gap:10},libOpen:{flex:1,flexDirection:'row',alignItems:'center',gap:12},libCover:{width:56,height:76,borderRadius:6,backgroundColor:'#fffdf6'},libText:{flex:1,gap:2}});
