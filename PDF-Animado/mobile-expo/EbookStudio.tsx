import React,{useEffect,useState,useRef} from 'react';
import {SafeAreaView,ScrollView,Text,TextInput,Pressable,View,StyleSheet,Image} from 'react-native';
import {Directory,File,Paths} from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Crypto from 'expo-crypto';
import {coverMime} from './bookCover';
import {bookImageFromNeuralArchive,readBookImage} from './bookImage';
import {recentNeuralArchives} from './localIllustration';
import type {Digest} from './nativePortableWriter';
const imageDigest:Digest=async bytes=>Array.from(new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256,Uint8Array.from(bytes))),b=>b.toString(16).padStart(2,'0')).join('');
import {PdfView} from 'react-native-pdf-jsi';
import {emptyBook,chapter,paragraph,move,validateBook,normalizeBookLink,type Draft,type Style} from './bookModel';
import {exportBook} from './bookExport';
import {alternarNoTrecho,aplicarAoTrecho,trechoTem,limparTrecho,semMarcaNosTrechos,reposicionarTrechos,pedacos,type Marcas} from './ebookTrechos';
import {executarAcao,rotuloDaAcao,acoesPara,type AcaoArquivo} from './compartilhar';
import {Brand,palette} from './ApprovedGlass';
import {ebookTabs,chapterNeighbor,type EbookTab} from './approvedEditorModel';
import {escolherImagem} from './galeria';
const draftFile=()=>new File(Paths.document,'pdfanimado-ebook-draft-v1.json');
export default function EbookStudio({onBack,onOpenPDF,onCreateAnimated}:{onBack:()=>void;onOpenPDF:(uri:string)=>void;onCreateAnimated:(uri:string)=>void}){
 const [tab,setTab]=useState<EbookTab>('Editor'),[saveState,setSaveState]=useState('Abrindo projeto…');
 const [d,setD]=useState<Draft>(emptyBook),[ci,setCi]=useState(0),[pi,setPi]=useState(0),[status,setStatus]=useState(''),[preview,setPreview]=useState<string|null>(null),[ready,setReady]=useState(false);const history=useRef<Draft[]>([]),future=useRef<Draft[]>([]);
 useEffect(()=>{try{const file=draftFile();if(file.exists)setD(validateBook(JSON.parse(file.textSync())));setReady(true)}catch(e){setStatus('Projeto não carregado: '+String(e));setSaveState('Original preservado; não foi carregado.');setReady(false)}},[]);
 useEffect(()=>{if(!ready)return;try{const file=draftFile();if(!file.exists)file.create();const content=JSON.stringify(validateBook(d));file.writeSync(content);if(file.textSync()!==content)throw Error('Gravação não confirmada.');setSaveState('Salvo no aparelho')}catch(e){setSaveState('Salvamento não confirmado');setStatus('Falha ao salvar: '+String(e))}},[d,ready]);
 const c=d.chapters[Math.min(ci,d.chapters.length-1)],p=c.paragraphs[Math.min(pi,c.paragraphs.length-1)];
 const liveDraft=useRef(d);liveDraft.current=d;
 const activeParagraph=useRef(p);activeParagraph.current=p;
 const [imageBusy,setImageBusy]=useState(false);
 const [linkDraft,setLinkDraft]=useState('');
 const [sel,setSel]=useState({start:0,end:0}),[exported,setExported]=useState<string|null>(null),[sharing,setSharing]=useState(false);
 useEffect(()=>{setSel({start:0,end:0})},[ci,pi]);
 const temTrecho=sel.end>sel.start&&sel.end<=p.text.length;
 useEffect(()=>{setLinkDraft(p.link??'')},[ci,pi,p.link]);
 function change(next:Draft){try{validateBook(next);history.current=[...history.current.slice(-49),d];future.current=[];setD(next);setPreview(null)}catch(e){setStatus(String(e))}}
 function patch(value:Partial<Draft>){change({...d,...value})}
 function editChapter(value:Partial<typeof c>){patch({chapters:d.chapters.map(x=>x===c?{...x,...value}:x)})}
 function editP(value:Partial<typeof p>){editChapter({paragraphs:c.paragraphs.map(x=>x===p?{...x,...value}:x)})}
 function saveLink(){try{editP({link:normalizeBookLink(linkDraft)})}catch(e){setStatus(String(e))}}
 function removeLink(){editP({link:undefined});setLinkDraft('')}
 function style(value:Partial<Style>){const marcas=Object.fromEntries(Object.entries(value).filter(([k])=>['bold','italic','underline','strike','color'].includes(k))) as Partial<Marcas>;editP({style:{...p.style,...value},spans:Object.keys(marcas).length?semMarcaNosTrechos(p,marcas):p.spans})}
 // Com um trecho selecionado no texto, a marca vale só para ele; sem seleção, para o parágrafo inteiro.
 function marcar(key:'bold'|'italic'|'underline'|'strike'){if(!temTrecho){style({[key]:!p.style[key]});return}try{editP({spans:alternarNoTrecho(p,sel.start,sel.end,key)})}catch(e){setStatus(String(e))}}
 function colorir(color:string){if(!temTrecho){style({color});return}try{editP({spans:aplicarAoTrecho(p,sel.start,sel.end,{color})})}catch(e){setStatus(String(e))}}
 const marcado=(key:'bold'|'italic'|'underline'|'strike')=>temTrecho?trechoTem(p,sel.start,sel.end,key):p.style[key];
 async function sair(acao:AcaoArquivo,uri:string,nome:string){if(sharing)return;setSharing(true);try{setStatus(await executarAcao(acao,{uri,nome}))}catch(e){setStatus(String(e))}finally{setSharing(false)}}
 function select(i:number){setCi(i);setPi(0)}
 function undo(){const old=history.current.pop();if(old){future.current.push(d);setD(old);select(0);setPreview(null)}}
 function redo(){const next=future.current.pop();if(next){history.current.push(d);setD(next);select(0);setPreview(null)}}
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
 async function generate(exporting=false){try{const bytes=await exportBook(d,async uri=>{const f=new File(uri);if(!f.exists||f.size>16*1024*1024)throw Error('Capa local indisponível.');return f.bytes()},imageDigest);const file=new File(Paths.document,(exporting?'ebook-':'ebook-preview-')+Crypto.randomUUID()+'.pdf');file.create();await file.write(bytes);if(file.size!==bytes.length)throw Error('PDF não confirmado.');setPreview(file.uri);setExported(exporting?file.uri:null);setStatus((exporting?'PDF exportado: ':'Prévia local criada: ')+file.name)}catch(e){setStatus('Exportação recusada: '+String(e))}}
 const button=(label:string,fn:()=>void,off=false)=><Pressable accessibilityRole="button" onPress={fn} disabled={off} style={[s.button,off&&{opacity:.4}]}><Text style={s.text}>{label}</Text></Pressable>;
 const field=(name:string,v:string,fn:(x:string)=>void,multi=false)=><><Text style={s.text}>{name}</Text><TextInput accessibilityLabel={name} value={v} onChangeText={fn} multiline={multi} style={[s.input,multi&&{minHeight:110}]}/></>;
 const numeric=(name:string,v:number,min:number,max:number,step:number,fn:(x:number)=>void)=><View style={s.row}><Text style={s.text}>{name}: {Math.round(v*100)/100}</Text>{button('−',()=>fn(Math.max(min,v-step)),v<=min)}{button('+',()=>fn(Math.min(max,v+step)),v>=max)}</View>;
 return <SafeAreaView style={s.root}><ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
 <View style={s.row}>{button('Voltar',onBack)}<Brand compact/></View><Text style={s.heading}>Criar meu e-book</Text><Text style={s.text}>Escreva, edite, ilustre, organize os capítulos e publique seu e-book completo.</Text>
 <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>{ebookTabs.map(name=><Pressable key={name} accessibilityRole="tab" accessibilityState={{selected:tab===name}} onPress={()=>setTab(name)} style={[s.tab,tab===name&&s.active]}><Text style={[s.text,tab===name&&{color:'#fff'}]}>{name}</Text></Pressable>)}</ScrollView>
 <View style={s.columns}><View style={s.left}><View style={s.panel}> <Text style={s.title}>Capa</Text>{button(d.cover?'Trocar imagem da capa':'Importar imagem da capa',()=>void chooseCover(),!ready)}{d.cover&&<><Image source={{uri:d.cover.uri}} resizeMode={d.cover.fit} style={{width:'100%',aspectRatio:420/747,backgroundColor:'#fff'}}/><View style={s.row}>{button('Ajustar imagem',()=>patch({cover:{...d.cover!,fit:'contain'}}))}{button('Preencher capa',()=>patch({cover:{...d.cover!,fit:'cover'}}))}{button(d.cover.showText?'Ocultar título sobre imagem':'Mostrar título sobre imagem',()=>patch({cover:{...d.cover!,showText:!d.cover!.showText}}))}{button('Remover imagem da capa',()=>patch({cover:undefined}))}</View></>}
</View><View style={s.panel}> <Text style={s.title}>Capítulos ({d.chapters.length})</Text><View style={s.stack}>{d.chapters.map((v,i)=><React.Fragment key={i}>{button((i===ci?'✓ ':'')+v.title,()=>select(i))}</React.Fragment>)}</View>
 <View style={s.row}>{button('Adicionar capítulo',()=>{patch({chapters:[...d.chapters,chapter(d.chapters.length+1)]});select(d.chapters.length)})}{button('Subir',()=>{patch({chapters:move(d.chapters,ci,-1)});select(ci-1)},ci===0)}{button('Descer',()=>{patch({chapters:move(d.chapters,ci,1)});select(ci+1)},ci>=d.chapters.length-1)}{button('Remover capítulo',()=>{patch({chapters:d.chapters.filter(x=>x!==c)});select(0)},d.chapters.length<=1)}</View>
</View></View>
 <View style={s.right}><View style={s.panel}><View style={s.row}>{button('‹',()=>select(chapterNeighbor(d.chapters.length,ci,-1)),ci===0)}<Text style={[s.title,{flex:1}]}>{c.title}</Text>{button('›',()=>select(chapterNeighbor(d.chapters.length,ci,1)),ci>=d.chapters.length-1)}</View>
 {tab==='Editor'&&<> <View style={s.row}>{(['bold','italic','underline','strike'] as const).map((key,i)=><React.Fragment key={key}>{button(['Negrito','Itálico','Sublinhado','Tachado'][i]+(marcado(key)?' ✓':''),()=>marcar(key))}</React.Fragment>)}</View>
 <View style={s.row}>{(['left','center','right','justify'] as const).map((x,i)=><React.Fragment key={x}>{button(['Esquerda','Centro','Direita','Justificar'][i],()=>style({align:x}))}</React.Fragment>)}</View>
 <View style={s.row}>{(['none','bullet','number'] as const).map((x,i)=><React.Fragment key={x}>{button(['Sem lista','Marcadores','Numerada'][i],()=>style({list:x}))}</React.Fragment>)}</View>
 {field('Nome do capítulo',c.title,v=>editChapter({title:v}))}<View style={s.row}>{c.paragraphs.map((_,i)=><React.Fragment key={i}>{button('Parágrafo '+(i+1)+(i===pi?' ✓':''),()=>setPi(i))}</React.Fragment>)}</View>
 <Text style={s.text}>Texto</Text><TextInput accessibilityLabel="Texto" value={p.text} onChangeText={v=>editP({text:v,spans:reposicionarTrechos(p.text,v,p.spans,p.style)})} onSelectionChange={e=>setSel(e.nativeEvent.selection)} multiline style={[s.input,{minHeight:110}]}/><Text style={s.text}>{temTrecho?'Trecho selecionado: '+(sel.end-sel.start)+' letras. Negrito, itálico, sublinhado, tachado e cor valem só para ele.':'Selecione um trecho do texto para formatar só ele.'}</Text>{temTrecho&&(p.spans?.length??0)>0&&button('Limpar formatação do trecho',()=>{try{editP({spans:limparTrecho(p,sel.start,sel.end)})}catch(e){setStatus(String(e))}})}<Text style={s.text}>Link do parágrafo (opcional)</Text><TextInput accessibilityLabel="Endereço do link do parágrafo" value={linkDraft} onChangeText={setLinkDraft} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://exemplo.com" style={s.input}/><View style={s.row}>{button('Aplicar link ao parágrafo',saveLink,!linkDraft.trim())}{button('Remover link',removeLink,p.link===undefined)}</View>{p.link&&<Text style={s.text}>Link aplicado: {p.link}</Text>}<View style={s.row}>{button('Adicionar parágrafo',()=>{editChapter({paragraphs:[...c.paragraphs,paragraph()]});setPi(c.paragraphs.length)})}{button('Remover parágrafo',()=>{editChapter({paragraphs:c.paragraphs.filter(x=>x!==p)});setPi(0)},c.paragraphs.length<=1)}</View>
 <Text style={s.title}>Prévia de texto</Text><Text style={{backgroundColor:'#fffdf6',padding:16,color:p.style.color,fontSize:p.style.size,fontWeight:p.style.bold?'bold':'normal',fontStyle:p.style.italic?'italic':'normal',textDecorationLine:p.style.underline&&p.style.strike?'underline line-through':p.style.underline?'underline':p.style.strike?'line-through':'none',textAlign:p.style.align,lineHeight:p.style.size*d.line}}>{pedacos(p).map(x=><Text key={x.inicio} style={{color:x.estilo.color,fontWeight:x.estilo.bold?'bold':'normal',fontStyle:x.estilo.italic?'italic':'normal',textDecorationLine:x.estilo.underline&&x.estilo.strike?'underline line-through':x.estilo.underline?'underline':x.estilo.strike?'line-through':'none'}}>{x.texto}</Text>)}</Text>
</>}
 {tab==='Imagens'&&<><Text style={s.title}>Imagem do parágrafo</Text><View style={s.row}>{c.paragraphs.map((_,i)=><React.Fragment key={i}>{button('Parágrafo '+(i+1)+(i===pi?' ✓':''),()=>setPi(i))}</React.Fragment>)}</View>{button(p.image?'Trocar imagem':'Adicionar imagem local',()=>void chooseInterior(),!ready||imageBusy)}{p.image&&<><Image source={{uri:p.image.uri}} resizeMode="contain" style={{width:p.image.widthPercent+'%',height:160,alignSelf:'center'}}/>{field('Legenda',p.image.caption,caption=>editP({image:{...p.image!,caption}}))}{numeric('Largura (%)',p.image.widthPercent,25,100,5,widthPercent=>editP({image:{...p.image!,widthPercent}}))}{button('Remover imagem do parágrafo',()=>editP({image:undefined}),imageBusy)}<View style={s.row}>{acoesPara(p.image.uri).map(a=><React.Fragment key={a}>{button(rotuloDaAcao[a],()=>void sair(a,p.image!.uri,(d.title.trim()||'Imagem do e-book')+' - imagem'+(p.image!.mime==='image/png'?'.png':'.jpg')),sharing)}</React.Fragment>)}</View></>}</>}
 {tab==='IA'&&<><Text style={s.title}>Resultados de Ilustrar neste aparelho</Text>
  {button(p.image?'Trocar pelo último resultado neural':'Inserir último resultado neural',()=>void useLatestNeuralImage(),!ready||imageBusy)}</>}
 {tab==='Configurações'&&<> {field('Título',d.title,v=>patch({title:v}))}{field('Autor',d.author,v=>patch({author:v}))}{field('Subtítulo da capa',d.subtitle,v=>patch({subtitle:v}))}{field('Contracapa',d.back,v=>patch({back:v}),true)}
</>}
 {tab==='Tipografia'&&<> <View style={s.row}>{(['Serif','Sans','Mono'] as const).map(x=><React.Fragment key={x}>{button(x,()=>style({font:x}))}</React.Fragment>)}</View>
 {numeric('Tamanho',p.style.size,8,48,1,v=>style({size:v}))}<View style={s.row}>{['#222222','#000080','#0F766E','#B91C1C'].map(x=><Pressable key={x} accessibilityLabel={'Cor '+x} onPress={()=>style({color:x})} style={{backgroundColor:x,width:32,height:32,borderWidth:p.style.color===x?3:0,borderColor:'#fff'}}/>)}</View>
 <Text style={s.title}>Prévia de texto</Text><Text style={{backgroundColor:'#fffdf6',padding:16,color:p.style.color,fontSize:p.style.size,fontWeight:p.style.bold?'bold':'normal',fontStyle:p.style.italic?'italic':'normal',textDecorationLine:p.style.underline&&p.style.strike?'underline line-through':p.style.underline?'underline':p.style.strike?'line-through':'none',textAlign:p.style.align,lineHeight:p.style.size*d.line}}>{pedacos(p).map(x=><Text key={x.inicio} style={{color:x.estilo.color,fontWeight:x.estilo.bold?'bold':'normal',fontStyle:x.estilo.italic?'italic':'normal',textDecorationLine:x.estilo.underline&&x.estilo.strike?'underline line-through':x.estilo.underline?'underline':x.estilo.strike?'line-through':'none'}}>{x.texto}</Text>)}</Text>
</>}
 {tab==='Layout'&&<> <View style={s.row}>{(['left','center','right','justify'] as const).map((x,i)=><React.Fragment key={x}>{button(['Esquerda','Centro','Direita','Justificar'][i],()=>style({align:x}))}</React.Fragment>)}</View>
 <View style={s.row}>{(['none','bullet','number'] as const).map((x,i)=><React.Fragment key={x}>{button(['Sem lista','Marcadores','Numerada'][i],()=>style({list:x}))}</React.Fragment>)}</View>
 {numeric('Margem',d.margin,24,96,4,v=>patch({margin:v}))}{numeric('Entrelinhas',d.line,1,2,.05,v=>patch({line:v}))}{numeric('Espaço entre parágrafos',d.gap,0,40,2,v=>patch({gap:v}))}
 <Text style={s.title}>Prévia de texto</Text><Text style={{backgroundColor:'#fffdf6',padding:16,color:p.style.color,fontSize:p.style.size,fontWeight:p.style.bold?'bold':'normal',fontStyle:p.style.italic?'italic':'normal',textDecorationLine:p.style.underline&&p.style.strike?'underline line-through':p.style.underline?'underline':p.style.strike?'line-through':'none',textAlign:p.style.align,lineHeight:p.style.size*d.line}}>{pedacos(p).map(x=><Text key={x.inicio} style={{color:x.estilo.color,fontWeight:x.estilo.bold?'bold':'normal',fontStyle:x.estilo.italic?'italic':'normal',textDecorationLine:x.estilo.underline&&x.estilo.strike?'underline line-through':x.estilo.underline?'underline':x.estilo.strike?'line-through':'none'}}>{x.texto}</Text>)}</Text>
</>}
 </View>{tab==='Editor'&&<View style={s.panel}><Text style={s.title}>Tipografia</Text> <View style={s.row}>{(['Serif','Sans','Mono'] as const).map(x=><React.Fragment key={x}>{button(x,()=>style({font:x}))}</React.Fragment>)}</View>
 {numeric('Tamanho',p.style.size,8,48,1,v=>style({size:v}))}<View style={s.row}>{['#222222','#000080','#0F766E','#B91C1C'].map(x=><Pressable key={x} accessibilityLabel={'Cor '+x} onPress={()=>colorir(x)} style={{backgroundColor:x,width:32,height:32,borderWidth:p.style.color===x?3:0,borderColor:'#fff'}}/>)}</View>
<Text style={s.title}>Layout</Text> {numeric('Margem',d.margin,24,96,4,v=>patch({margin:v}))}{numeric('Entrelinhas',d.line,1,2,.05,v=>patch({line:v}))}{numeric('Espaço entre parágrafos',d.gap,0,40,2,v=>patch({gap:v}))}
</View>}</View></View>
 <View style={s.row}>{button('Desfazer',undo,!history.current.length)}{button('Refazer',redo,!future.current.length)}</View>
 <View style={s.footer}><Text accessibilityLiveRegion="polite" style={[s.text,{flex:1}]}>Salvamento automático · {saveState}</Text>{button('Pré-visualizar',()=>void generate(false),!ready)}{button('Exportar',()=>void generate(true),!ready)}</View>{exported&&exported===preview&&<View style={s.row}>{acoesPara('e.pdf').map(a=><React.Fragment key={a}>{button(rotuloDaAcao[a]+' (PDF)',()=>void sair(a,exported,(d.title.trim()||'Meu e-book')+'.pdf'),sharing)}</React.Fragment>)}</View>}{preview&&<>{button('Abrir no leitor PDF Animado',()=>onOpenPDF(preview))}{button('Transformar este e-book em PDF Animado',()=>onCreateAnimated(preview))}<PdfView source={{filePath:decodeURIComponent(preview.slice(7))}} style={{height:500,width:'100%'}} fitPolicy="page"/></>}<Text accessibilityLiveRegion="polite" style={s.text}>{status}</Text></ScrollView></SafeAreaView>
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:palette.background},body:{padding:12,gap:10},heading:{fontSize:27,fontWeight:'800',color:palette.ink},title:{fontSize:16,fontWeight:'700',color:palette.ink},text:{color:palette.ink,fontSize:13},input:{backgroundColor:'#fff',color:palette.ink,borderRadius:10,padding:8},button:{backgroundColor:'#d7edf4',borderWidth:1,borderColor:'#fff',borderRadius:12,padding:8},row:{flexDirection:'row',gap:6,flexWrap:'wrap',alignItems:'center'},stack:{gap:4},tabs:{flexDirection:'row',gap:5,padding:5,backgroundColor:palette.panel,borderRadius:20},tab:{padding:9,borderRadius:14},active:{backgroundColor:palette.active},columns:{flexDirection:'row',alignItems:'flex-start',gap:7},left:{flex:0.39,minWidth:100,gap:8},right:{flex:0.61,minWidth:0,gap:8},panel:{backgroundColor:palette.panel,borderColor:'#fff',borderWidth:1,borderRadius:18,padding:8,gap:8},footer:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',backgroundColor:palette.panel,borderRadius:20,padding:8,gap:6}});
