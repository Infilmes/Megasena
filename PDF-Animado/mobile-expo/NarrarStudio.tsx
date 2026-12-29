// Tela Narrar (card "Narrar" do Estúdio): escolher uma das 42 vozes do aparelho e ouvir a amostra,
// colar/ditar o texto ou tirar o texto de páginas de um PDF, gerar a narração tocando enquanto gera,
// velocidade, guardar o WAV, compartilhar/salvar em Arquivos e enviar para uma página do Criar meu PDF Animado.
// "Minha voz", ao lado das 42 vozes, grava a voz da própria pessoa (GravadorVoz): o texto da caixa vira roteiro
// para ler, e a gravação salva toca, é compartilhada e vai para a página do PDF Animado como narração.
import React,{useEffect,useRef,useState} from 'react';
import {SafeAreaView,ScrollView,View,Text,TextInput,Pressable,StyleSheet} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {createAudioPlayer,setAudioModeAsync,type AudioPlayer} from 'expo-audio';
import {palette,Brand} from './ApprovedGlass';
import {Medir,TituloTela,Redondo,estiloFundo,estiloVidro} from './pmi/kit';
import {estaInstalado,instalarRapido,origemConfigurada,lerVozEscolhida,guardarVozEscolhida,ouvirAmostra,type Leitura} from './vozesRapido';
import {listaVozes,rotuloVoz,nomeVoz} from './vozesRapidoLogica';
import {narrar,paginasDoPdf,textoDoPdf,narracoesGuardadas,type Narracao,type ResultadoNarracao} from './narrarNativo';
import {intervaloPaginas,duracaoTexto,entregarNarracao,VELOCIDADES,MAX_TEXTO_NARRAR,cabeNaPagina} from './narrarLogica';
import {executarAcao,acoesPara,rotuloDaAcao} from './compartilhar';
import {comecarDitado,type Ditado} from './dictationNative';
import {retirarPedido} from './studioHandoff';
import {avisar} from './studioNotifications';
import {tituloDoArquivo} from './readerLibrary';
import GravadorVoz from './GravadorVoz';
import {uriDe} from './gravacoesArquivos';
import {MINHA_VOZ,ROTULO_MINHA_VOZ,type Gravacao} from './gravadorVoz';

type Pdf={uri:string;nome:string;total:number;manifesto:Record<string,string>|null};
const erro=(e:unknown,padrao:string)=>e instanceof Error&&e.message?e.message:padrao;

