import {sombrear} from './pmi/sombra';
import React,{useEffect,useState,useRef} from 'react';
import {ScrollView,StatusBar,Text,TextInput,Pressable,View,StyleSheet,Keyboard,Image,Platform,AppState,Modal,useWindowDimensions,type ViewStyle} from 'react-native';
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
import {NotificationsPanel} from './StudioHome';
import {avisosAtuais,assinarAvisos,lerTodos,naoLidos,type Aviso as AvisoSino} from './studioNotifications';
import {Tela,Cabecalho,TituloTela,Abas,Secao,Botao,Grade,Seletor,AcoesFinais,Aviso,Marca,T,Vidro,cor,por,type NomeIcone} from './pmi/kit';
import {medidasDe} from './pmi/formato';
import {destinoNaGrade} from './pmi/ebookGrade';
import {BotaoTraco,Regua,Passo,Campo,Caixa,Fila,Cores,Salvamento,CapaLivro,CartaoCapitulo,NavCapitulo,Traco,type NomeTraco} from './pmi/ebook';
import {ebookTabs,chapterNeighbor,type EbookTab} from './approvedEditorModel';
import {escolherImagem} from './galeria';
import {retirarPedido} from './studioHandoff';
import {comecarDitado,type Ditado} from './dictationNative';
import {partesDoTitulo,nomeEmEdicao,tituloCompleto,temPrefixo,tituloComNome,renumerar,moverCapituloPara,proximaLista,revisarTexto,dividirEmParagrafos,sugerirNomeDoCapitulo,contagem,maisRepetidas,tituloDoPedido,sugerirTitulosDoLivro,sumarioDoLivro,pedidoDeImagemDoCapitulo} from './ebookTela';
// Rascunho em duas vagas no aparelho (ver ebookRascunho.ts); o arquivo antigo de uma vaga continua sendo lido.
function guardaDoAparelho():GuardaRascunho{const dir=new Directory(Paths.document,'pdfanimado-ebook-rascunho-v2');dir.create({idempotent:true,intermediates:true});const vaga=(v:0|1)=>new File(dir,'vaga-'+v+'.json');return {ler:v=>{const f=v==='antigo'?new File(Paths.document,'pdfanimado-ebook-draft-v1.json'):vaga(v);return f.exists?f.textSync():null},gravar:(v,texto)=>{const f=vaga(v);if(!f.exists)f.create();f.writeSync(texto)}}}
// Prévia na tela com a mesma família de letra do PDF (Times, Helvetica e Courier).
const familia=(f:Font)=>Platform.select({ios:{Serif:'Times New Roman',Sans:'Helvetica',Mono:'Courier'}[f],default:{Serif:'serif',Sans:'sans-serif',Mono:'monospace'}[f]});
const nomeDaLetra:Record<Font,string>={Serif:'Serifada',Sans:'Sem serifa',Mono:'Máquina de escrever'};
const LETRAS=(['Serif','Sans','Mono'] as const).map(id=>({id,rotulo:nomeDaLetra[id]}));
const coresDeTitulo=['#7a1e1e','#07192c','#222222','#000080','#0F766E','#B91C1C'];
const LAYOUTS:{id:PageLayout;traco:NomeTraco;nome:string}[]=[
 {id:'pagina',traco:'pagina',nome:'Cada capítulo em página nova'},
 {id:'continuo',traco:'continuo',nome:'Capítulos seguidos, separados por um traço'},
 {id:'abertura',traco:'abertura',nome:'Capítulo com página de abertura'},
];
const ICONE_ABA:Record<EbookTab,NomeIcone>={Editor:'lapis',Imagens:'imagem',IA:'brilho',Layout:'camadas',Tipografia:'texto','Configurações':'ajustes'};
const ABAS=ebookTabs.map(id=>({id,rotulo:id,icone:ICONE_ABA[id]}));
const ALINHAR=[['left','Esquerda','esquerda'],['center','Centro','centro'],['right','Direita','direita'],['justify','Justificar','justificar']] as const;
const AJUDA='Como usar esta tela:\n\n• Capa: toque em Editar capa para escolher a imagem, ajustar ou preencher.\n• Capítulos: toque num capítulo para abrir. Para mudar a ordem, segure os pontinhos ⋮⋮ e arraste até o novo lugar (ou use Subir e Descer).\n• Editor: escreva no texto branco. B, I, U e S formatam o trecho selecionado (ou o parágrafo todo). Os ícones ao lado alinham, fazem lista e colocam link.\n• Tipografia e layout: letra, tamanho (A− e A+), cor, margens, espaçamento, alinhamento e como os capítulos ficam nas páginas.\n• IA (sem internet): sugere título do livro e nome do capítulo a partir do seu texto, mostra o sumário, revisa espaços e pontuação, divide em parágrafos, conta palavras, dita por voz e manda o capítulo para o Ilustrar desenhar a imagem. Não escreve texto sozinho; nada é inventado.\n• O livro é salvo sozinho. Pré-visualizar mostra o PDF; Exportar gera o arquivo para compartilhar.';

