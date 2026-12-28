import React,{useEffect,useState,useRef} from 'react';
import {ScrollView,Text,TextInput,Pressable,View,StyleSheet,Keyboard,Image,Platform,AppState,Modal,PanResponder,useWindowDimensions,type ImageSourcePropType} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Directory,File,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import {coverMime} from './bookCover';
import {bookImageFromNeuralArchive,readBookImage} from './bookImage';
import {recentNeuralArchives} from './localIllustration';
import type {Digest} from './nativePortableWriter';
const imageDigest:Digest=async bytes=>Array.from(new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256,Uint8Array.from(bytes))),b=>b.toString(16).padStart(2,'0')).join('');
import {PdfView} from 'react-native-pdf-jsi';
import {emptyBook,paragraph,validateBook,normalizeBookLink,aplicarAoLivro,adicionarCapitulo,removerCapitulo,moverCapitulo,renomearCapitulo,corDoTitulo,letraDoTitulo,layoutDaPagina,MIN_LETRA,type Draft,type Style,type Font,type PageLayout} from './bookModel';
import {abrirRascunho,salvarRascunho,type GuardaRascunho} from './ebookRascunho';
import {exportBook} from './bookExport';
import {alternarNoTrecho,aplicarAoTrecho,trechoTem,limparTrecho,semMarcaNosTrechos,reposicionarTrechos,pedacos,type Marcas} from './ebookTrechos';
import {executarAcao,rotuloDaAcao,acoesPara,type AcaoArquivo} from './compartilhar';
import {palette} from './ApprovedGlass';
import {ebookTabs,chapterNeighbor,type EbookTab} from './approvedEditorModel';
import {escolherImagem} from './galeria';
import {retirarPedido} from './studioHandoff';
import {comecarDitado,type Ditado} from './dictationNative';
import {partesDoTitulo,nomeEmEdicao,tituloCompleto,temPrefixo,tituloComNome,renumerar,destinoDoArrasto,moverCapituloPara,proximaLista,revisarTexto,dividirEmParagrafos,sugerirNomeDoCapitulo,contagem,maisRepetidas,tituloDoPedido,sugerirTitulosDoLivro,sumarioDoLivro,pedidoDeImagemDoCapitulo} from './ebookTela';
// Rascunho em duas vagas no aparelho (ver ebookRascunho.ts); o arquivo antigo de uma vaga continua sendo lido.
function guardaDoAparelho():GuardaRascunho{const dir=new Directory(Paths.document,'pdfanimado-ebook-rascunho-v2');dir.create({idempotent:true,intermediates:true});const vaga=(v:0|1)=>new File(dir,'vaga-'+v+'.json');return {ler:v=>{const f=v==='antigo'?new File(Paths.document,'pdfanimado-ebook-draft-v1.json'):vaga(v);return f.exists?f.textSync():null},gravar:(v,texto)=>{const f=vaga(v);if(!f.exists)f.create();f.writeSync(texto)}}}
// Prévia na tela com a mesma família de letra do PDF (Times, Helvetica e Courier).
const familia=(f:Font)=>Platform.select({ios:{Serif:'Times New Roman',Sans:'Helvetica',Mono:'Courier'}[f],default:{Serif:'serif',Sans:'sans-serif',Mono:'monospace'}[f]});
const nomeDaLetra:Record<Font,string>={Serif:'Serifada',Sans:'Sem serifa',Mono:'Máquina de escrever'};
const coresDeTitulo=['#7a1e1e','#07192c','#222222','#000080','#0F766E','#B91C1C'];
// Peças recortadas da tela aprovada 04-criar-ebook.png (ver assets/approved/ebook-pecas/pecas.json).
const E={
 fundo:require('./assets/approved/estudio-pecas/fundo.jpg'),logo:require('./assets/approved/ilustrar-pecas/logo.png'),
 voltar:require('./assets/approved/ilustrar-pecas/voltar.png'),ajuda:require('./assets/approved/ilustrar-pecas/ajuda.png'),
 livro:require('./assets/approved/ebook-pecas/livro-cabecalho.png'),lapis:require('./assets/approved/ebook-pecas/lapis-capa.png'),
 livroCapa:require('./assets/approved/ebook-pecas/livro-capa.png'),livroCapitulos:require('./assets/approved/ebook-pecas/livro-capitulos.png'),
 alinharEsq:require('./assets/approved/ebook-pecas/alinhar-esquerda.png'),alinharJust:require('./assets/approved/ebook-pecas/alinhar-justificar.png'),
 lista:require('./assets/approved/ebook-pecas/lista.png'),link:require('./assets/approved/ebook-pecas/link.png'),aa:require('./assets/approved/ebook-pecas/aa.png'),
 margens:require('./assets/approved/ebook-pecas/margens.png'),espacamento:require('./assets/approved/ebook-pecas/espacamento.png'),
 nuvem:require('./assets/approved/ebook-pecas/nuvem-salvo.png'),olho:require('./assets/approved/ebook-pecas/olho.png'),exportar:require('./assets/approved/ebook-pecas/exportar.png'),
};
const ICONE_ABA:Record<EbookTab,{src:ImageSourcePropType;cor?:boolean}>={Editor:{src:require('./assets/approved/ebook-pecas/aba-editor.png')},Imagens:{src:require('./assets/approved/ebook-pecas/aba-imagens.png')},IA:{src:require('./assets/approved/ebook-pecas/aba-ia.png'),cor:true},Layout:{src:require('./assets/approved/ebook-pecas/aba-layout.png')},Tipografia:{src:require('./assets/approved/ebook-pecas/aba-tipografia.png')},'Configurações':{src:require('./assets/approved/ebook-pecas/aba-config.png')}};
const LAYOUTS:{id:PageLayout;src:ImageSourcePropType;nome:string}[]=[
 {id:'pagina',src:require('./assets/approved/ebook-pecas/pagina-texto.png'),nome:'Cada capítulo em página nova'},
 {id:'continuo',src:require('./assets/approved/ebook-pecas/pagina-dividida.png'),nome:'Capítulos seguidos, separados por um traço'},
 {id:'abertura',src:require('./assets/approved/ebook-pecas/pagina-colunas.png'),nome:'Capítulo com página de abertura'},
];
const ink='#0b2233',teal='#0f9ea6',tealEscuro='#0b7f87',cinza='#4f6372',linha='#d9e8ee';
const AJUDA='Como usar esta tela:\n\n• Capa: toque no lápis para escolher a imagem da capa, ajustar ou preencher. O título do livro fica logo abaixo.\n• Capítulos: toque num capítulo para abrir. Para mudar a ordem, segure os pontinhos ⋮⋮ e arraste para cima ou para baixo (ou use Subir e Descer).\n• Editor: escreva no texto branco. B, I, U e S formatam o trecho selecionado (ou o parágrafo todo). Os ícones ao lado alinham, fazem lista e colocam link.\n• Tipografia: letra, tamanho (A− e A+) e cor (A).\n• Layout: como os capítulos ficam nas páginas. Margens e Espaçamento ajustam a página.\n• IA (sem internet): sugere título do livro e nome do capítulo a partir do seu texto, mostra o sumário, revisa espaços e pontuação, divide em parágrafos, conta palavras, dita por voz e manda o capítulo para o Ilustrar desenhar a imagem. Não escreve texto sozinho; nada é inventado.\n• O livro é salvo sozinho. Pré-visualizar mostra o PDF; Exportar gera o arquivo para compartilhar.';