export default function NarrarStudio({onBack,onSendToPDF}:{onBack:()=>void;onSendToPDF:()=>void}){
 const [instalada,setInstalada]=useState(()=>estaInstalado()),[instalando,setInstalando]=useState(false);
 const [voz,setVoz]=useState(()=>lerVozEscolhida()),[vel,setVel]=useState(1),[texto,setTexto]=useState('');
 const [estado,setEstado]=useState(()=>estaInstalado()?'Vozes prontas neste aparelho. Funcionam sem internet.':'Baixe as 42 vozes uma vez (cerca de 270 MB, use Wi-Fi). Depois funcionam sem internet.');
 const [progresso,setProgresso]=useState(0),[gerando,setGerando]=useState(false),[amostra,setAmostra]=useState(false);
 const [pdf,setPdf]=useState<Pdf|null>(null),[paginas,setPaginas]=useState(''),[lendoPdf,setLendoPdf]=useState(false);
 const [ouvindo,setOuvindo]=useState(false),[resultado,setResultado]=useState<ResultadoNarracao|null>(null),[tocando,setTocando]=useState<string|null>(null);
 const [paginaDestino,setPaginaDestino]=useState('1'),[guardadas,setGuardadas]=useState(()=>narracoesGuardadas()),[minhaVoz,setMinhaVoz]=useState(false),[micOcupado,setMicOcupado]=useState(false);
 const vivo=useRef(true),trabalho=useRef<Narracao|null>(null),leituraAmostra=useRef<Leitura|null>(null),ditado=useRef<Ditado|null>(null),player=useRef<AudioPlayer|null>(null);
 const msg=(m:string)=>{if(vivo.current)setEstado(m)};
 useEffect(()=>{vivo.current=true;
  // Texto pedido no campo do Estúdio ("narre …") chega aqui.
  const pedido=retirarPedido('voices');if(pedido){setTexto(pedido.slice(0,MAX_TEXTO_NARRAR));setEstado('Texto do Estúdio pronto para narrar.')}
  return()=>{vivo.current=false;trabalho.current?.parar();leituraAmostra.current?.parar();ditado.current?.parar();player.current?.remove();player.current=null}},[]);

 async function baixarVozes(){if(instalando)return;setInstalando(true);try{await instalarRapido(origemConfigurada(),(t,f)=>{msg(t+' '+Math.round(f*100)+'%');if(vivo.current)setProgresso(f)});if(vivo.current){setInstalada(estaInstalado());setEstado('Vozes instaladas. Funcionam sem internet.');avisar({titulo:'Vozes instaladas',texto:'As 42 vozes funcionam sem internet neste aparelho.',tipo:'sucesso'})}}catch(e){msg(erro(e,'Não foi possível baixar as vozes. Confira a internet e tente de novo.'))}finally{if(vivo.current){setInstalando(false);setProgresso(0)}}}
 function escolherMinhaVoz(){pararAmostra();pararAudio();setMinhaVoz(true);setResultado(null);setEstado('Minha voz: leia o texto da caixa (se quiser) e grave. Depois ouça, salve e envie ao PDF Animado.')}
 function microfoneOcupado(o:boolean){if(vivo.current)setMicOcupado(o);if(o){ditado.current?.parar();ditado.current=null;setOuvindo(false);pararAmostra();pararAudio()}}
 async function enviarGravacao(g:Gravacao){const p=Number(paginaDestino);if(!Number.isSafeInteger(p)||p<1)throw Error('Diga o número da página do PDF Animado.');entregarNarracao({uri:uriDe(g),nome:g.nome,voz:MINHA_VOZ,bytes:g.bytes,duracaoMs:g.duracaoMs,pagina:p-1});avisar({titulo:'Gravação enviada',texto:g.nome+' seguiu para Criar meu PDF Animado, página '+p+'.',tipo:'info'});onSendToPDF()}
 function escolher(n:number){setMinhaVoz(false);setVoz(n);try{guardarVozEscolhida(n)}catch{}setEstado(rotuloVoz(n)+' escolhida.')}
 function pararAmostra(){leituraAmostra.current?.parar();leituraAmostra.current=null;setAmostra(false)}
 function ouvirVoz(){if(amostra){pararAmostra();return}pararAudio();try{const l=ouvirAmostra(voz,m=>msg(rotuloVoz(voz)+' · '+m));leituraAmostra.current=l;setAmostra(true);l.fim.then(()=>msg(rotuloVoz(voz)+' · amostra terminada.')).catch(e=>msg(erro(e,'Não foi possível tocar a amostra.'))).finally(()=>{if(vivo.current&&leituraAmostra.current===l){leituraAmostra.current=null;setAmostra(false)}})}catch(e){msg(erro(e,'Voz inválida.'))}}
 async function microfone(){if(ditado.current){ditado.current.parar();ditado.current=null;setOuvindo(false);return}setOuvindo(true);const d=await comecarDitado(texto,t=>setTexto(t.slice(0,MAX_TEXTO_NARRAR)),(m,fim)=>{if(fim){ditado.current=null;if(vivo.current)setOuvindo(false)}if(m)msg(m)});if(d)ditado.current=d;else setOuvindo(false)}
 async function escolherPdf(){if(lendoPdf)return;setLendoPdf(true);try{const p=await DocumentPicker.getDocumentAsync({type:'application/pdf',copyToCacheDirectory:true});if(p.canceled)return;const a=p.assets[0];if(!a.uri.startsWith('file:///'))throw Error('Selecione um PDF guardado no aparelho.');const info=await paginasDoPdf(a.uri);setPdf({uri:a.uri,nome:a.name,total:info.total,manifesto:info.deManifesto});setPaginas('1');setEstado(tituloDoArquivo(a.name)+' · '+info.total+' página(s). Diga quais páginas narrar (ex.: 1-3, 5) e toque em Usar texto das páginas.')}catch(e){msg(erro(e,'Não foi possível abrir o PDF.'))}finally{if(vivo.current)setLendoPdf(false)}}
 async function usarPaginas(){if(!pdf||lendoPdf)return;setLendoPdf(true);try{const ind=intervaloPaginas(paginas,pdf.total);const r=await textoDoPdf(pdf.uri,ind,pdf.manifesto);if(!vivo.current)return;setTexto(r.texto);setPaginaDestino(String(ind[0]+1));setEstado('Texto de '+(ind.length-r.vazias.length)+' página(s) colocado na caixa'+(r.vazias.length?' · sem texto: '+r.vazias.map(i=>i+1).join(', '):'')+'. Revise e toque em Narrar.')}catch(e){msg(erro(e,'Não foi possível ler o texto das páginas.'))}finally{if(vivo.current)setLendoPdf(false)}}
 function pararAudio(){player.current?.pause();setTocando(null)}
 async function tocarArquivo(uri:string){if(tocando===uri){pararAudio();return}pararAmostra();try{await setAudioModeAsync({playsInSilentMode:true});if(!player.current)player.current=createAudioPlayer(null);const p=player.current;p.replace({uri});p.play();setTocando(uri);const sub=p.addListener('playbackStatusUpdate',s=>{if(s.didJustFinish){sub.remove();if(vivo.current)setTocando(t=>t===uri?null:t)}})}catch(e){msg(erro(e,'Não foi possível tocar o áudio.'))}}
 function gerar(ouvir:boolean){
  if(gerando){trabalho.current?.parar();return}
  if(!texto.trim()){setEstado('Escreva, cole, dite ou escolha páginas de um PDF para narrar.');return}
  ditado.current?.parar();pararAmostra();pararAudio();setResultado(null);setGerando(true);setProgresso(0);
  try{
   const n=narrar(texto,voz,{velocidade:vel,ouvir,titulo:pdf?tituloDoArquivo(pdf.nome):'',aoEstado:(m,f)=>{msg(rotuloVoz(voz)+' · '+m);if(vivo.current)setProgresso(f)}});
   trabalho.current=n;
   n.fim.then(r=>{if(!vivo.current)return;setGuardadas(narracoesGuardadas());if(!r){setEstado('Nada foi gerado.');return}setResultado(r);
    setEstado((r.completa?'Narração pronta: ':'Narração interrompida, trecho guardado: ')+duracaoTexto(r.duracaoMs)+' · '+rotuloVoz(voz)+'.');
    avisar({titulo:r.completa?'Narração pronta':'Narração guardada em parte',texto:r.nome+' · '+duracaoTexto(r.duracaoMs)+'. Está em Narrar para ouvir, compartilhar ou enviar ao PDF Animado.',tipo:'sucesso'})})
    .catch(e=>{msg(erro(e,'Não foi possível gerar a narração.'));if(vivo.current)avisar({titulo:'Narração não concluída',texto:erro(e,'Falha ao gerar a narração.'),tipo:'erro'})})
    .finally(()=>{if(vivo.current&&trabalho.current===n){trabalho.current=null;setGerando(false);setProgresso(0)}});
  }catch(e){setGerando(false);msg(erro(e,'Voz inválida.'))}
 }
 async function acao(a:'compartilhar'|'arquivos'|'fotos',arq:{uri:string;nome:string}){try{msg(await executarAcao(a,arq))}catch(e){msg(erro(e,'Não foi possível concluir.'))}}
 function enviarAoPdf(r:{uri:string;nome:string;bytes:number;duracaoMs?:number}){const p=Number(paginaDestino);if(!Number.isSafeInteger(p)||p<1){setEstado('Diga o número da página do PDF Animado.');return}
  try{entregarNarracao({uri:r.uri,nome:r.nome,voz,bytes:r.bytes,duracaoMs:r.duracaoMs??0,pagina:p-1});pararAudio();avisar({titulo:'Narração enviada',texto:r.nome+' seguiu para Criar meu PDF Animado, página '+p+'.',tipo:'info'});onSendToPDF()}catch(e){msg(erro(e,'Não foi possível enviar.'))}}

 const botao=(rotulo:string,fn:()=>void,desligado=false,destaque=false)=><Pressable key={rotulo} accessibilityRole="button" accessibilityLabel={rotulo} disabled={desligado} onPress={fn} style={({pressed})=>[s.botao,destaque&&s.destaque,desligado&&{opacity:.4},pressed&&{opacity:.7}]}><Text style={[s.txt,destaque&&{color:'#fff',fontWeight:'800'}]}>{rotulo}</Text></Pressable>;
 const ocupado=gerando||instalando;
 return <View style={s.raiz}><SafeAreaView style={{flex:1}}><ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" contentContainerStyle={s.corpo} keyboardShouldPersistTaps="handled">
  <Medir><View style={{flexDirection:'row',alignItems:'center'}}><View style={{width:48}}><Redondo icone="voltar" rotulo="Voltar" onPress={()=>{trabalho.current?.parar();pararAmostra();pararAudio();onBack()}}/></View><View style={{flex:1}}><Brand/></View><View style={{width:48}}/></View>
  <TituloTela icone="microfone" titulo="Narrar" sub="Dê voz às suas histórias. 42 vozes em português, no próprio aparelho."/></Medir>
  <View style={s.cartao}><Text accessibilityLiveRegion="polite" style={s.txt}>{estado}</Text>{(gerando||instalando)&&<View style={s.barra} accessibilityLabel={'Progresso '+Math.round(progresso*100)+'%'}><View style={[s.barraCheia,{width:Math.max(2,Math.round(progresso*100))+'%'}]}/></View>}
   {!instalada&&botao(instalando?'Baixando vozes…':'Baixar vozes',()=>void baixarVozes(),instalando,true)}</View>

  <Text style={s.secao}>1. Voz</Text>
  <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={s.linha} accessibilityLabel="Escolher voz"><Pressable accessibilityRole="button" accessibilityLabel={'Escolher '+ROTULO_MINHA_VOZ+' (gravar a própria voz)'} accessibilityState={{selected:minhaVoz}} disabled={gerando} onPress={escolherMinhaVoz} style={[s.chip,minhaVoz&&s.chipOn]}><Text style={[s.txt,minhaVoz&&{color:'#fff',fontWeight:'800'}]}>🎙 {ROTULO_MINHA_VOZ}</Text></Pressable>{listaVozes().map(n=><Pressable key={n} accessibilityRole="button" accessibilityLabel={'Escolher '+rotuloVoz(n)} accessibilityState={{selected:!minhaVoz&&voz===n}} disabled={gerando} onPress={()=>escolher(n)} style={[s.chip,!minhaVoz&&voz===n&&s.chipOn]}><Text style={[s.txt,!minhaVoz&&voz===n&&{color:'#fff',fontWeight:'800'}]}>{nomeVoz(n)}</Text></Pressable>)}</ScrollView>
  {!minhaVoz&&<View style={s.linha}>{botao(amostra?'Parar amostra':'Ouvir amostra da '+rotuloVoz(voz),ouvirVoz,!instalada||gerando)}</View>}

  <Text style={s.secao}>{minhaVoz?'2. Roteiro (opcional, para ler enquanto grava)':'2. Texto'}</Text>
  <TextInput testID="narrar-texto" accessibilityLabel="Texto para narrar" multiline value={texto} onChangeText={t=>setTexto(t)} maxLength={MAX_TEXTO_NARRAR} placeholder="Cole, escreva ou dite o texto…" placeholderTextColor="#5b7181" style={s.caixa}/>
  <Text style={s.miudo}>{texto.length} de {MAX_TEXTO_NARRAR} letras</Text>
  <View style={s.linha}>{botao(ouvindo?'Parar ditado':'Ditar',()=>void microfone(),gerando||micOcupado)}{botao('Limpar',()=>setTexto(''),gerando||!texto)}{botao(lendoPdf&&!pdf?'Abrindo…':pdf?'Outro PDF':'Escolher PDF',()=>void escolherPdf(),gerando||lendoPdf)}</View>
  {pdf&&<View style={s.cartao}><Text style={s.txt}>{tituloDoArquivo(pdf.nome)} · {pdf.total} página(s){pdf.manifesto?' · texto do PDF Animado':''}</Text>
   <View style={s.linha}><Text style={s.txt}>Páginas</Text><TextInput accessibilityLabel="Páginas para narrar" value={paginas} onChangeText={setPaginas} placeholder="ex.: 1-3, 5 ou todas" placeholderTextColor="#5b7181" style={[s.caixaCurta,{flex:1}]}/></View>
   {botao(lendoPdf?'Lendo…':'Usar texto das páginas',()=>void usarPaginas(),lendoPdf||gerando)}</View>}

  {minhaVoz&&<><Text style={s.secao}>3. Gravar</Text>
   <View style={s.linha}><Text style={s.txt}>Página do PDF Animado</Text><TextInput accessibilityLabel="Página do PDF Animado para a gravação" keyboardType="number-pad" value={paginaDestino} onChangeText={setPaginaDestino} style={[s.caixaCurta,{width:70}]}/></View>
   <View style={s.branco}><GravadorVoz titulo="Gravar minha voz" tituloSugerido={pdf?tituloDoArquivo(pdf.nome):''} rotuloUsar="Enviar ao PDF Animado" aoUsar={enviarGravacao} aoOcupar={microfoneOcupado} desligado={gerando}/></View></>}
  {!minhaVoz&&<><Text style={s.secao}>3. Velocidade</Text>
  <View style={s.linha}>{VELOCIDADES.map(v=><Pressable key={v} accessibilityRole="button" accessibilityLabel={'Velocidade '+v+' vezes'} accessibilityState={{selected:vel===v}} disabled={gerando} onPress={()=>setVel(v)} style={[s.chip,vel===v&&s.chipOn]}><Text style={[s.txt,vel===v&&{color:'#fff',fontWeight:'800'}]}>{String(v).replace('.',',')}×</Text></Pressable>)}</View>

  <Text style={s.secao}>4. Narrar</Text>
  <View style={s.linha}>{botao(gerando?'Parar':'Narrar e ouvir',()=>gerar(true),!instalada||(instalando&&!gerando)||(!gerando&&!texto.trim()),true)}{!gerando&&botao('Só gerar o arquivo',()=>gerar(false),!instalada||ocupado||!texto.trim())}</View></>}

  {resultado&&<View style={s.cartao}><Text style={s.txtForte}>{resultado.completa?'Pronta':'Parcial'} · {duracaoTexto(resultado.duracaoMs)} · {rotuloVoz(voz)}</Text><Text style={s.miudo}>{resultado.nome} · WAV · {(resultado.bytes/1048576).toFixed(1)} MB · guardado em Narrações</Text>
   <View style={s.linha}>{botao(tocando===resultado.uri?'Parar':'Ouvir',()=>void tocarArquivo(resultado.uri))}{acoesPara(resultado.nome).map(a=>botao(rotuloDaAcao[a],()=>void acao(a,resultado)))}</View>
   <View style={s.linha}><Text style={s.txt}>Página do PDF Animado</Text><TextInput accessibilityLabel="Página do PDF Animado" keyboardType="number-pad" value={paginaDestino} onChangeText={setPaginaDestino} style={[s.caixaCurta,{width:70}]}/></View>
   {botao('Enviar para o PDF Animado',()=>enviarAoPdf(resultado),!cabeNaPagina(resultado.bytes),true)}
   {!cabeNaPagina(resultado.bytes)&&<Text style={s.miudo}>Longa demais para uma página (máximo cerca de 11 minutos). Narre menos páginas de cada vez.</Text>}</View>}

  {guardadas.length>0&&<><Text style={s.secao}>Narrações guardadas</Text>{guardadas.filter(g=>g.uri!==resultado?.uri).slice(0,10).map(g=><View key={g.uri} style={s.cartao}><Text style={s.txt}>{g.nome}</Text><Text style={s.miudo}>{(g.bytes/1048576).toFixed(1)} MB</Text><View style={s.linha}>{botao(tocando===g.uri?'Parar':'Ouvir',()=>void tocarArquivo(g.uri))}{botao('Compartilhar',()=>void acao('compartilhar',g))}{botao('Enviar ao PDF Animado',()=>enviarAoPdf(g),!cabeNaPagina(g.bytes))}</View></View>)}</>}
  <Text style={s.miudo}>As vozes são do modelo aberto Rápido TTS (licença Apache-2.0). A narração aprovada do livro continua sendo a gravação original de Frederico.</Text>
 </ScrollView></SafeAreaView></View>;
}
const vidro={backgroundColor:'rgba(244,251,254,0.85)',borderWidth:1.5,borderColor:'#ffffff'};
const s=StyleSheet.create({raiz:{flex:1,...estiloFundo},corpo:{padding:16,gap:10,paddingBottom:40},linha:{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'},titulo:{fontSize:28,fontWeight:'900',color:palette.ink},sub:{color:'#1d3445',fontSize:14},secao:{color:palette.ink,fontSize:17,fontWeight:'800',marginTop:6},txt:{color:palette.ink,fontSize:15},txtForte:{color:palette.ink,fontSize:16,fontWeight:'800'},miudo:{color:'#3c5466',fontSize:13},cartao:{...vidro,borderRadius:20,padding:12,gap:8},botao:{...vidro,paddingVertical:10,paddingHorizontal:14,borderRadius:18},destaque:{backgroundColor:palette.active,borderColor:'#7ef0f2'},chip:{...vidro,minWidth:42,alignItems:'center',paddingVertical:9,paddingHorizontal:10,borderRadius:16},chipOn:{backgroundColor:palette.active,borderColor:'#7ef0f2'},caixa:{...vidro,borderRadius:18,padding:12,minHeight:140,textAlignVertical:'top',color:palette.ink,fontSize:16},branco:{backgroundColor:'#ffffff',borderRadius:18,padding:10},caixaCurta:{...vidro,borderRadius:14,paddingVertical:8,paddingHorizontal:10,color:palette.ink,fontSize:15},barra:{height:8,borderRadius:4,backgroundColor:'#c7e3ea',overflow:'hidden'},barraCheia:{height:8,backgroundColor:palette.teal}});