export default function EbookStudio({onBack,onOpenPDF,onCreateAnimated,onIlustrar}:{onBack:()=>void;onOpenPDF:(uri:string)=>void;onCreateAnimated:(uri:string)=>void;onIlustrar?:(pedido:string)=>void}){
 const {width:w}=useWindowDimensions(),ins=useSafeAreaInsets(),m=medidasDe(w-ins.left-ins.right);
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
 const [ajuda,setAjuda]=useState(false),[capaAberta,setCapaAberta]=useState(false),[linkAberto,setLinkAberto]=useState(false),[painel,setPainel]=useState<null|'layout'|'alinhar'|'margens'>(m.formato==='desktop'?'layout':null),[corAberta,setCorAberta]=useState(false),[resultado,setResultado]=useState(false);
 // Pedido digitado no Estúdio ("E-book: …"): retirado uma vez quando a tela abre (studioHandoff.entregarPedido).
 const [pedido,setPedido]=useState<string|null>(null);
 useEffect(()=>{const t=retirarPedido('ebook');if(t)setPedido(t)},[]);
 const [ditando,setDitando]=useState(false);const ditado=useRef<Ditado|null>(null);
 const [arrasto,setArrasto]=useState<{de:number;dx:number;dy:number}|null>(null);const celula=useRef({l:180,a:60}),rol=useRef<any>(null),yEditor=useRef(0);
 const [avisos,setAvisos]=useState<readonly AvisoSino[]>(avisosAtuais()),[sino,setSino]=useState(false);useEffect(()=>{setAvisos(avisosAtuais());return assinarAvisos(l=>setAvisos(l))},[]);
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
 const colunas=m.formato==='celular'?2:1,paraOnde=(de:number,dx:number,dy:number)=>destinoNaGrade(de,dx,dy,celula.current.l,celula.current.a,colunas,d.chapters.length);
 function soltar(de:number,dx:number,dy:number){setArrasto(null);const para=paraOnde(de,dx,dy);if(para===de)return;try{capitulo(moverCapituloPara(d,de,para));setStatus('Capítulo movido para a posição '+(para+1)+'. Toque em Desfazer para voltar.')}catch(e){setStatus(String(e))}}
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

 // ---------------- composição: celular, tablet e computador (pmi/kit) ----------------
 const celular=m.formato==='celular',tablet=m.formato==='tablet',desktop=m.formato==='desktop';
 const button=(label:string,fn:()=>void,off=false,cheio=false,testID?:string)=><Botao testID={testID} rotulo={label} onPress={fn} desligado={off} teal={cheio} style={{paddingHorizontal:m.d(14),maxWidth:'100%'}}/>;
 const tenta=(f:()=>void)=>{try{f()}catch(e){setStatus(String(e))}};
 // No celular (em pé ou deitado) o editor pode ficar fora da vista: ao escolher ou criar capítulo, a tela sobe até ele.
 const {height:altTela}=useWindowDimensions();const irAoEditor=()=>{if(celular||altTela<600)setTimeout(()=>rol.current?.scrollTo({y:Math.max(0,yEditor.current-m.d(8)),animated:true}),60)};
 const deco=(st:{underline:boolean;strike:boolean})=>(st.underline&&st.strike?'underline line-through':st.underline?'underline':st.strike?'line-through':'none') as 'none';
 const prefixo=(i:number,l:Style['list'])=>l==='bullet'?'• ':l==='number'?(i+1)+'. ':'';
 const trechos=(x:typeof p)=>pedacos(x).map(t=><Text key={t.inicio} style={{color:t.estilo.color,fontWeight:t.estilo.bold?'bold':'normal',fontStyle:t.estilo.italic?'italic':'normal',textDecorationLine:deco(t.estilo)}}>{t.texto}</Text>);
 const tamTexto=Math.max(MIN_LETRA,p.style.size);
 const papel={backgroundColor:'#fffdfc',borderRadius:m.d(por(m,16,14,16)),paddingHorizontal:m.d(por(m,16,20,34)),paddingVertical:m.d(por(m,16,20,34)),...sombrear('0 6px 16px rgba(44,112,132,0.14)')} as ViewStyle;
 const previa=<View style={[papel,{paddingHorizontal:Math.max(m.d(d.margin*.5),10)}]}><Text style={{color:corDoTitulo(d),fontFamily:familia(letraDoTitulo(d)),fontWeight:'bold',fontSize:23}}>{c.title}</Text><Text style={{paddingTop:12,color:p.style.color,fontFamily:familia(p.style.font),fontSize:tamTexto,fontWeight:p.style.bold?'bold':'normal',fontStyle:p.style.italic?'italic':'normal',textDecorationLine:deco(p.style),textAlign:p.style.align,lineHeight:tamTexto*d.line,marginBottom:d.gap}}>{trechos(p)}</Text></View>;
 const nivel=(key:'bold'|'italic'|'underline'|'strike',rot:string,letra:string,estiloLetra:object)=><BotaoTraco rot={rot} ativo={marcado(key)} onPress={()=>marcar(key)} letra={letra} estiloLetra={estiloLetra}/>;
 const tituloLivro=<Campo nome="Título do livro" valor={d.title} onMudar={v=>patch({title:v})}/>;

 // ---- capa e capítulos ----
 const alvo=arrasto?paraOnde(arrasto.de,arrasto.dx,arrasto.dy):-1,vaoCap=m.d(por(m,7,7,7));
 const CapaECapitulos=<Secao testID="ebook-capa-capitulos" icone="livro" titulo="Capa e capítulos" direita={desktop&&w<1700?undefined:<T tam={por(m,12.5,12.5,16)} c={cor.apoio}>{d.chapters.length===1?'1 capítulo':d.chapters.length+' capítulos'}</T>} style={celular?undefined:{flex:tablet?33:w<1500?26:23}}>
  {!celular&&<CapaLivro largura={tablet?'82%':'68%'} imagem={d.cover?.uri} fit={d.cover?.fit} mostrarTexto={!!d.cover?.showText} titulo={d.title} subtitulo={d.subtitle} autor={d.author} corTitulo={corDoTitulo(d)}/>}
  <Botao rotulo="Editar capa" icone="lapis" grande={!celular} onPress={()=>setCapaAberta(true)}/>
  {!celular&&tituloLivro}
  <View style={{flexDirection:'row',flexWrap:'wrap',margin:-vaoCap/2}}>{d.chapters.map((v,i)=>{const arrastando=arrasto?.de===i,{rotulo,nome}=partesDoTitulo(v.title,i),t=temPrefixo(v.title)?rotulo+(nome?' · '+nome:''):v.title;
   return <View key={i} onLayout={i===0?e=>{celula.current={l:e.nativeEvent.layout.width,a:e.nativeEvent.layout.height}}:undefined} style={[{width:(100/colunas)+'%' as `${number}%`,padding:vaoCap/2,zIndex:arrastando?10:0,elevation:arrastando?8:0},arrastando&&{transform:[{translateX:colunas>1?arrasto!.dx:0},{translateY:arrasto!.dy}]}]}>
    <CartaoCapitulo titulo={t} rotulo={v.title} ativo={i===ci} alvo={alvo===i} arrastando={arrastando} onPress={()=>{select(i);irAoEditor()}} alca={{rotulo:'Arrastar para reordenar '+v.title,onInicio:()=>setArrasto({de:i,dx:0,dy:0}),onMover:(dx,dy)=>setArrasto({de:i,dx,dy}),onSoltar:(dx,dy)=>soltar(i,dx,dy),onCancelar:()=>setArrasto(null),onSubir:()=>subirDescer(i,-1),onDescer:()=>subirDescer(i,1)}}/></View>})}</View>
  <Botao rotulo="Adicionar capítulo" icone="mais" teal grande onPress={()=>tenta(()=>{capitulo(adicionarCapitulo(d));setTab('Editor');irAoEditor()})}/>
  <Grade cols={celular?3:2}><Botao rotulo="Subir" onPress={()=>tenta(()=>capitulo(moverCapitulo(d,ci,-1)))} desligado={ci===0}/><Botao rotulo="Descer" onPress={()=>tenta(()=>capitulo(moverCapitulo(d,ci,1)))} desligado={ci>=d.chapters.length-1}/><Botao rotulo="Remover capítulo" onPress={()=>tenta(()=>{capitulo(removerCapitulo(d,ci));setStatus('Capítulo removido. Toque em Desfazer para trazer de volta.')})} desligado={d.chapters.length<=1}/></Grade></Secao>;

 // ---- editor ----
 const Barra=<Vidro raio={por(m,16,16,20)} style={{flexDirection:'row',gap:m.d(por(m,4,7,8)),padding:m.d(por(m,6,8,9))}}>
  {nivel('bold','Negrito','B',{fontWeight:'900'})}{nivel('italic','Itálico','I',{fontStyle:'italic',fontFamily:familia('Serif')})}{nivel('underline','Sublinhado','U',{textDecorationLine:'underline'})}{nivel('strike','Tachado','S',{textDecorationLine:'line-through'})}
  <BotaoTraco rot="Alinhar à esquerda" ativo={p.style.align==='left'} onPress={()=>style({align:'left'})} traco="esquerda"/>
  <BotaoTraco rot="Justificar" ativo={p.style.align==='justify'} onPress={()=>style({align:'justify'})} traco="justificar"/>
  <BotaoTraco rot={'Lista: '+(p.style.list==='bullet'?'marcadores':p.style.list==='number'?'numerada':'sem lista')} ativo={p.style.list!=='none'} onPress={()=>style({list:proximaLista(p.style.list)})} traco="lista"/>
  <BotaoTraco rot="Link do parágrafo" ativo={linkAberto||!!p.link} onPress={()=>setLinkAberto(!linkAberto)} elo/></Vidro>;
 const PainelLink=linkAberto&&<Caixa titulo="Link do parágrafo (opcional)"><TextInput accessibilityLabel="Endereço do link do parágrafo" value={linkDraft} onChangeText={setLinkDraft} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://exemplo.com" placeholderTextColor="#6d7f8a" style={[s.entrada,{fontSize:16}]}/><Fila>{button('Aplicar link ao parágrafo',saveLink,!linkDraft.trim(),true)}{button('Remover link',removeLink,p.link===undefined)}</Fila>{!!p.link&&<T tam={13.5} c={cor.apoio}>Link aplicado: {p.link}</T>}</Caixa>;
 const Documento=<View testID="ebook-documento" style={[papel,{flexGrow:1,minHeight:m.d(por(m,250,270,500))}]}>
  {temPrefixo(c.title)&&<T tam={por(m,18.5,21,31)} peso="800" c="#0b8790">{partesDoTitulo(c.title,ci).rotulo}</T>}
  <TextInput accessibilityLabel="Nome do capítulo" testID="campo-Nome do capítulo" value={temPrefixo(c.title)?nomeEmEdicao(c.title):c.title} placeholder="Nome do capítulo" placeholderTextColor="#6d7f8a" onChangeText={v=>tenta(()=>change(renomearCapitulo(d,ci,tituloComNome(c.title,ci,v))))} style={{fontSize:Math.max(17,m.d(por(m,17,17,23))),fontWeight:'800',color:cor.tinta,padding:0,paddingVertical:m.d(3),marginBottom:m.d(por(m,14,14,16)),fontFamily:familia(letraDoTitulo(d))}}/>
  {c.paragraphs.map((x,i)=>{const st=x.style,tam=Math.max(MIN_LETRA,st.size),base={fontFamily:familia(st.font),fontSize:tam,lineHeight:tam*d.line,color:st.color,textAlign:st.align,fontWeight:st.bold?'bold' as const:'normal' as const,fontStyle:st.italic?'italic' as const:'normal' as const,textDecorationLine:deco(st)};
   const img=x.image&&<Image source={{uri:x.image.uri}} resizeMode="contain" accessibilityLabel={'Imagem do parágrafo '+(i+1)} style={{width:x.image.widthPercent+'%' as `${number}%`,height:m.d(por(m,170,220,300)),alignSelf:'center',marginTop:6}}/>;
   if(x===p)return <View key={i} style={{marginBottom:d.gap}}><View style={{flexDirection:'row'}}>{st.list!=='none'&&<Text style={base}>{prefixo(i,st.list)}</Text>}<TextInput accessibilityLabel="Texto" testID="campo-texto-paragrafo" value={x.text} placeholder="Escreva aqui…" placeholderTextColor="#6d7f8a" onChangeText={v=>editP({text:v,spans:reposicionarTrechos(p.text,v,p.spans,p.style)})} onSelectionChange={e=>setSel(e.nativeEvent.selection)} multiline scrollEnabled={false} style={[base,{flex:1,minWidth:0,padding:0,minHeight:tam*d.line*3,textAlignVertical:'top',backgroundColor:'rgba(0,145,153,0.05)',borderRadius:6}]}/></View>{img}</View>;
   return <Pressable key={i} accessibilityRole="button" accessibilityLabel={'Parágrafo '+(i+1)+': '+x.text.slice(0,60)} onPress={()=>setPi(i)} style={{marginBottom:d.gap}}><Text style={base}>{prefixo(i,st.list)}{x.text?trechos(x):<Text style={{color:'#6d7f8a'}}>Parágrafo vazio</Text>}</Text>{img}</Pressable>})}
  <View style={{flexGrow:1}}/><T tam={por(m,12.5,12.5,15)} c={cor.apoio}>{temTrecho?'Trecho selecionado: '+(sel.end-sel.start)+' letras. Negrito, itálico, sublinhado, tachado e cor valem só para ele.':'Selecione um trecho do texto para formatar só ele.'}</T>
  {temTrecho&&(p.spans?.length??0)>0&&<View style={{marginTop:m.d(8)}}>{button('Limpar formatação do trecho',()=>tenta(()=>editP({spans:limparTrecho(p,sel.start,sel.end)})))}</View>}</View>;
 const AbaEditor=<>{celular&&tituloLivro}{Barra}{PainelLink}{Documento}<Grade cols={celular?2:4}><Botao rotulo="Adicionar parágrafo" onPress={()=>{editChapter({paragraphs:[...c.paragraphs,{...paragraph(),style:{...p.style}}]});setPi(c.paragraphs.length)}}/><Botao rotulo="Remover parágrafo" onPress={()=>{editChapter({paragraphs:c.paragraphs.filter(x=>x!==p)});setPi(0)}} desligado={c.paragraphs.length<=1}/><Botao rotulo="Desfazer" icone="desfazer" onPress={undo} desligado={!history.current.length}/><Botao rotulo="Refazer" icone="girar" onPress={redo} desligado={!future.current.length}/></Grade></>;

 // ---- tipografia e layout (do parágrafo e da página) ----
 const espacos=<><Passo rotulo="Espaço entre linhas" valor={d.line} min={1} max={2} passo={.05} onMudar={v=>patch({line:v})}/><Passo rotulo="Espaço entre parágrafos (pt)" valor={d.gap} min={0} max={40} passo={2} onMudar={v=>patch({gap:v})}/></>;
 const margemExata=<Passo rotulo="Margens (iguais dos dois lados, pt)" valor={d.margin} min={24} max={96} passo={4} onMudar={v=>patch({margin:v})}/>;
 const layouts=<View style={{gap:m.d(7)}}>{LAYOUTS.map(x=>{const ativo=layoutDaPagina(d)===x.id;return <Pressable key={x.id} accessibilityRole="radio" accessibilityLabel={'Layout: '+x.nome} accessibilityState={{checked:ativo}} onPress={()=>{patch({pageLayout:x.id});setStatus('Layout de página: '+x.nome+'.')}} style={({pressed})=>[{flexDirection:'row',alignItems:'center',gap:m.d(10),minHeight:m.d(44),borderRadius:m.d(13),paddingHorizontal:m.d(12),paddingVertical:m.d(7),borderWidth:1.4,borderColor:ativo?cor.teal:'#fff',backgroundColor:ativo?'#c3f3f1':'rgba(255,255,255,0.6)'},pressed&&{opacity:.7}]}><Traco nome={x.traco} t={m.d(24)} c={cor.tealFundo}/><T tam={por(m,13.5,13.5,16)} style={{flex:1}}>{x.nome}</T></Pressable>})}</View>;
 const alinhamentos=<View style={{flexDirection:'row',gap:m.d(6)}}>{ALINHAR.map(([id,nome,t])=><BotaoTraco key={id} rot={'Alinhar parágrafo: '+nome} ativo={p.style.align===id} onPress={()=>style({align:id})} traco={t}/>)}</View>;
 const painelBotao=(id:'layout'|'alinhar'|'margens',rot:string,icone:NomeIcone)=><Botao rotulo={rot} icone={icone} teal={painel===id} onPress={()=>setPainel(painel===id?null:id)}/>;
 const situacao=<Salvamento estado={saveState} ok={saveState==='Salvo agora'||saveState.startsWith('Rascunho reaberto')}/>;
 const comTipografia=tab==='Editor'||(desktop&&tab!=='Layout'&&tab!=='Tipografia');
 const Tipografia=<Secao testID="ebook-tipografia" icone="texto" titulo="Tipografia e layout" style={desktop?{flex:w<1500?26:20.5}:undefined}>
  <Seletor rotulo="Fonte" valor={p.style.font} opcoes={LETRAS} onMudar={font=>style({font})}/>
  <View style={{flexDirection:'row',alignItems:'center',gap:m.d(9)}}><BotaoTraco rot="Diminuir letra" letra="A−" desligado={p.style.size<=MIN_LETRA} onPress={()=>style({size:Math.max(MIN_LETRA,p.style.size-1)})} largura={m.d(por(m,50,50,56))}/><BotaoTraco rot="Aumentar letra" letra="A+" desligado={p.style.size>=48} onPress={()=>style({size:Math.min(48,Math.max(MIN_LETRA,p.style.size)+1)})} largura={m.d(por(m,50,50,56))}/><Botao rotulo="Cor" icone="texto" teal onPress={()=>setCorAberta(!corAberta)} style={{paddingHorizontal:m.d(16)}}/><View accessible accessibilityLabel={'Cor atual do parágrafo '+p.style.color} style={{width:m.d(20),height:m.d(20),borderRadius:m.d(10),backgroundColor:p.style.color,borderWidth:1.5,borderColor:'#fff'}}/></View>
  <T tam={por(m,12.5,12.5,16)} c={cor.apoio}>Tamanho da letra: {tamTexto}</T>
  {corAberta&&<Cores cores={['#222222','#000000','#000080','#0F766E','#7a1e1e','#B91C1C']} atual={p.style.color} rot="Cor" onPress={colorir}/>}
  <Regua testID="ebook-margens" rotulo="Margens" valor={d.margin} min={24} max={96} passo={4} mostrar={v=>v+' pt'} onMudar={v=>patch({margin:v})}/>
  <Regua testID="ebook-espacamento" rotulo="Espaçamento" valor={d.line} min={1} max={2} passo={.05} mostrar={v=>v.toLocaleString('pt-BR')+' linha'} onMudar={v=>patch({line:v})}/>
  <Grade cols={desktop?2:3}>{painelBotao('layout','Layout','camadas')}{painelBotao('alinhar','Alinhar','texto')}{painelBotao('margens','Margens','cantos')}</Grade>
  {painel==='layout'&&layouts}{painel==='alinhar'&&alinhamentos}{painel==='margens'&&<View style={{gap:m.d(8)}}>{margemExata}{espacos}</View>}
  {situacao}</Secao>;

 // ---- demais abas ----
 const duas=celular?1:2;
 const AbaIA=<Grade cols={duas}>
  <Caixa titulo="O que a IA faz aqui (sem internet)" texto="Sugere título do livro e nome do capítulo a partir do que você escreveu, monta o sumário, revisa espaços e pontuação, divide em parágrafos, conta palavras, dita por voz e manda o capítulo para o Ilustrar desenhar a imagem no próprio aparelho. Não escreve texto sozinho: nada é inventado."/>
  <Caixa titulo="Título do livro" texto={titulosSugeridos.length?'Sugestões tiradas do seu texto. Toque para usar.':'Escreva um pouco nos capítulos para receber sugestões.'}><Fila>{titulosSugeridos.map((t,i)=><Pressable key={t} testID={'ebook-ia-titulo-'+i} accessibilityRole="button" accessibilityLabel={'Usar o título '+t} disabled={!ready} onPress={()=>{patch({title:t});setStatus('Título do livro: '+t+'.')}} style={[s.sugestao,{minHeight:m.d(42)},!ready&&{opacity:.4}]}><T tam={por(m,14,14,16)} style={{flexShrink:1}}>“{t}”</T></Pressable>)}</Fila></Caixa>
  <Caixa titulo="Sumário" texto={sumario}/>
  {onIlustrar&&<Caixa titulo="Imagem deste capítulo" texto="Abre o Ilustrar com o nome e o começo deste capítulo já escritos. Depois de gerar, volte aqui e use “Inserir último resultado neural”.">{button('Ilustrar este capítulo',()=>{if(pedidoImagem)onIlustrar(pedidoImagem)},!ready||!pedidoImagem,true,'ebook-ia-ilustrar')}</Caixa>}
  <Caixa titulo="Ditar no parágrafo" texto="Fale e o texto entra no parágrafo selecionado.">{button(ditando?'Parar ditado':'Ditar por voz',()=>void ditar(),!ready,true)}</Caixa>
  <Caixa titulo="Revisar o texto" texto="Corrige espaços repetidos, espaço antes da pontuação, falta de espaço depois dela, letra maiúscula no começo da frase e palavra repetida em seguida."><Fila>{button('Revisar este parágrafo',()=>revisar(false),!ready)}{button('Revisar o capítulo',()=>revisar(true),!ready)}</Fila></Caixa>
  <Caixa titulo="Organizar"><Fila>{button('Dividir em parágrafos',dividir,!ready)}{nomeSugerido&&button('Usar “'+nomeSugerido+'” como nome do capítulo',()=>tenta(()=>change(renomearCapitulo(d,ci,tituloComNome(c.title,ci,nomeSugerido)))),!ready)}</Fila></Caixa>
  <Caixa titulo="Contagem" texto={'Este capítulo: '+nums.palavrasCapitulo+' palavras (cerca de '+nums.minutosCapitulo+' min de leitura).\nLivro inteiro: '+nums.palavrasLivro+' palavras (cerca de '+nums.minutosLivro+' min).'+(repetidas.length?'\nMais repetidas no capítulo: '+repetidas.map(r=>r.palavra+' ('+r.vezes+')').join(', ')+'.':'')}/>
  <Caixa titulo="Resultados de Ilustrar neste aparelho">{button(p.image?'Trocar pelo último resultado neural':'Inserir último resultado neural',()=>void useLatestNeuralImage(),!ready||imageBusy)}</Caixa></Grade>;
 const AbaImagens=<Caixa titulo="Imagem do parágrafo"><Fila>{c.paragraphs.map((_,i)=><React.Fragment key={i}>{button('Parágrafo '+(i+1)+(i===pi?' ✓':''),()=>setPi(i))}</React.Fragment>)}</Fila>{button(p.image?'Trocar imagem':'Adicionar imagem local',()=>void chooseInterior(),!ready||imageBusy,true)}{p.image&&<><Image source={{uri:p.image.uri}} resizeMode="contain" accessibilityLabel="Imagem deste parágrafo" style={{width:p.image.widthPercent+'%' as `${number}%`,height:m.d(por(m,180,240,320)),alignSelf:'center'}}/><Campo nome="Legenda" valor={p.image.caption} onMudar={caption=>editP({image:{...p.image!,caption}})}/><Passo rotulo="Largura (%)" valor={p.image.widthPercent} min={25} max={100} passo={5} onMudar={widthPercent=>editP({image:{...p.image!,widthPercent}})}/>{button('Remover imagem do parágrafo',()=>editP({image:undefined}),imageBusy)}<Fila>{acoesPara(p.image.uri).map(a=><React.Fragment key={a}>{button(rotuloDaAcao[a],()=>void sair(a,p.image!.uri,(d.title.trim()||'Imagem do e-book')+' - imagem'+(p.image!.mime==='image/png'?'.png':'.jpg')),sharing)}</React.Fragment>)}</Fila></>}</Caixa>;
 const AbaConfig=<Caixa titulo="Configurações do livro"><Campo nome="Título" valor={d.title} onMudar={v=>patch({title:v})}/><Campo nome="Autor" valor={d.author} onMudar={v=>patch({author:v})}/><Campo nome="Subtítulo da capa" valor={d.subtitle} onMudar={v=>patch({subtitle:v})}/><Campo nome="Contracapa" valor={d.back} onMudar={v=>patch({back:v})} varias/><Grade cols={celular?2:3}><Botao rotulo="Desfazer" icone="desfazer" onPress={undo} desligado={!history.current.length}/><Botao rotulo="Refazer" icone="girar" onPress={redo} desligado={!future.current.length}/><Botao rotulo="Ajuda" icone="livro" onPress={()=>setAjuda(true)}/></Grade></Caixa>;
 const PreviaTexto=<Caixa titulo="Prévia de texto">{previa}</Caixa>;
 const AbaTipografia=<><Grade cols={duas}><Caixa titulo="Livro inteiro"><T tam={14} peso="700">Letra</T><Fila>{LETRAS.map(x=><React.Fragment key={x.id}>{button(x.rotulo+(letraDoTitulo(d)===x.id?' ✓':''),()=>livroTodo({font:x.id}))}</React.Fragment>)}</Fila>
  <Passo rotulo="Tamanho da letra do livro" valor={tamTexto} min={MIN_LETRA} max={48} passo={1} onMudar={v=>livroTodo({size:v})}/>
  <T tam={14} peso="700">Cor dos títulos</T><Cores cores={coresDeTitulo} atual={corDoTitulo(d)} rot="Cor dos títulos" onPress={x=>patch({titleColor:x})}/>
  <T tam={14} peso="700">Cor do texto</T><Cores cores={['#222222','#000000','#000080','#0F766E']} rot="Cor do texto do livro" onPress={x=>livroTodo({color:x})}/>
  {button('Justificar o livro inteiro',()=>livroTodo({align:'justify'}),false,true)}</Caixa>
  <Caixa titulo="Só este parágrafo"><Fila>{LETRAS.map(x=><React.Fragment key={x.id}>{button(x.rotulo+(p.style.font===x.id?' ✓':''),()=>style({font:x.id}))}</React.Fragment>)}</Fila>
  <Passo rotulo="Tamanho" valor={tamTexto} min={MIN_LETRA} max={48} passo={1} onMudar={v=>style({size:v})}/><Cores cores={['#222222','#000080','#0F766E','#B91C1C']} atual={p.style.color} rot="Cor" onPress={x=>style({color:x})}/></Caixa></Grade>{PreviaTexto}</>;
 const AbaLayout=<><Grade cols={duas}><Caixa titulo="Layout de página">{layouts}</Caixa>
  <Caixa titulo="Alinhamento e listas"><Fila>{ALINHAR.map(([id,nome])=><React.Fragment key={id}>{button(nome+(p.style.align===id?' ✓':''),()=>style({align:id}))}</React.Fragment>)}</Fila><Fila>{(['none','bullet','number'] as const).map((x,i)=><React.Fragment key={x}>{button(['Sem lista','Marcadores','Numerada'][i]+(p.style.list===x?' ✓':''),()=>style({list:x}))}</React.Fragment>)}</Fila></Caixa></Grade>
  <Caixa titulo="Página">{margemExata}{espacos}</Caixa>{PreviaTexto}</>;

 const Pedido=pedido?<Vidro raio={16} style={{padding:m.d(14),gap:m.d(9),borderColor:'#7fe6ea'}}><T tam={por(m,15,15,19)} peso="700">Pedido recebido do Estúdio</T><T tam={por(m,14,14,16)} c={cor.apoio}>“{pedido}”</T><Fila>{button('Usar como título',pedidoComoTitulo,!ready)}{button('Inserir no texto',pedidoNoTexto,!ready,true)}{button('Descartar',()=>setPedido(null))}</Fila></Vidro>:null;
 const Centro=<Secao testID="ebook-editor" icone="documento" titulo={tituloCompleto(c.title,ci)} style={celular?undefined:{flex:tablet?66:w<1500?48:55}}><NavCapitulo texto={'Capítulo '+(ci+1)} anterior={ci===0?undefined:()=>select(chapterNeighbor(d.chapters.length,ci,-1))} proximo={ci>=d.chapters.length-1?undefined:()=>select(chapterNeighbor(d.chapters.length,ci,1))}/>
  {tab==='Editor'?AbaEditor:tab==='IA'?AbaIA:tab==='Imagens'?AbaImagens:tab==='Configurações'?AbaConfig:tab==='Tipografia'?AbaTipografia:AbaLayout}</Secao>;
 const fecharResultado=()=>{setResultado(false);setStatus('')};
 const janela=(titulo:string,aberta:boolean,fechar:()=>void,conteudo:React.ReactNode,rotFechar:string)=><Modal visible={aberta} transparent animationType="fade" onRequestClose={fechar}><View style={s.escuro}><View accessibilityViewIsModal style={s.janela}><ScrollView contentContainerStyle={{gap:m.d(11),padding:3}}><T accessibilityRole="header" tam={por(m,19,20,24)} peso="800">{titulo}</T>{conteudo}</ScrollView><View style={{marginTop:m.d(12)}}>{button(rotFechar,fechar,false,true)}</View></View></View></Modal>;

 return <Tela testID="ebook-rolagem" refRolagem={rol} rolar={!arrasto} rolagem={{keyboardDismissMode:'on-drag',automaticallyAdjustKeyboardInsets:true}} sobre={<><StatusBar barStyle="dark-content"/>
   {!!status&&!resultado&&<View pointerEvents="box-none" style={{position:'absolute',left:ins.left+m.margem,right:ins.right+m.margem,bottom:ins.bottom+m.d(14),alignItems:'center'}}><View style={{maxWidth:m.d(760)}}><Aviso testID="ebook-aviso" texto={status} onFechar={()=>setStatus('')}/></View></View>}
   <NotificationsPanel visible={sino} avisos={avisos} onClose={()=>setSino(false)}/>
   {janela('Ajuda: Criar meu e-book',ajuda,()=>setAjuda(false),<T tam={16} style={{lineHeight:m.d(24)}}>{AJUDA}</T>,'Fechar ajuda')}
   {janela('Capa do livro',capaAberta,()=>setCapaAberta(false),<><CapaLivro largura={m.d(150)} imagem={d.cover?.uri} fit={d.cover?.fit} mostrarTexto={!!d.cover?.showText} titulo={d.title} subtitulo={d.subtitle} autor={d.author} corTitulo={corDoTitulo(d)}/>
    {button(d.cover?'Trocar imagem da capa':'Importar imagem da capa',()=>void chooseCover(),!ready,true)}
    {d.cover&&<><Grade cols={2}>{button('Ajustar imagem'+(d.cover.fit==='contain'?' ✓':''),()=>patch({cover:{...d.cover!,fit:'contain'}}))}{button('Preencher capa'+(d.cover.fit==='cover'?' ✓':''),()=>patch({cover:{...d.cover!,fit:'cover'}}))}</Grade>{button(d.cover.showText?'Ocultar título sobre imagem':'Mostrar título sobre imagem',()=>patch({cover:{...d.cover!,showText:!d.cover!.showText}}))}{button('Remover imagem da capa',()=>patch({cover:undefined}))}</>}
    {!!status&&<T tam={14} c={cor.apoio}>{status}</T>}<T tam={14} c={cor.apoio}>Título, autor e subtítulo ficam em Configurações. Sem imagem, a capa sai com o título e o autor.</T></>,'Fechar')}
   {/* Resultado: tela branca e limpa com a marca (prévia ou PDF exportado) */}
   <Modal visible={resultado&&!!preview} animationType="slide" onRequestClose={fecharResultado}><View style={{flex:1,backgroundColor:'#ffffff',paddingTop:ins.top,paddingBottom:ins.bottom}}>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingVertical:8}}><Marca/>{button('Fechar',fecharResultado)}</View>
    <T accessibilityRole="header" tam={20} peso="800" style={{paddingHorizontal:16}}>{exported&&exported===preview?'E-book exportado':'Prévia do e-book'}</T>
    <View style={{padding:16}}><Fila>{exported&&exported===preview&&acoesPara('e.pdf').map(a=><React.Fragment key={a}>{button(rotuloDaAcao[a]+' (PDF)',()=>void sair(a,exported,(d.title.trim()||'Meu e-book')+'.pdf'),sharing,true)}</React.Fragment>)}{preview&&button('Abrir no Leitor',()=>{fecharResultado();onOpenPDF(preview)})}{preview&&button('Transformar este e-book em PDF Animado',()=>{fecharResultado();onCreateAnimated(preview)})}</Fila></View>
    {!!status&&<T accessibilityLiveRegion="polite" tam={14} c={cor.apoio} style={{paddingHorizontal:16}}>{status}</T>}
    {preview&&<PdfView source={{filePath:decodeURIComponent(preview.slice(7))}} style={{flex:1,width:'100%',backgroundColor:'#f3f5f6'}} fitPolicy="page"/>}</View></Modal></>}>
  <Cabecalho onVoltar={onBack} onSino={()=>{setSino(true);lerTodos()}} novos={naoLidos(avisos)}/>
  <TituloTela icone="livro" titulo="Criar meu e-book" sub="Escreva, edite, ilustre, organize capítulos e publique seu e-book."/>
  <Abas itens={ABAS} ativa={tab} onMudar={setTab} porFileira={w<400?2:4}/>
  {Pedido}
  {celular?<><View onLayout={e=>{yEditor.current=e.nativeEvent.layout.y}}>{Centro}</View>{CapaECapitulos}{comTipografia&&Tipografia}</>
   :tablet?<><View onLayout={e=>{yEditor.current=e.nativeEvent.layout.y}} style={{flexDirection:'row',gap:m.vao}}>{CapaECapitulos}{Centro}</View>{comTipografia&&Tipografia}</>
   :<View style={{flexDirection:'row',gap:m.vao,flexGrow:1}}>{CapaECapitulos}{Centro}{comTipografia&&Tipografia}</View>}
  {!comTipografia&&situacao}
  <AcoesFinais itens={[{rotulo:'Pré-visualizar',icone:'olho',desligado:!ready,onPress:()=>void generate(false)},{rotulo:'Exportar',icone:'compartilhar',teal:true,desligado:!ready,onPress:()=>void generate(true)}]}/>
  {!!status&&!resultado&&<View style={{height:m.d(64)}}/>}{/* o aviso não cobre os botões finais: a rolagem ganha esse espaço */}
 </Tela>;
}
const s=StyleSheet.create({entrada:{backgroundColor:'rgba(255,255,255,0.8)',color:cor.tinta,borderWidth:1,borderColor:'#fff',borderRadius:12,minHeight:44,paddingHorizontal:13,paddingVertical:8},
 sugestao:{maxWidth:'100%',justifyContent:'center',paddingHorizontal:14,paddingVertical:8,borderRadius:14,backgroundColor:'rgba(255,255,255,0.7)',borderWidth:1.2,borderColor:'#fff'},
 escuro:{flex:1,backgroundColor:'rgba(4,32,46,0.45)',alignItems:'center',justifyContent:'center',padding:18},
 janela:{width:'100%',maxWidth:560,maxHeight:'90%',backgroundColor:'#f3fbfd',borderRadius:22,padding:16,borderWidth:1.5,borderColor:'#ffffff'}});