// Alça ⋮⋮ para arrastar o capítulo. Fica com o gesto até soltar (a rolagem da tela não rouba o arraste).
function Alca({rotulo,cor,tamanho,onInicio,onMover,onSoltar,onCancelar,onSubir,onDescer}:{rotulo:string;cor:string;tamanho:number;onInicio:()=>void;onMover:(dy:number)=>void;onSoltar:(dy:number)=>void;onCancelar:()=>void;onSubir:()=>void;onDescer:()=>void}){
 const cb=useRef({onInicio,onMover,onSoltar,onCancelar});cb.current={onInicio,onMover,onSoltar,onCancelar};
 const pr=useRef(PanResponder.create({onStartShouldSetPanResponder:()=>true,onStartShouldSetPanResponderCapture:()=>true,onMoveShouldSetPanResponder:()=>true,onMoveShouldSetPanResponderCapture:()=>true,onPanResponderTerminationRequest:()=>false,
  onPanResponderGrant:()=>cb.current.onInicio(),onPanResponderMove:(_,g)=>cb.current.onMover(g.dy),onPanResponderRelease:(_,g)=>cb.current.onSoltar(g.dy),onPanResponderTerminate:()=>cb.current.onCancelar()})).current;
 const ponto={width:tamanho*.22,height:tamanho*.22,borderRadius:tamanho*.11,backgroundColor:cor};
 return <View {...pr.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel={rotulo} accessibilityHint="Segure e arraste para mudar a ordem" accessibilityActions={[{name:'decrement',label:'Subir'},{name:'increment',label:'Descer'}]} onAccessibilityAction={e=>e.nativeEvent.actionName==='decrement'?onSubir():onDescer()} hitSlop={10} style={{width:tamanho,paddingVertical:tamanho*.2,paddingHorizontal:tamanho*.2,flexDirection:'row',flexWrap:'wrap',columnGap:tamanho*.16,rowGap:tamanho*.12,justifyContent:'center'}}>{Array.from({length:6},(_,i)=><View key={i} style={ponto}/>)}</View>;
}

// Peças fora do componente: assim não são recriadas a cada letra digitada (o teclado não fecha).
function Icone({src,t,cor}:{src:ImageSourcePropType;t:number;cor?:string}){return <Image source={src} resizeMode="contain" style={{width:t,height:t,tintColor:cor}}/>}
function CaixaVidro({u,estilo,children}:{u:number;estilo?:object;children?:React.ReactNode}){return <View style={[s.vidro,{borderRadius:36*u,padding:18*u},estilo]}>{children}</View>}
function CaixaFerramenta({u,titulo,texto,children}:{u:number;titulo:string;texto?:string;children?:React.ReactNode}){const fs=(n:number,min=14)=>Math.max(n*u,min);return <CaixaVidro u={u} estilo={{marginTop:14*u,gap:10*u}}><Text style={{fontSize:fs(28,16),fontWeight:'800',color:ink}}>{titulo}</Text>{!!texto&&<Text style={{fontSize:fs(24),color:'#1d3445',lineHeight:fs(24)*1.35}}>{texto}</Text>}{children}</CaixaVidro>}

export default function EbookStudio({onBack,onOpenPDF,onCreateAnimated,onIlustrar}:{onBack:()=>void;onOpenPDF:(uri:string)=>void;onCreateAnimated:(uri:string)=>void;onIlustrar?:(pedido:string)=>void}){
 const [tab,setTab]=useState<EbookTab>('Editor'),[saveState,setSaveState]=useState('Abrindo projeto…');
 const [d,setD]=useState<Draft>(emptyBook),[ci,setCi]=useState(0),[pi,setPi]=useState(0),[status,setStatus]=useState(''),[preview,setPreview]=useState<string|null>(null),[ready,setReady]=useState(false);const history=useRef<Draft[]>([]),future=useRef<Draft[]>([]);
 const gravado=useRef<{seq:number;vaga:0|1|null}>({seq:0,vaga:null}),pendente=useRef(false),ciRef=useRef(0);ciRef.current=ci;
 useEffect(()=>{try{const aberto=abrirRascunho(guardaDoAparelho());if(aberto){setD(aberto.livro);setCi(aberto.capitulo);gravado.current={seq:aberto.seq,vaga:aberto.vaga};setSaveState(aberto.aviso||'Rascunho reaberto do aparelho');if(aberto.aviso)setStatus(aberto.aviso)}else setSaveState('Livro novo');setReady(true)}catch(e){setStatus('Projeto não carregado: '+String(e));setSaveState('Original preservado; não foi carregado.');setReady(false)}},[]);
 // Salvamento automático: meio segundo depois da última mudança, e na hora quando o app vai para o fundo ou a tela fecha.
 const gravarAgora=()=>{if(!pendente.current)return;try{gravado.current=salvarRascunho(guardaDoAparelho(),gravado.current,liveDraftSave.current,ciRef.current);pendente.current=false;setSaveState('Salvo agora')}catch(e){setSaveState('Salvamento não confirmado');setStatus('Falha ao salvar: '+String(e))}};
 const liveDraftSave=useRef(d);liveDraftSave.current=d;const gravarRef=useRef(gravarAgora);gravarRef.current=gravarAgora;
 useEffect(()=>{if(!ready)return;pendente.current=true;setSaveState('Salvando…');const t=setTimeout(()=>gravarRef.current(),500);return()=>clearTimeout(t)},[d,ci,ready]);
 useEffect(()=>{const sub=AppState.addEventListener('change',estado=>{if(estado!=='active')gravarRef.current()});return()=>{sub.remove();gravarRef.current()}},[]);
 const c=d.chapters[Math.min(ci,d.chapters.length-1)],p=c.paragraphs[Math.min(pi,c.paragraphs.length-1)];
 const liveDraft=useRef(d);liveDraft.current=d;
 const activeParagraph=useRef(p);activeParagraph.current=p;
 const [imageBusy,setImageBusy]=useState(false);
 const [linkDraft,setLinkDraft]=useState('');
 const [sel,setSel]=useState({start:0,end:0}),[exported,setExported]=useState<string|null>(null),[sharing,setSharing]=useState(false);
 // Estado só da apresentação (janelas e painéis que abrem e fecham).
 const [ajuda,setAjuda]=useState(false),[capaAberta,setCapaAberta]=useState(false),[linkAberto,setLinkAberto]=useState(false),[painel,setPainel]=useState<null|'margens'|'espacamento'>(null),[fonteAberta,setFonteAberta]=useState(false),[corAberta,setCorAberta]=useState(false),[resultado,setResultado]=useState(false);
 // Pedido digitado no Estúdio ("E-book: …"): retirado uma vez quando a tela abre (studioHandoff.entregarPedido).
 const [pedido,setPedido]=useState<string|null>(null);
 useEffect(()=>{const t=retirarPedido('ebook');if(t)setPedido(t)},[]);
 const [ditando,setDitando]=useState(false);const ditado=useRef<Ditado|null>(null);
 const [arrasto,setArrasto]=useState<{de:number;dy:number}|null>(null);const alturaLinha=useRef(60);
 useEffect(()=>{setSel({start:0,end:0})},[ci,pi]);
 useEffect(()=>{ditado.current?.parar();ditado.current=null;setDitando(false)},[ci,pi]);
 useEffect(()=>()=>{ditado.current?.parar()},[]);
 const temTrecho=sel.end>sel.start&&sel.end<=p.text.length;
 useEffect(()=>{setLinkDraft(p.link??'')},[ci,pi,p.link]);
 function change(next:Draft){try{validateBook(next);history.current=[...history.current.slice(-49),d];future.current=[];setD(next);setPreview(null)}catch(e){setStatus(String(e))}}
 function patch(value:Partial<Draft>){change({...d,...value})}
 function editChapter(value:Partial<typeof c>){patch({chapters:d.chapters.map(x=>x===c?{...x,...value}:x)})}
 function editP(value:Partial<typeof p>){editChapter({paragraphs:c.paragraphs.map(x=>x===p?{...x,...value}:x)})}
 const editPRef=useRef(editP);editPRef.current=editP;
 function saveLink(){try{editP({link:normalizeBookLink(linkDraft)});setStatus('Link aplicado ao parágrafo.')}catch(e){setStatus(String(e))}}
 function removeLink(){editP({link:undefined});setLinkDraft('')}
 function style(value:Partial<Style>){const marcas=Object.fromEntries(Object.entries(value).filter(([k])=>['bold','italic','underline','strike','color'].includes(k))) as Partial<Marcas>;editP({style:{...p.style,...value},spans:Object.keys(marcas).length?semMarcaNosTrechos(p,marcas):p.spans})}
 // Com um trecho selecionado no texto, a marca vale só para ele; sem seleção, para o parágrafo inteiro.
 function marcar(key:'bold'|'italic'|'underline'|'strike'){if(!temTrecho){style({[key]:!p.style[key]});return}try{editP({spans:alternarNoTrecho(p,sel.start,sel.end,key)})}catch(e){setStatus(String(e))}}
 function colorir(color:string){if(!temTrecho){style({color});return}try{editP({spans:aplicarAoTrecho(p,sel.start,sel.end,{color})})}catch(e){setStatus(String(e))}}
 const marcado=(key:'bold'|'italic'|'underline'|'strike')=>temTrecho?trechoTem(p,sel.start,sel.end,key):p.style[key];
 async function sair(acao:AcaoArquivo,uri:string,nome:string){if(sharing)return;setSharing(true);try{setStatus(await executarAcao(acao,{uri,nome}))}catch(e){setStatus(String(e))}finally{setSharing(false)}}
 function select(i:number){setCi(i);setPi(0)}
 function undo(){const old=history.current.pop();if(old){future.current.push(d);setD(old);select(Math.min(ci,old.chapters.length-1));setPreview(null)}}
 function redo(){const next=future.current.pop();if(next){history.current.push(d);setD(next);select(Math.min(ci,next.chapters.length-1));setPreview(null)}}
 async function chooseCover(){try{const pick=await escolherImagem({type:['image/png','image/jpeg'],copyToCacheDirectory:true});if(pick.canceled)return;const asset=pick.assets[0];if(!asset.uri.startsWith('file:///'))throw Error('Selecione uma imagem local.');const src=new File(asset.uri);if(!src.exists||src.size>16*1024*1024)throw Error('Capa fora do limite.');const mime=coverMime(await src.bytes());const dest=new File(Paths.document,'ebook-cover-'+Crypto.randomUUID()+(mime==='image/png'?'.png':'.jpg'));await src.copy(dest);if(dest.size!==src.size)throw Error('Cópia incompleta.');patch({cover:{uri:dest.uri,mime,fit:'contain',showText:false}})}catch(e){setStatus(String(e))}}
 async function chooseInterior(){if(!ready||imageBusy)return;setImageBusy(true);try{const pick=await escolherImagem({type:['image/png','image/jpeg'],copyToCacheDirectory:true});if(pick.canceled)return;const src=new File(pick.assets[0].uri);if(!src.uri.startsWith('file:///')||!src.exists||src.size<12||src.size>16*1024*1024)throw Error('Selecione PNG ou JPEG local.');const original=await src.bytes(),mime=coverMime(original),sha256=await imageDigest(original),dest=new File(Paths.document,'ebook-image-'+Crypto.randomUUID()+(mime==='image/png'?'.png':'.jpg'));await src.copy(dest);const value={uri:dest.uri,mime,sha256,caption:'',widthPercent:100};await readBookImage(value,uri=>new File(uri).bytes(),imageDigest);if(liveDraft.current!==d)throw Error('O projeto mudou durante a seleção. Original copiado e preservado.');editP({image:value});setStatus('Imagem interna incorporada ao parágrafo.')}catch(e){setStatus(String(e))}finally{setImageBusy(false)}}
 async function useLatestNeuralImage() {
  if (!ready || imageBusy) return;
  setImageBusy(true);
  try {
   const directories = recentNeuralArchives(Paths.document.list().filter((entry):entry is Directory=>entry instanceof Directory));
   for (const dir of directories) {
    const files = dir.list().filter((entry):entry is File=>entry instanceof File);
    const photo = files.find(file=>/^image\.(png|jpg)$/.test(file.name));
    const depth = files.find(file=>file.name==='depth.json');
    if (!photo || !depth || photo.size < 12 || photo.size > 16 * 1024 * 1024 || depth.size < 1 || depth.size > 65536) continue;
    const image = await Promise.all([photo.bytes(), depth.bytes()])
      .then(([imageBytes, depthBytes]) => bookImageFromNeuralArchive(photo.uri, imageBytes, depthBytes, imageDigest))
      .catch(() => null);
    if (!image) continue;
    if (liveDraft.current!==d || activeParagraph.current!==p) throw Error('O parágrafo selecionado mudou. Toque novamente para inserir a imagem.');
    editP({image});
    setTab('Imagens');
    setStatus('Imagem neural arquivada inserida no parágrafo selecionado.');
    return;
   }
   setStatus('Nenhum resultado arquivado íntegro em PNG ou JPEG. Importe o par de imagem e profundidade em Ilustrar.');
  } catch (error) { setStatus(String(error)); }
  finally { setImageBusy(false); }
 }
 async function generate(exporting=false){Keyboard.dismiss();try{const bytes=await exportBook(d,async uri=>{const f=new File(uri);if(!f.exists||f.size>16*1024*1024)throw Error('Capa local indisponível.');return f.bytes()},imageDigest);const file=new File(Paths.document,(exporting?'ebook-':'ebook-preview-')+Crypto.randomUUID()+'.pdf');file.create();await file.write(bytes);if(file.size!==bytes.length)throw Error('PDF não confirmado.');setPreview(file.uri);setExported(exporting?file.uri:null);setResultado(true);setStatus((exporting?'PDF exportado: ':'Prévia local criada: ')+file.name)}catch(e){setStatus('Exportação recusada: '+String(e))}}
 function livroTodo(m:Parameters<typeof aplicarAoLivro>[1]){try{change(aplicarAoLivro(d,m));setStatus('Aplicado ao livro inteiro.')}catch(e){setStatus(String(e))}}
 function capitulo(r:{livro:Draft;indice:number}){change(renumerar(r.livro));select(r.indice)}
 // ---- capítulos: arrastar pela alça ----
 function soltar(de:number,dy:number){setArrasto(null);const para=destinoDoArrasto(de,dy,alturaLinha.current,d.chapters.length);if(para===de)return;try{capitulo(moverCapituloPara(d,de,para));setStatus('Capítulo movido para a posição '+(para+1)+'. Toque em Desfazer para voltar.')}catch(e){setStatus(String(e))}}
 function subirDescer(i:number,delta:-1|1){try{capitulo(moverCapituloPara(d,i,i+delta))}catch(e){setStatus(String(e))}}
 // ---- pedido do Estúdio ----
 function pedidoComoTitulo(){if(!pedido)return;patch({title:tituloDoPedido(pedido)});setPedido(null);setStatus('Pedido do Estúdio usado como título do livro.')}
 function pedidoNoTexto(){if(!pedido)return;if(!p.text.trim())editP({text:pedido,spans:undefined});else{editChapter({paragraphs:[...c.paragraphs,{...paragraph(),style:{...p.style},text:pedido}]});setPi(c.paragraphs.length)}setPedido(null);setStatus('Pedido do Estúdio inserido no texto do capítulo.')}
 // ---- ferramentas de escrita no aparelho (sem modelo de linguagem: nada é inventado) ----
 async function ditar(){if(ditado.current){ditado.current.parar();ditado.current=null;setDitando(false);return}const antes=p.text,spans=p.spans,st=p.style;setDitando(true);const dd=await comecarDitado(antes,t=>editPRef.current({text:t,spans:reposicionarTrechos(antes,t,spans,st)}),(msg,fim)=>{if(fim){ditado.current=null;setDitando(false)}if(msg)setStatus(msg)});if(dd)ditado.current=dd;else setDitando(false)}
 function revisar(todoCapitulo:boolean){const alvo=todoCapitulo?c.paragraphs:[p];let total=0;const itens=new Set<string>();const novos=c.paragraphs.map(x=>{if(!alvo.includes(x))return x;const r=revisarTexto(x.text);if(!r.mudancas)return x;total+=r.mudancas;r.itens.forEach(i=>itens.add(i.replace(/ \(\d+\)$/,'')));return {...x,text:r.texto,spans:reposicionarTrechos(x.text,r.texto,x.spans,x.style)}});if(!total){setStatus('Revisão: nada para corrigir.');return}editChapter({paragraphs:novos});setStatus('Revisão: '+total+' correções ('+[...itens].join(', ')+'). Toque em Desfazer para voltar.')}
 function dividir(){const partes=dividirEmParagrafos(p);if(partes.length<2){setStatus('Não há linhas em branco ou quebras de linha para dividir este parágrafo.');return}editChapter({paragraphs:c.paragraphs.flatMap(x=>x===p?partes:[x])});setStatus('Parágrafo dividido em '+partes.length+'.'+(p.spans?.length?' A formatação de trechos deste parágrafo foi retirada.':''))}
 const primeiroTexto=c.paragraphs.find(x=>x.text.trim())?.text??'';const nomeSugerido=sugerirNomeDoCapitulo(primeiroTexto);
 const titulosSugeridos=sugerirTitulosDoLivro(d),sumario=sumarioDoLivro(d),pedidoImagem=pedidoDeImagemDoCapitulo(d,Math.min(ci,d.chapters.length-1));
 const nums=contagem(d,Math.min(ci,d.chapters.length-1)),repetidas=maisRepetidas(c.paragraphs.map(x=>x.text).join('\n'));

 // ---------------- medidas: a arte aprovada tem 941 de largura; tudo cresce junto em tablet e monitor ----------------
 const {width:w,height:h}=useWindowDimensions();const ins=useSafeAreaInsets();
 const deitada=w>h*1.05;const largura=w-ins.left-ins.right;
 // Telas deitadas e largas (tablet deitado, computador, TV) usam uma tela-base mais larga (1500): as colunas se abrem em vez de só aumentar.
 const base=deitada&&largura>=1000?1500:941;
 const u=deitada?Math.min(largura/base,1.5):Math.min(largura/941,1.7);
 const col=base*u,colEsq=col*(base>941?.3:.375),dd=(n:number)=>n*u,fs=(n:number,min=14)=>Math.max(n*u,min);
 const abasEmGrade=col<900,empilhar=col<340,rodapeEmDuasLinhas=col<620;
 const toque=Math.max(dd(64),36);
 // Nome da aba sempre inteiro ("Configurações" tem 13 letras): a letra acompanha a largura de cada aba, sem ficar pequena.
 const fsAba=Math.max(Math.min(fs(25),(col-dd(60))/(abasEmGrade?3:6)/8.2),14);
 const livroLado=base>941?dd(250):dd(370);// área mínima de toque

 // ---------------- peças visuais ----------------
 const button=(label:string,fn:()=>void,off=false,cheio=false,testID?:string)=><Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={fn} disabled={off} style={({pressed})=>[s.pilula,{paddingHorizontal:Math.max(dd(26),12),minHeight:Math.max(dd(70),38),borderRadius:dd(40),maxWidth:'100%'},cheio&&{backgroundColor:teal,borderColor:teal},off&&{opacity:.4},pressed&&{opacity:.7}]}><Text style={{color:cheio?'#fff':ink,fontSize:fs(26),fontWeight:'700',textAlign:'center',flexShrink:1}}>{label}</Text></Pressable>;
 const field=(name:string,v:string,fn:(x:string)=>void,multi=false)=><><Text style={[s.rotulo,{fontSize:fs(24)}]}>{name}</Text><TextInput accessibilityLabel={name} testID={'campo-'+name} value={v} onChangeText={fn} multiline={multi} style={[s.input,{fontSize:fs(28,16),borderRadius:dd(22),padding:Math.max(dd(16),8)},multi&&{minHeight:110,textAlignVertical:'top'}]}/></>;
 const numeric=(name:string,v:number,min:number,max:number,step:number,fn:(x:number)=>void)=><View style={[s.linha,{gap:dd(12)}]}><Text style={{color:ink,fontSize:fs(26),flexShrink:1}}>{name}: {Math.round(v*100)/100}</Text>{button('−',()=>fn(Math.max(min,Math.round((v-step)*100)/100)),v<=min)}{button('+',()=>fn(Math.min(max,Math.round((v+step)*100)/100)),v>=max)}</View>;
 const Titulo=({src,texto,extra}:{src:ImageSourcePropType;texto:string;extra?:string})=><View style={[s.linha,{flexWrap:'nowrap',gap:dd(14),marginBottom:dd(12)}]}><Icone src={src} t={Math.max(dd(46),22)}/><Text style={{flexShrink:1,fontSize:fs(34,17),fontWeight:'800',color:ink}}>{texto}{extra?<Text style={{fontWeight:'500',color:cinza}}>{extra}</Text>:null}</Text></View>;
 const previa=()=><View style={{backgroundColor:'#fff',borderRadius:dd(24),borderWidth:1,borderColor:linha,paddingVertical:dd(18),paddingHorizontal:Math.max(dd(d.margin*.9),10)}}><Text style={{color:corDoTitulo(d),fontFamily:familia(letraDoTitulo(d)),fontWeight:'bold',fontSize:23}}>{c.title}</Text><Text style={{paddingTop:12,color:p.style.color,fontFamily:familia(p.style.font),fontSize:Math.max(MIN_LETRA,p.style.size),fontWeight:p.style.bold?'bold':'normal',fontStyle:p.style.italic?'italic':'normal',textDecorationLine:p.style.underline&&p.style.strike?'underline line-through':p.style.underline?'underline':p.style.strike?'line-through':'none',textAlign:p.style.align,lineHeight:Math.max(MIN_LETRA,p.style.size)*d.line,marginBottom:d.gap}}>{pedacos(p).map(x=><Text key={x.inicio} style={{color:x.estilo.color,fontWeight:x.estilo.bold?'bold':'normal',fontStyle:x.estilo.italic?'italic':'normal',textDecorationLine:x.estilo.underline&&x.estilo.strike?'underline line-through':x.estilo.underline?'underline':x.estilo.strike?'line-through':'none'}}>{x.texto}</Text>)}</Text></View>;
 const deco=(st:{underline:boolean;strike:boolean})=>st.underline&&st.strike?'underline line-through':st.underline?'underline':st.strike?'line-through':'none';
 const prefixo=(i:number,l:Style['list'])=>l==='bullet'?'• ':l==='number'?(i+1)+'. ':'';

 // ---------------- topo, cabeçalho e abas ----------------
 const Redondo=({src,rot,fn}:{src:ImageSourcePropType;rot:string;fn:()=>void})=><Pressable accessibilityRole="button" accessibilityLabel={rot} onPress={fn} style={[s.vidro,{width:Math.max(dd(86),44),height:Math.max(dd(86),44),borderRadius:dd(48),alignItems:'center',justifyContent:'center'}]}><Icone src={src} t={Math.max(dd(46),24)}/></Pressable>;
 const Topo=<View style={[s.linha,{justifyContent:'space-between',paddingHorizontal:dd(36),paddingTop:dd(14),flexWrap:'nowrap'}]}><Redondo src={E.voltar} rot="Voltar" fn={onBack}/><Image source={E.logo} accessibilityLabel="PDF Animado" resizeMode="contain" style={{width:dd(440),height:dd(116),flexShrink:1}}/><Redondo src={E.ajuda} rot="Ajuda" fn={()=>setAjuda(true)}/></View>;
 const Cabecalho=<View style={[s.linha,{flexWrap:'nowrap',paddingHorizontal:dd(20),marginTop:-dd(10)}]}><Image source={E.livro} resizeMode="contain" accessibilityIgnoresInvertColors style={{width:livroLado,height:livroLado*.97}}/>
  <View style={{flex:1,paddingLeft:dd(10)}}><Text accessibilityRole="header" accessibilityLabel="Criar meu e-book" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{fontSize:Math.max(Math.min(dd(66),(col-livroLado-dd(60))/8.4),20),fontWeight:'900',color:ink,letterSpacing:-dd(1.5)}}>Criar meu e‑book</Text><Text style={{fontSize:fs(30),color:'#1d3445',lineHeight:fs(30)*1.28,marginTop:dd(8)}}>Escreva, edite, ilustre, organize os capítulos e publique seu e-book completo.</Text></View></View>;
 const Abas=<View style={[s.vidro,{marginHorizontal:dd(20),marginTop:dd(8),borderRadius:dd(52),padding:dd(10),flexDirection:'row',flexWrap:abasEmGrade?'wrap':'nowrap'}]}>{ebookTabs.map(name=>{const ativo=tab===name,ic=ICONE_ABA[name];return <Pressable key={name} accessibilityRole="tab" accessibilityLabel={name} accessibilityState={{selected:ativo}} onPress={()=>setTab(name)} style={[{width:abasEmGrade?'33.33%':undefined,flex:abasEmGrade?undefined:1,alignItems:'center',justifyContent:'center',paddingVertical:dd(14),borderRadius:dd(44)},ativo&&{backgroundColor:teal,shadowColor:'#00c2c8',shadowOpacity:.45,shadowRadius:10,elevation:4}]}>
  <Icone src={ic.src} t={Math.max(dd(54),24)} cor={ativo?'#ffffff':ic.cor?undefined:ink}/><Text numberOfLines={1} style={{fontSize:fsAba,color:ativo?'#fff':ink,fontWeight:ativo?'800':'500',marginTop:dd(6)}}>{name}</Text></Pressable>})}</View>;

 // ---------------- coluna esquerda: capa e capítulos ----------------
 const capaLarg=empilhar?col*.6:colEsq*.8;
 const Capa=<CaixaVidro u={u}><Titulo src={E.livroCapa} texto="Capa"/>
  <View style={{alignSelf:'center',width:capaLarg,aspectRatio:420/747,borderRadius:dd(14),overflow:'visible'}}>
   {d.cover?<Image source={{uri:d.cover.uri}} resizeMode={d.cover.fit} accessibilityLabel="Imagem da capa" style={{width:'100%',height:'100%',borderRadius:dd(14),backgroundColor:'#0c1c2b'}}/>
    :<View accessible accessibilityLabel={'Capa sem imagem: '+(d.title||'sem título')} style={{flex:1,borderRadius:dd(14),backgroundColor:'#0d2233',padding:dd(14),justifyContent:'space-between',borderLeftWidth:dd(10),borderLeftColor:'#081520'}}><Text style={{color:'#f1c75b',fontSize:fs(30),fontWeight:'900',textAlign:'center'}}>{d.title.trim()||'Título do livro'}</Text>{!!d.subtitle.trim()&&<Text style={{color:'#d8e6ee',fontSize:fs(22),textAlign:'center'}}>{d.subtitle}</Text>}<Text style={{color:'#ffffff',fontSize:fs(20),fontWeight:'700',textAlign:'center',letterSpacing:1}}>{(d.author.trim()||'Autor').toUpperCase()}</Text></View>}
   {d.cover?.showText&&<View pointerEvents="none" style={{position:'absolute',left:0,right:0,top:'31%',paddingVertical:dd(10),backgroundColor:'rgba(255,255,255,0.88)'}}><Text style={{textAlign:'center',fontWeight:'900',color:corDoTitulo(d),fontSize:fs(26)}}>{d.title}</Text></View>}
   <Pressable accessibilityRole="button" accessibilityLabel="Editar capa" onPress={()=>setCapaAberta(true)} style={{position:'absolute',right:-dd(18),bottom:-dd(14)}}><Image source={E.lapis} style={{width:Math.max(dd(72),40),height:Math.max(dd(72),40)}}/></Pressable></View>
  <View style={{marginTop:dd(26),gap:dd(6)}}>{field('Título do livro',d.title,v=>patch({title:v}))}</View></CaixaVidro>;
 const alvo=arrasto?destinoDoArrasto(arrasto.de,arrasto.dy,alturaLinha.current,d.chapters.length):-1;
 const Capitulos=<CaixaVidro u={u}><Titulo src={E.livroCapitulos} texto="Capítulos" extra={' ('+d.chapters.length+')'}/>
  <View style={{gap:dd(10)}}>{d.chapters.map((v,i)=>{const ativo=i===ci,arrastando=arrasto?.de===i,pr=temPrefixo(v.title),{rotulo,nome}=partesDoTitulo(v.title,i);
   return <View key={i} onLayout={i===0?e=>{alturaLinha.current=e.nativeEvent.layout.height+dd(10)}:undefined} style={[{zIndex:arrastando?10:0,elevation:arrastando?8:0},arrastando&&{transform:[{translateY:arrasto!.dy}]}]}>
    <Pressable accessibilityRole="button" accessibilityLabel={(ativo?'✓ ':'')+v.title} accessibilityState={{selected:ativo}} onPress={()=>select(i)} style={[s.linha,{flexWrap:'nowrap',borderRadius:dd(26),paddingVertical:dd(12),paddingRight:dd(14),borderWidth:1.5,borderColor:'rgba(255,255,255,0.9)',backgroundColor:'rgba(255,255,255,0.55)'},ativo&&{backgroundColor:teal,borderColor:'#7fe6ea'},alvo===i&&!arrastando&&{borderColor:teal,borderStyle:'dashed'},arrastando&&{opacity:.92,shadowColor:'#0b2233',shadowOpacity:.25,shadowRadius:12}]}>
     <Alca rotulo={'Arrastar para reordenar '+v.title} cor={ativo?'#e8ffff':teal} tamanho={Math.max(dd(54),26)} onInicio={()=>setArrasto({de:i,dy:0})} onMover={dy=>setArrasto({de:i,dy})} onSoltar={dy=>soltar(i,dy)} onCancelar={()=>setArrasto(null)} onSubir={()=>subirDescer(i,-1)} onDescer={()=>subirDescer(i,1)}/>
     <View style={{flex:1,marginLeft:dd(6)}}><Text numberOfLines={1} style={{fontSize:fs(25),fontWeight:'800',color:ativo?'#fff':ink}}>{pr?rotulo:nome}</Text>{(pr?nome:'')!==''&&<Text numberOfLines={2} style={{fontSize:fs(23),color:ativo?'#eafcfc':'#1d3445'}}>{nome}</Text>}</View>
     <Text style={{fontSize:fs(40),color:ativo?'#fff':ink,marginLeft:dd(6)}}>›</Text></Pressable></View>})}</View>
  <Pressable accessibilityRole="button" accessibilityLabel="Adicionar capítulo" onPress={()=>{try{capitulo(adicionarCapitulo(d))}catch(e){setStatus(String(e))}}} style={({pressed})=>[s.linha,{flexWrap:'nowrap',paddingHorizontal:dd(16),justifyContent:'center',marginTop:dd(26),minHeight:Math.max(dd(84),44),borderRadius:dd(46),borderWidth:2,borderColor:'#5fd2d6',backgroundColor:'rgba(255,255,255,0.7)',gap:dd(10)},pressed&&{opacity:.7}]}><Text style={{fontSize:fs(42,22),color:tealEscuro,fontWeight:'600'}}>+</Text><Text style={{flexShrink:1,textAlign:'center',fontSize:fs(29,14),color:tealEscuro,fontWeight:'800'}}>Adicionar capítulo</Text></Pressable>
  <View style={[s.linha,{gap:dd(10),marginTop:dd(14),justifyContent:'center'}]}>{button('Subir',()=>{try{capitulo(moverCapitulo(d,ci,-1))}catch(e){setStatus(String(e))}},ci===0)}{button('Descer',()=>{try{capitulo(moverCapitulo(d,ci,1))}catch(e){setStatus(String(e))}},ci>=d.chapters.length-1)}{button('Remover capítulo',()=>{try{capitulo(removerCapitulo(d,ci));setStatus('Capítulo removido. Toque em Desfazer para trazer de volta.')}catch(e){setStatus(String(e))}},d.chapters.length<=1)}</View></CaixaVidro>;

 // ---------------- coluna direita ----------------
 const BotaoBarra=({rot,ativo,fn,children}:{rot:string;ativo?:boolean;fn:()=>void;children:React.ReactNode})=><Pressable accessibilityRole="button" accessibilityLabel={rot} accessibilityState={{selected:!!ativo}} onPress={fn} style={({pressed})=>[{flex:1,minWidth:Math.max(dd(48),26),minHeight:toque,alignItems:'center',justifyContent:'center',borderRadius:dd(18)},ativo&&{backgroundColor:'rgba(15,158,166,0.16)'},pressed&&{backgroundColor:'rgba(15,158,166,0.28)'}]}>{children}</Pressable>;
 const Separador=()=><View style={{width:1,height:dd(40),backgroundColor:linha}}/>;
 const NavCapitulo=<View style={[s.vidro,s.linha,{flexWrap:'nowrap',borderRadius:dd(44),paddingHorizontal:dd(8),paddingVertical:dd(4)}]}>
  <Pressable accessibilityRole="button" accessibilityLabel="Capítulo anterior" disabled={ci===0} onPress={()=>select(chapterNeighbor(d.chapters.length,ci,-1))} style={[s.redondoPequeno,{width:toque,height:toque,borderRadius:toque/2},ci===0&&{opacity:.35}]}><Text style={{fontSize:fs(40,22),color:ink}}>‹</Text></Pressable>
  <Text numberOfLines={2} style={{flex:1,textAlign:'center',fontSize:fs(27,15),fontWeight:'700',color:ink}}>{tituloCompleto(c.title,ci)}</Text>
  <Pressable accessibilityRole="button" accessibilityLabel="Próximo capítulo" disabled={ci>=d.chapters.length-1} onPress={()=>select(chapterNeighbor(d.chapters.length,ci,1))} style={[s.redondoPequeno,{width:toque,height:toque,borderRadius:toque/2},ci>=d.chapters.length-1&&{opacity:.35}]}><Text style={{fontSize:fs(40,22),color:ink}}>›</Text></Pressable></View>;
 const ti=Math.max(dd(40),20);
 const Ferramentas=<><View style={[s.vidro,s.linha,{flexWrap:'nowrap',borderRadius:dd(36),paddingHorizontal:dd(8),marginTop:dd(16)}]}>
  <BotaoBarra rot="Negrito" ativo={marcado('bold')} fn={()=>marcar('bold')}><Text style={{fontSize:fs(36,18),fontWeight:'900',color:'#111'}}>B</Text></BotaoBarra>
  <BotaoBarra rot="Itálico" ativo={marcado('italic')} fn={()=>marcar('italic')}><Text style={{fontSize:fs(36,18),fontStyle:'italic',fontFamily:familia('Serif'),color:'#111'}}>I</Text></BotaoBarra>
  <BotaoBarra rot="Sublinhado" ativo={marcado('underline')} fn={()=>marcar('underline')}><Text style={{fontSize:fs(34,18),textDecorationLine:'underline',color:'#111'}}>U</Text></BotaoBarra>
  <BotaoBarra rot="Tachado" ativo={marcado('strike')} fn={()=>marcar('strike')}><Text style={{fontSize:fs(34,18),textDecorationLine:'line-through',color:'#111'}}>S</Text></BotaoBarra><Separador/>
  <BotaoBarra rot="Alinhar à esquerda" ativo={p.style.align==='left'} fn={()=>style({align:'left'})}><Icone src={E.alinharEsq} t={ti}/></BotaoBarra>
  <BotaoBarra rot="Justificar" ativo={p.style.align==='justify'} fn={()=>style({align:'justify'})}><Icone src={E.alinharJust} t={ti}/></BotaoBarra>
  <BotaoBarra rot={'Lista: '+(p.style.list==='bullet'?'marcadores':p.style.list==='number'?'numerada':'sem lista')} ativo={p.style.list!=='none'} fn={()=>style({list:proximaLista(p.style.list)})}><Icone src={E.lista} t={ti}/></BotaoBarra><Separador/>
  <BotaoBarra rot="Link do parágrafo" ativo={linkAberto||!!p.link} fn={()=>setLinkAberto(!linkAberto)}><Icone src={E.link} t={ti}/></BotaoBarra></View>
  {linkAberto&&<View style={{gap:dd(8),marginTop:dd(10)}}><Text style={[s.rotulo,{fontSize:fs(24)}]}>Link do parágrafo (opcional)</Text><TextInput accessibilityLabel="Endereço do link do parágrafo" value={linkDraft} onChangeText={setLinkDraft} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://exemplo.com" placeholderTextColor="#8a98a3" style={[s.input,{fontSize:fs(26,15),borderRadius:dd(22),padding:Math.max(dd(14),8)}]}/><View style={[s.linha,{gap:dd(10)}]}>{button('Aplicar link ao parágrafo',saveLink,!linkDraft.trim(),true)}{button('Remover link',removeLink,p.link===undefined)}</View>{p.link&&<Text style={{fontSize:fs(22),color:cinza}}>Link aplicado: {p.link}</Text>}</View>}</>;
 const Documento=<View style={[s.vidro,{backgroundColor:'#ffffff',borderRadius:dd(34),padding:dd(30),marginTop:dd(16)}]}>
  {temPrefixo(c.title)&&<Text style={{fontSize:fs(40,19),fontWeight:'800',color:teal}}>{partesDoTitulo(c.title,ci).rotulo}</Text>}
  <TextInput accessibilityLabel="Nome do capítulo" testID="campo-Nome do capítulo" value={temPrefixo(c.title)?nomeEmEdicao(c.title):c.title} placeholder="Nome do capítulo" placeholderTextColor="#9aa8b2" onChangeText={v=>{try{change(renomearCapitulo(d,ci,tituloComNome(c.title,ci,v)))}catch(e){setStatus(String(e))}}} multiline style={{fontSize:fs(40,19),fontWeight:'800',color:ink,padding:0,fontFamily:familia(letraDoTitulo(d))}}/>
  <View style={{width:dd(100),height:Math.max(dd(5),2),backgroundColor:teal,borderRadius:3,marginTop:dd(12),marginBottom:dd(18)}}/>
  {c.paragraphs.map((x,i)=>{const st=x.style,tam=Math.max(MIN_LETRA,st.size),base={fontFamily:familia(st.font),fontSize:tam,lineHeight:tam*d.line,color:st.color,textAlign:st.align,fontWeight:st.bold?'bold' as const:'normal' as const,fontStyle:st.italic?'italic' as const:'normal' as const,textDecorationLine:deco(st) as 'none'};
   const img=x.image&&<Image source={{uri:x.image.uri}} resizeMode="contain" accessibilityLabel={'Imagem do parágrafo '+(i+1)} style={{width:x.image.widthPercent+'%' as `${number}%`,height:dd(260),alignSelf:'center',marginTop:6}}/>;
   if(x===p)return <View key={i} style={{marginBottom:d.gap}}><View style={{flexDirection:'row'}}>{st.list!=='none'&&<Text style={base}>{prefixo(i,st.list)}</Text>}<TextInput accessibilityLabel="Texto" testID="campo-texto-paragrafo" value={x.text} placeholder="Escreva aqui…" placeholderTextColor="#9aa8b2" onChangeText={v=>editP({text:v,spans:reposicionarTrechos(p.text,v,p.spans,p.style)})} onSelectionChange={e=>setSel(e.nativeEvent.selection)} multiline scrollEnabled={false} style={[base,{flex:1,padding:0,minHeight:tam*d.line*3,textAlignVertical:'top',backgroundColor:'rgba(15,158,166,0.05)',borderRadius:6}]}/></View>{img}</View>;
   return <Pressable key={i} accessibilityRole="button" accessibilityLabel={'Parágrafo '+(i+1)+': '+x.text.slice(0,60)} onPress={()=>setPi(i)} style={{marginBottom:d.gap}}><Text style={base}>{prefixo(i,st.list)}{x.text?pedacos(x).map(t=><Text key={t.inicio} style={{color:t.estilo.color,fontWeight:t.estilo.bold?'bold':'normal',fontStyle:t.estilo.italic?'italic':'normal',textDecorationLine:deco(t.estilo) as 'none'}}>{t.texto}</Text>):<Text style={{color:'#9aa8b2'}}>Parágrafo vazio</Text>}</Text>{img}</Pressable>})}
  <Text style={{fontSize:fs(21),color:cinza,marginTop:dd(4)}}>{temTrecho?'Trecho selecionado: '+(sel.end-sel.start)+' letras. Negrito, itálico, sublinhado, tachado e cor valem só para ele.':'Selecione um trecho do texto para formatar só ele.'}</Text>
  {temTrecho&&(p.spans?.length??0)>0&&<View style={{marginTop:dd(8)}}>{button('Limpar formatação do trecho',()=>{try{editP({spans:limparTrecho(p,sel.start,sel.end)})}catch(e){setStatus(String(e))}})}</View>}
  <View style={[s.linha,{gap:dd(10),marginTop:dd(14)}]}>{button('Adicionar parágrafo',()=>{editChapter({paragraphs:[...c.paragraphs,{...paragraph(),style:{...p.style}}]});setPi(c.paragraphs.length)})}{button('Remover parágrafo',()=>{editChapter({paragraphs:c.paragraphs.filter(x=>x!==p)});setPi(0)},c.paragraphs.length<=1)}{button('Desfazer',undo,!history.current.length)}{button('Refazer',redo,!future.current.length)}</View></View>;
 const IconeQuadrado=({rot,ativo,fn,src,larg}:{rot:string;ativo?:boolean;fn:()=>void;src:ImageSourcePropType;larg?:number})=><Pressable accessibilityRole="button" accessibilityLabel={rot} accessibilityState={{selected:!!ativo}} onPress={fn} style={({pressed})=>[s.pilula,{width:larg??toque,height:toque,borderRadius:dd(20),alignItems:'center',justifyContent:'center',paddingHorizontal:0},ativo&&{backgroundColor:teal,borderColor:'#7fe6ea'},pressed&&{opacity:.7}]}><Icone src={src} t={Math.max(dd(44),22)} cor={ativo?'#ffffff':ink}/></Pressable>;
 const PainelTipografia=<CaixaVidro u={u} estilo={{marginTop:dd(16)}}>
  <View style={[s.linha,{gap:dd(10),marginBottom:dd(12)}]}><Icone src={E.aa} t={Math.max(dd(46),22)}/><Text style={{fontSize:fs(30,16),fontWeight:'800',color:ink}}>Tipografia</Text></View>
  <View style={[s.linha,{gap:dd(12)}]}>
   <Pressable accessibilityRole="button" accessibilityLabel={'Letra: '+nomeDaLetra[p.style.font]} onPress={()=>setFonteAberta(!fonteAberta)} style={[s.pilula,s.linha,{flexGrow:1,minWidth:dd(170),minHeight:toque,borderRadius:dd(24),justifyContent:'space-between',flexWrap:'nowrap'}]}><Text numberOfLines={1} style={{fontSize:fs(26,15),color:ink,fontFamily:familia(p.style.font),flexShrink:1}}>{nomeDaLetra[p.style.font]}</Text><Text style={{fontSize:fs(26,15),color:ink}}>⌄</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="Diminuir letra" disabled={p.style.size<=MIN_LETRA} onPress={()=>style({size:Math.max(MIN_LETRA,p.style.size-1)})} style={[s.pilula,{width:toque*1.05,height:toque,borderRadius:toque/2,alignItems:'center',justifyContent:'center',paddingHorizontal:0},p.style.size<=MIN_LETRA&&{opacity:.4}]}><Text style={{fontSize:fs(26,15),color:ink}}>A−</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="Aumentar letra" disabled={p.style.size>=48} onPress={()=>style({size:Math.min(48,Math.max(MIN_LETRA,p.style.size)+1)})} style={[s.pilula,{width:toque*1.05,height:toque,borderRadius:toque/2,alignItems:'center',justifyContent:'center',paddingHorizontal:0},p.style.size>=48&&{opacity:.4}]}><Text style={{fontSize:fs(28,16),color:ink}}>A⁺</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="Cor da letra" accessibilityState={{expanded:corAberta}} onPress={()=>setCorAberta(!corAberta)} style={{width:toque*1.05,height:toque,borderRadius:dd(22),alignItems:'center',justifyContent:'center',backgroundColor:tealEscuro}}><Text style={{fontSize:fs(32,17),color:'#fff'}}>A</Text><View style={{position:'absolute',bottom:dd(8),width:dd(36),height:Math.max(dd(5),3),backgroundColor:p.style.color,borderRadius:2}}/></Pressable></View>
  {fonteAberta&&<View style={{gap:dd(8),marginTop:dd(10)}}>{(['Serif','Sans','Mono'] as const).map(x=><Pressable key={x} accessibilityRole="button" accessibilityLabel={nomeDaLetra[x]+(p.style.font===x?' ✓':'')} onPress={()=>{style({font:x});setFonteAberta(false)}} style={[s.pilula,{minHeight:toque,justifyContent:'center',borderRadius:dd(20)},p.style.font===x&&{borderColor:teal,borderWidth:2}]}><Text style={{fontSize:fs(26,15),color:ink,fontFamily:familia(x)}}>{nomeDaLetra[x]}{p.style.font===x?'  ✓':''}</Text></Pressable>)}</View>}
  {corAberta&&<View style={[s.linha,{gap:dd(12),marginTop:dd(12)}]}>{['#222222','#000000','#000080','#0F766E','#7a1e1e','#B91C1C'].map(x=><Pressable key={x} accessibilityRole="button" accessibilityLabel={'Cor '+x} onPress={()=>colorir(x)} style={{backgroundColor:x,width:toque*.8,height:toque*.8,borderRadius:toque*.4,borderWidth:p.style.color===x?3:1,borderColor:p.style.color===x?'#7fe6ea':'#fff'}}/>)}</View>}
  <View style={{height:1,backgroundColor:linha,marginVertical:dd(16)}}/>
  <View style={[s.linha,{gap:dd(18),alignItems:'flex-start'}]}>
   <View style={{gap:dd(8)}}><Text style={[s.rotulo,{fontSize:fs(25)}]}>Layout</Text><View style={[s.linha,{gap:dd(8),flexWrap:'nowrap'}]}>{LAYOUTS.map(x=><IconeQuadrado key={x.id} rot={'Layout: '+x.nome} ativo={layoutDaPagina(d)===x.id} fn={()=>{patch({pageLayout:x.id});setStatus('Layout de página: '+x.nome+'.')}} src={x.src}/>)}</View></View>
   <View style={{gap:dd(8)}}><Text style={[s.rotulo,{fontSize:fs(25)}]}>Margens</Text><IconeQuadrado rot="Margens" ativo={painel==='margens'} fn={()=>setPainel(painel==='margens'?null:'margens')} src={E.margens} larg={toque*1.3}/></View>
   <View style={{gap:dd(8)}}><Text style={[s.rotulo,{fontSize:fs(25)}]}>Espaçamento</Text><IconeQuadrado rot="Espaçamento" ativo={painel==='espacamento'} fn={()=>setPainel(painel==='espacamento'?null:'espacamento')} src={E.espacamento} larg={toque*1.7}/></View></View>
  {painel==='margens'&&<View style={{marginTop:dd(14)}}>{numeric('Margens (iguais dos dois lados, pt)',d.margin,24,96,4,v=>patch({margin:v}))}</View>}
  {painel==='espacamento'&&<View style={{marginTop:dd(14),gap:dd(10)}}>{numeric('Espaço entre linhas',d.line,1,2,.05,v=>patch({line:v}))}{numeric('Espaço entre parágrafos (pt)',d.gap,0,40,2,v=>patch({gap:v}))}</View>}</CaixaVidro>;
 const AbaIA=<>
  <CaixaFerramenta u={u} titulo="O que a IA faz aqui (sem internet)" texto="Sugere título do livro e nome do capítulo a partir do que você escreveu, monta o sumário, revisa espaços e pontuação, divide em parágrafos, conta palavras, dita por voz e manda o capítulo para o Ilustrar desenhar a imagem no próprio aparelho. Não escreve texto sozinho: nada é inventado."/>
  <CaixaFerramenta u={u} titulo="Título do livro" texto={titulosSugeridos.length?'Sugestões tiradas do seu texto. Toque para usar.':'Escreva um pouco nos capítulos para receber sugestões.'}><View style={[s.linha,{gap:dd(10)}]}>{titulosSugeridos.map((t,i)=><Pressable key={t} testID={'ebook-ia-titulo-'+i} accessibilityRole="button" accessibilityLabel={'Usar o título '+t} disabled={!ready} onPress={()=>{patch({title:t});setStatus('Título do livro: '+t+'.')}} style={[s.pilula,{minHeight:toque,justifyContent:'center',paddingHorizontal:dd(18),borderRadius:dd(22)},!ready&&{opacity:.4}]}><Text style={{fontSize:fs(25,15),color:ink}}>“{t}”</Text></Pressable>)}</View></CaixaFerramenta>
  <CaixaFerramenta u={u} titulo="Sumário" texto={sumario}/>
  {onIlustrar&&<CaixaFerramenta u={u} titulo="Imagem deste capítulo" texto="Abre o Ilustrar com o nome e o começo deste capítulo já escritos. Depois de gerar, volte aqui e use “Inserir último resultado neural”.">{button('Ilustrar este capítulo',()=>{if(pedidoImagem)onIlustrar(pedidoImagem)},!ready||!pedidoImagem,true,'ebook-ia-ilustrar')}</CaixaFerramenta>}
  <CaixaFerramenta u={u} titulo="Ditar no parágrafo" texto="Fale e o texto entra no parágrafo selecionado.">{button(ditando?'Parar ditado':'Ditar por voz',()=>void ditar(),!ready,true)}</CaixaFerramenta>
  <CaixaFerramenta u={u} titulo="Revisar o texto" texto="Corrige espaços repetidos, espaço antes da pontuação, falta de espaço depois dela, letra maiúscula no começo da frase e palavra repetida em seguida.">
   <View style={[s.linha,{gap:dd(10)}]}>{button('Revisar este parágrafo',()=>revisar(false),!ready)}{button('Revisar o capítulo',()=>revisar(true),!ready)}</View></CaixaFerramenta>
  <CaixaFerramenta u={u} titulo="Organizar">
   <View style={[s.linha,{gap:dd(10)}]}>{button('Dividir em parágrafos',dividir,!ready)}{nomeSugerido&&button('Usar “'+nomeSugerido+'” como nome do capítulo',()=>{try{change(renomearCapitulo(d,ci,tituloComNome(c.title,ci,nomeSugerido)))}catch(e){setStatus(String(e))}},!ready)}</View></CaixaFerramenta>
  <CaixaFerramenta u={u} titulo="Contagem" texto={'Este capítulo: '+nums.palavrasCapitulo+' palavras (cerca de '+nums.minutosCapitulo+' min de leitura).\nLivro inteiro: '+nums.palavrasLivro+' palavras (cerca de '+nums.minutosLivro+' min).'+(repetidas.length?'\nMais repetidas no capítulo: '+repetidas.map(r=>r.palavra+' ('+r.vezes+')').join(', ')+'.':'')}/>
  <CaixaFerramenta u={u} titulo="Resultados de Ilustrar neste aparelho">{button(p.image?'Trocar pelo último resultado neural':'Inserir último resultado neural',()=>void useLatestNeuralImage(),!ready||imageBusy)}</CaixaFerramenta></>;
 const AbaImagens=<CaixaFerramenta u={u} titulo="Imagem do parágrafo"><View style={[s.linha,{gap:dd(8)}]}>{c.paragraphs.map((_,i)=><React.Fragment key={i}>{button('Parágrafo '+(i+1)+(i===pi?' ✓':''),()=>setPi(i))}</React.Fragment>)}</View>{button(p.image?'Trocar imagem':'Adicionar imagem local',()=>void chooseInterior(),!ready||imageBusy,true)}{p.image&&<><Image source={{uri:p.image.uri}} resizeMode="contain" style={{width:p.image.widthPercent+'%' as `${number}%`,height:160,alignSelf:'center'}}/>{field('Legenda',p.image.caption,caption=>editP({image:{...p.image!,caption}}))}{numeric('Largura (%)',p.image.widthPercent,25,100,5,widthPercent=>editP({image:{...p.image!,widthPercent}}))}{button('Remover imagem do parágrafo',()=>editP({image:undefined}),imageBusy)}<View style={[s.linha,{gap:dd(8)}]}>{acoesPara(p.image.uri).map(a=><React.Fragment key={a}>{button(rotuloDaAcao[a],()=>void sair(a,p.image!.uri,(d.title.trim()||'Imagem do e-book')+' - imagem'+(p.image!.mime==='image/png'?'.png':'.jpg')),sharing)}</React.Fragment>)}</View></>}</CaixaFerramenta>;
 const AbaConfig=<CaixaFerramenta u={u} titulo="Configurações do livro"><View style={{gap:dd(8)}}>{field('Título',d.title,v=>patch({title:v}))}{field('Autor',d.author,v=>patch({author:v}))}{field('Subtítulo da capa',d.subtitle,v=>patch({subtitle:v}))}{field('Contracapa',d.back,v=>patch({back:v}),true)}</View><View style={[s.linha,{gap:dd(10)}]}>{button('Desfazer',undo,!history.current.length)}{button('Refazer',redo,!future.current.length)}</View></CaixaFerramenta>;
 const AbaTipografia=<><CaixaFerramenta u={u} titulo="Livro inteiro"><Text style={[s.rotulo,{fontSize:fs(24)}]}>Letra</Text><View style={[s.linha,{gap:dd(8)}]}>{(['Serif','Sans','Mono'] as const).map(x=><React.Fragment key={x}>{button(nomeDaLetra[x]+(letraDoTitulo(d)===x?' ✓':''),()=>livroTodo({font:x}))}</React.Fragment>)}</View>
  {numeric('Tamanho da letra do livro',Math.max(MIN_LETRA,p.style.size),MIN_LETRA,48,1,v=>livroTodo({size:v}))}
  <Text style={[s.rotulo,{fontSize:fs(24)}]}>Cor dos títulos</Text><View style={[s.linha,{gap:dd(10)}]}>{coresDeTitulo.map(x=><Pressable key={x} accessibilityRole="button" accessibilityLabel={'Cor dos títulos '+x} accessibilityState={{selected:corDoTitulo(d)===x}} onPress={()=>patch({titleColor:x})} style={{backgroundColor:x,width:toque*.8,height:toque*.8,borderRadius:toque*.4,borderWidth:corDoTitulo(d)===x?3:1,borderColor:corDoTitulo(d)===x?'#7fe6ea':'#fff'}}/>)}</View>
  <Text style={[s.rotulo,{fontSize:fs(24)}]}>Cor do texto</Text><View style={[s.linha,{gap:dd(10)}]}>{['#222222','#000000','#000080','#0F766E'].map(x=><Pressable key={x} accessibilityRole="button" accessibilityLabel={'Cor do texto do livro '+x} onPress={()=>livroTodo({color:x})} style={{backgroundColor:x,width:toque*.8,height:toque*.8,borderRadius:toque*.4,borderWidth:1,borderColor:'#fff'}}/>)}</View>
  {button('Justificar o livro inteiro',()=>livroTodo({align:'justify'}),false,true)}</CaixaFerramenta>
  <CaixaFerramenta u={u} titulo="Só este parágrafo"><View style={[s.linha,{gap:dd(8)}]}>{(['Serif','Sans','Mono'] as const).map(x=><React.Fragment key={x}>{button(nomeDaLetra[x]+(p.style.font===x?' ✓':''),()=>style({font:x}))}</React.Fragment>)}</View>
  {numeric('Tamanho',Math.max(MIN_LETRA,p.style.size),MIN_LETRA,48,1,v=>style({size:v}))}<View style={[s.linha,{gap:dd(10)}]}>{['#222222','#000080','#0F766E','#B91C1C'].map(x=><Pressable key={x} accessibilityRole="button" accessibilityLabel={'Cor '+x} onPress={()=>style({color:x})} style={{backgroundColor:x,width:toque*.8,height:toque*.8,borderRadius:toque*.4,borderWidth:p.style.color===x?3:1,borderColor:p.style.color===x?'#7fe6ea':'#fff'}}/>)}</View></CaixaFerramenta>
  <CaixaFerramenta u={u} titulo="Prévia de texto">{previa()}</CaixaFerramenta></>;
 const AbaLayout=<><CaixaFerramenta u={u} titulo="Layout de página"><View style={{gap:dd(10)}}>{LAYOUTS.map(x=>{const ativo=layoutDaPagina(d)===x.id;return <Pressable key={x.id} accessibilityRole="radio" accessibilityLabel={'Layout: '+x.nome} accessibilityState={{checked:ativo}} onPress={()=>patch({pageLayout:x.id})} style={[s.pilula,s.linha,{flexWrap:'nowrap',gap:dd(14),borderRadius:dd(24),minHeight:toque},ativo&&{borderColor:teal,borderWidth:2}]}><View style={{width:toque,height:toque,borderRadius:dd(18),backgroundColor:ativo?teal:'transparent',alignItems:'center',justifyContent:'center'}}><Icone src={x.src} t={Math.max(dd(44),22)} cor={ativo?'#fff':ink}/></View><Text style={{flex:1,fontSize:fs(25),color:ink}}>{x.nome}</Text></Pressable>})}</View></CaixaFerramenta>
  <CaixaFerramenta u={u} titulo="Alinhamento e listas"><View style={[s.linha,{gap:dd(8)}]}>{(['left','center','right','justify'] as const).map((x,i)=><React.Fragment key={x}>{button(['Esquerda','Centro','Direita','Justificar'][i]+(p.style.align===x?' ✓':''),()=>style({align:x}))}</React.Fragment>)}</View>
  <View style={[s.linha,{gap:dd(8)}]}>{(['none','bullet','number'] as const).map((x,i)=><React.Fragment key={x}>{button(['Sem lista','Marcadores','Numerada'][i]+(p.style.list===x?' ✓':''),()=>style({list:x}))}</React.Fragment>)}</View></CaixaFerramenta>
  <CaixaFerramenta u={u} titulo="Página">{numeric('Margens (iguais dos dois lados, pt)',d.margin,24,96,4,v=>patch({margin:v}))}{numeric('Espaço entre linhas',d.line,1,2,.05,v=>patch({line:v}))}{numeric('Espaço entre parágrafos (pt)',d.gap,0,40,2,v=>patch({gap:v}))}</CaixaFerramenta>
  <CaixaFerramenta u={u} titulo="Prévia de texto">{previa()}</CaixaFerramenta></>;
 const Pedido=pedido?<CaixaVidro u={u} estilo={{marginBottom:dd(14),borderColor:'#7fe6ea'}}><Text style={{fontSize:fs(26,15),fontWeight:'800',color:ink}}>Pedido recebido do Estúdio</Text><Text style={{fontSize:fs(25),color:'#1d3445',marginVertical:dd(8)}}>“{pedido}”</Text><View style={[s.linha,{gap:dd(10)}]}>{button('Usar como título',pedidoComoTitulo,!ready)}{button('Inserir no texto',pedidoNoTexto,!ready,true)}{button('Descartar',()=>setPedido(null))}</View></CaixaVidro>:null;
 const Direita=<View>{Pedido}{NavCapitulo}{tab==='Editor'&&<>{Ferramentas}{Documento}{PainelTipografia}</>}{tab==='IA'&&AbaIA}{tab==='Imagens'&&AbaImagens}{tab==='Configurações'&&AbaConfig}{tab==='Tipografia'&&AbaTipografia}{tab==='Layout'&&AbaLayout}</View>;
 const Esquerda=<View style={{gap:dd(18)}}>{Capa}{Capitulos}</View>;
 const Rodape=<View style={[s.vidro,{flexDirection:rodapeEmDuasLinhas?'column':'row',alignItems:rodapeEmDuasLinhas?'stretch':'center',gap:dd(14),borderRadius:dd(44),padding:dd(16),marginHorizontal:dd(18),marginBottom:Math.max(ins.bottom,dd(14))}]}>
  <View accessible accessibilityLiveRegion="polite" accessibilityLabel={'Salvamento automático · '+saveState} style={[s.linha,{flex:rodapeEmDuasLinhas?undefined:1,flexWrap:'nowrap',gap:dd(14)}]}><Icone src={E.nuvem} t={Math.max(dd(62),28)}/><View style={{flexShrink:1}}><Text style={{fontSize:fs(24),color:ink}}>Salvamento automático</Text><Text style={{fontSize:fs(22),color:cinza}}>{saveState}</Text></View></View>
  <View style={[s.linha,{flexWrap:'nowrap',gap:dd(14),flex:rodapeEmDuasLinhas?undefined:1.6}]}>
   <Pressable accessibilityRole="button" accessibilityLabel="Pré-visualizar" disabled={!ready} onPress={()=>void generate(false)} style={({pressed})=>[s.pilula,s.linha,{flex:1,flexWrap:'nowrap',justifyContent:'center',gap:dd(14),minHeight:Math.max(dd(96),46),borderRadius:dd(50)},!ready&&{opacity:.4},pressed&&{opacity:.7}]}><Icone src={E.olho} t={Math.max(dd(46),22)}/><Text style={{fontSize:fs(28,15),fontWeight:'700',color:ink}}>Pré-visualizar</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="Exportar" disabled={!ready} onPress={()=>void generate(true)} style={({pressed})=>[s.linha,{flex:1,flexWrap:'nowrap',justifyContent:'center',gap:dd(14),minHeight:Math.max(dd(96),46),borderRadius:dd(50),backgroundColor:teal,shadowColor:'#00a3ad',shadowOpacity:.4,shadowRadius:10,elevation:4},!ready&&{opacity:.4},pressed&&{opacity:.8}]}><Icone src={E.exportar} t={Math.max(dd(46),22)} cor="#ffffff"/><Text style={{fontSize:fs(30,16),fontWeight:'800',color:'#fff'}}>Exportar</Text></Pressable></View></View>;

 return <View style={s.raiz}><Image source={E.fundo} resizeMode="cover" style={StyleSheet.absoluteFill}/>
  <ScrollView scrollEnabled={!arrasto} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{alignItems:'center',paddingTop:ins.top,paddingBottom:dd(20)}}>
   <View style={{width:col}}>{Topo}{Cabecalho}{Abas}
    <View style={{flexDirection:empilhar?'column':'row',alignItems:'flex-start',gap:dd(16),paddingHorizontal:dd(20),marginTop:dd(20)}}>
     <View style={{width:empilhar?'100%':colEsq}}>{Esquerda}</View>
     <View style={{flex:empilhar?undefined:1,width:empilhar?'100%':undefined,minWidth:0}}><CaixaVidro u={u} estilo={{padding:dd(14)}}>{Direita}</CaixaVidro></View></View></View>
  </ScrollView>
  {!!status&&<Pressable accessibilityRole="button" accessibilityLiveRegion="polite" accessibilityLabel={status+'. Toque para fechar.'} onPress={()=>setStatus('')} style={[s.aviso,{marginHorizontal:dd(24),borderRadius:dd(30),padding:Math.max(dd(20),10)}]}><Text style={{color:'#fff',fontSize:fs(25,15),textAlign:'center'}}>{status}</Text></Pressable>}
  <View style={{width:Math.min(largura,col+dd(40)),alignSelf:'center'}}>{Rodape}</View>

  {/* Ajuda (?) */}
  <Modal visible={ajuda} transparent animationType="fade" onRequestClose={()=>setAjuda(false)}><View style={s.escuro}><View style={[s.janela,{maxWidth:560}]}><ScrollView><Text accessibilityRole="header" style={{fontSize:22,fontWeight:'900',color:ink,marginBottom:10}}>Ajuda: Criar meu e-book</Text><Text style={{fontSize:17,color:ink,lineHeight:25}}>{AJUDA}</Text></ScrollView><View style={{marginTop:14}}>{button('Fechar ajuda',()=>setAjuda(false),false,true)}</View></View></View></Modal>
  {/* Lápis da capa */}
  <Modal visible={capaAberta} transparent animationType="fade" onRequestClose={()=>setCapaAberta(false)}><View style={s.escuro}><View style={[s.janela,{maxWidth:520,gap:10}]}><Text accessibilityRole="header" style={{fontSize:22,fontWeight:'900',color:ink}}>Capa do livro</Text>
   {button(d.cover?'Trocar imagem da capa':'Importar imagem da capa',()=>void chooseCover(),!ready,true)}
   {d.cover&&<><View style={[s.linha,{gap:8}]}>{button('Ajustar imagem'+(d.cover.fit==='contain'?' ✓':''),()=>patch({cover:{...d.cover!,fit:'contain'}}))}{button('Preencher capa'+(d.cover.fit==='cover'?' ✓':''),()=>patch({cover:{...d.cover!,fit:'cover'}}))}</View>{button(d.cover.showText?'Ocultar título sobre imagem':'Mostrar título sobre imagem',()=>patch({cover:{...d.cover!,showText:!d.cover!.showText}}))}{button('Remover imagem da capa',()=>patch({cover:undefined}))}</>}
   <Text style={{fontSize:15,color:cinza}}>Título, autor e subtítulo ficam em Configurações. Sem imagem, a capa sai com o título e o autor.</Text>{button('Fechar',()=>setCapaAberta(false))}</View></View></Modal>
  {/* Resultado: tela branca e limpa com o logo (prévia ou PDF exportado) */}
  <Modal visible={resultado&&!!preview} animationType="slide" onRequestClose={()=>setResultado(false)}><View style={{flex:1,backgroundColor:'#ffffff',paddingTop:ins.top,paddingBottom:ins.bottom}}>
   <View style={[s.linha,{flexWrap:'nowrap',justifyContent:'space-between',paddingHorizontal:16,paddingVertical:8}]}><Image source={E.logo} accessibilityLabel="PDF Animado" resizeMode="contain" style={{width:180,height:48}}/>{button('Fechar',()=>setResultado(false))}</View>
   <Text accessibilityRole="header" style={{fontSize:20,fontWeight:'900',color:ink,paddingHorizontal:16}}>{exported&&exported===preview?'E-book exportado':'Prévia do e-book'}</Text>
   <View style={[s.linha,{gap:8,padding:16}]}>{exported&&exported===preview&&acoesPara('e.pdf').map(a=><React.Fragment key={a}>{button(rotuloDaAcao[a]+' (PDF)',()=>void sair(a,exported,(d.title.trim()||'Meu e-book')+'.pdf'),sharing,true)}</React.Fragment>)}{preview&&button('Abrir no leitor PDF Animado',()=>{setResultado(false);onOpenPDF(preview)})}{preview&&button('Transformar este e-book em PDF Animado',()=>{setResultado(false);onCreateAnimated(preview)})}</View>
   {!!status&&<Text accessibilityLiveRegion="polite" style={{fontSize:15,color:cinza,paddingHorizontal:16}}>{status}</Text>}
   {preview&&<PdfView source={{filePath:decodeURIComponent(preview.slice(7))}} style={{flex:1,width:'100%',backgroundColor:'#f3f5f6'}} fitPolicy="page"/>}</View></Modal>
 </View>;
}
const s=StyleSheet.create({raiz:{flex:1,backgroundColor:'#dff1f5'},
 vidro:{backgroundColor:'rgba(246,252,254,0.80)',borderWidth:1.5,borderColor:'#ffffff',shadowColor:'#2b7d8c',shadowOpacity:.14,shadowRadius:12,shadowOffset:{width:0,height:3},elevation:2},
 pilula:{backgroundColor:'rgba(255,255,255,0.88)',borderWidth:1.5,borderColor:'#ffffff',paddingHorizontal:12,justifyContent:'center',alignItems:'center',shadowColor:'#2b7d8c',shadowOpacity:.12,shadowRadius:6,elevation:1},
 linha:{flexDirection:'row',alignItems:'center',flexWrap:'wrap'},rotulo:{color:ink,fontWeight:'600'},
 input:{backgroundColor:'#ffffff',color:ink,borderWidth:1,borderColor:linha},
 redondoPequeno:{alignItems:'center',justifyContent:'center',backgroundColor:'rgba(255,255,255,0.9)'},
 aviso:{position:'absolute',left:0,right:0,bottom:200,backgroundColor:'rgba(8,36,56,0.92)'},
 escuro:{flex:1,backgroundColor:'rgba(8,36,56,0.45)',alignItems:'center',justifyContent:'center',padding:20},
 janela:{width:'100%',maxHeight:'85%',backgroundColor:'#f7fcfd',borderRadius:26,padding:20,borderWidth:1.5,borderColor:'#ffffff'}});
void palette;
