// Tela "Criar meu Telão 3D" (aberta pelo Telão 3D do Criar em 3D): a pessoa descreve QUALQUER coisa
// (escrevendo ou ditando em português) ou escolhe fotos da galeria, confere/edita a lista de elementos e o
// movimento de cada um, e o app cria sozinho a cena 3D a olho nu: ilustra cada elemento no aparelho,
// calcula a profundidade, recorta o fundo e monta a cena. Depois: ver com giroscópio e som, exportar MP4,
// compartilhar e levar ao Animar ou ao Criar meu PDF Animado. Tela nova no padrão branco e limpo com o logo.
import React,{useEffect,useRef,useState} from 'react';
import {ScrollView,View,Text,TextInput,Pressable,StyleSheet,useWindowDimensions,Alert} from 'react-native';
import {createAudioPlayer,setAudioModeAsync,type AudioPlayer} from 'expo-audio';
import {activateKeepAwakeAsync,deactivateKeepAwake} from 'expo-keep-awake';
import Telao3D,{type TelaoController,type CriadoPronto} from './Telao3D';
import {Brand} from './ApprovedGlass';
import {interpretar,editarElemento,novoElemento,MOVIMENTOS,NOME_MOVIMENTO,MAX_ELEMENTOS,type CenaDescrita,type ElementoDescrito} from './telaoInterpretar';
import {montarCenaCriada,ajustarCena,type CenaCriada} from './telaoCriado';
import {ferramentasDoAparelho,ilustrarPronto,lerFotoDaGaleria,salvarCenaCriada,gravarSomCriado,exportarVideoCriado} from './telaoCriadoArquivos';
import {linhaDoTempoCriado} from './telaoCamada';
import {comecarDitado,type Ditado} from './dictationNative';
import {escolherDaGaleria} from './galeria';
import {videoNativoDisponivel,cancelarMP4} from './videoNativo';
import {executarAcao,acoesPara,rotuloDaAcao,type AcaoArquivo} from './compartilhar';
import type {VideoPronto} from './exportarVideo';
import type {Imagem} from './profundidadeImagem';
import type {Timeline} from './timelineModel';
import {criarRealista,exportarVideoRealista,salvarRealista,type RealistaPronto} from './telaoRealistaArquivos';
import {FUNDOS,ANIMACOES,NOME_FUNDO,NOME_ANIMACAO} from './telaoRealista';

const VERDE='#007c83',TINTA='#082438';
const EXEMPLO='um prato de macarrão com o macarrão escorrendo saindo da tela e almôndegas voando';

export default function TelaoCriar({onBack,onAnimar,onPDF,onIlustrar}:{onBack:()=>void;onAnimar?:(t:Timeline)=>void;onPDF?:(t:Timeline)=>void;
 /** Abre o Ilustrar para instalar o motor de imagens (quando ainda não está no aparelho). */
 onIlustrar?:()=>void}){
 const {width:W,height:H}=useWindowDimensions(),altura=Math.min(H*.58,(W-24)*16/9);
 const [texto,setTexto]=useState(''),[desc,setDesc]=useState<CenaDescrita|null>(null),[fotos,setFotos]=useState<Record<string,{uri:string;img:Imagem}>>({});
 const [novo,setNovo]=useState(''),[status,setStatus]=useState('Descreva o que você quer ver saindo da tela. Pode ser qualquer coisa.');
 const [busy,setBusy]=useState(false),[pronto,setPronto]=useState<(CriadoPronto&{folhaUri:string})|null>(null),[variacao,setVariacao]=useState(0);
 const [som,setSom]=useState(true),[giro,setGiro]=useState(true),[pausado,setPausado]=useState(false),[video,setVideo]=useState<VideoPronto|null>(null),[lado,setLado]=useState<720|1080>(720);
 // Realista (foto da IA + profundidade) é o padrão quando o motor do Ilustrar está no aparelho; sem ele, desenho 3D.
 const [modo,setModo]=useState<'realista'|'desenho'>(()=>{try{return ilustrarPronto()?'realista':'desenho'}catch{return 'desenho'}}),[real,setReal]=useState<RealistaPronto|null>(null),[semente,setSemente]=useState(1);
 const c=useRef<TelaoController|null>(null),player=useRef<AudioPlayer|null>(null),cancelar=useRef(false),ditado=useRef<Ditado|null>(null),somUri=useRef<string|null>(null);
 useEffect(()=>()=>{player.current?.remove();player.current=null;ditado.current?.parar()},[]);
 useEffect(()=>{if(!som||pausado||busy)player.current?.pause()},[som,pausado,busy]);
 const erro=(e:unknown)=>setStatus(e instanceof Error?e.message:String(e));

 function entender(t=texto){try{ditado.current?.parar();const d=interpretar(t);setDesc(d);setPronto(null);setVideo(null);setStatus('Entendi '+d.elementos.length+' elemento(s). Confira a lista, mude o que quiser e toque em Criar a cena 3D.')}catch(e){erro(e)}}
 async function ditar(){if(ditado.current){ditado.current.parar();ditado.current=null;return}ditado.current=await comecarDitado(texto,setTexto,(msg,fim)=>{if(fim)ditado.current=null;setStatus(msg)})}
 function mudar(id:string,m:Parameters<typeof editarElemento>[1]){if(!desc)return;try{setDesc({...desc,elementos:desc.elementos.map(e=>e.id===id?editarElemento(e,m):e)});
  // só movimento/quantidade: a cena pronta muda na hora, sem ilustrar de novo
  if(pronto&&(m.movimento||m.quantidade)&&!m.nome&&!m.forma){const cena=ajustarCena(pronto.cena,id,{...(m.movimento?{movimento:m.movimento}:{}),...(m.quantidade?{quantidade:m.quantidade}:{})});setPronto({...pronto,cena});somUri.current=null;setVideo(null)}
  else if(m.nome||m.forma)setPronto(null)}catch(e){erro(e)}}
 function tirar(id:string){if(!desc)return;const el=desc.elementos.filter(e=>e.id!==id).map(e=>e.ancora===id?editarElemento(e,{ancora:undefined}):e);setDesc(el.length?{...desc,elementos:el}:null);setPronto(null)}
 function acrescentar(){if(!desc&&!novo.trim())return;try{const e=novoElemento(novo);const base=desc??{descricao:novo,elementos:[],saiDaTela:true};if(base.elementos.length>=MAX_ELEMENTOS)throw Error('No máximo '+MAX_ELEMENTOS+' elementos.');setDesc({...base,elementos:[...base.elementos,e]});setNovo('');setPronto(null)}catch(e){erro(e)}}
 async function foto(e:ElementoDescrito){try{const r=await escolherDaGaleria(['image/jpeg','image/png']);if(r.canceled)return;const uri=r.assets[0].uri;setStatus('Lendo a foto…');const img=await lerFotoDaGaleria(uri);setFotos(f=>({...f,[e.id]:{uri,img}}));setPronto(null);setStatus('Foto escolhida para '+e.nome+'. O fundo será recortado com a profundidade.')}catch(x){erro(x)}}

 async function criar(v=variacao){if(!desc||busy)return;
  // só a opção "Foto da IA" precisa do motor de imagens; modelo 3D e fios são montados no aparelho sem baixar nada
  const faltaIlustrar=desc.elementos.some(e=>e.forma==='relevo'&&!fotos[e.id]);
  if(faltaIlustrar&&!ilustrarPronto()){Alert.alert('Criar meu Telão 3D','A opção "Foto da IA" usa o motor de imagens do Ilustrar, que precisa estar instalado (uma vez só; depois funciona sem internet). Você pode trocar esse elemento para "Modelo 3D", que funciona sempre, ou escolher uma foto da galeria.',[{text:'Agora não',style:'cancel'},...(onIlustrar?[{text:'Abrir o Ilustrar',onPress:onIlustrar}]:[])]);return}
  cancelar.current=false;setBusy(true);setVideo(null);ditado.current?.parar();try{await activateKeepAwakeAsync('telao-criar')}catch{/* segue */}
  try{const f=ferramentasDoAparelho(setStatus,()=>cancelar.current);
   const r=await montarCenaCriada(desc,Object.fromEntries(Object.entries(fotos).map(([k,x])=>[k,x.img])),f,v);
   const salvo=salvarCenaCriada(r.cena,r.atlas);somUri.current=null;setPronto({cena:r.cena,folha:r.atlas,folhaUri:salvo.folha});setPausado(false);
   setStatus('Cena pronta. Segure o celular em pé e incline para os lados. Toque num movimento para trocar sem desenhar de novo.')}
  catch(e){erro(e)}finally{setBusy(false);try{deactivateKeepAwake('telao-criar')}catch{/* nada */}}}
 function somDaCena(){if(!pronto)return null;if(!somUri.current)somUri.current=gravarSomCriado(pronto.cena,pronto.folhaUri.split('/').pop()!.replace('.png','-'+pronto.cena.elementos.map(e=>e.movimento[0]).join('')));return somUri.current}
 async function tocarSom(){if(!som||pausado||busy||!pronto)return;try{await setAudioModeAsync({playsInSilentMode:true});if(!player.current)player.current=createAudioPlayer(null);const a=player.current;a.replace({uri:somDaCena()!});await a.seekTo(0);a.play()}catch(e){setStatus('Som indisponível: '+(e instanceof Error?e.message:String(e)))}}
 async function exportar(){if(busy||!c.current||!pronto)return;cancelar.current=false;setVideo(null);setBusy(true);try{
   if(!videoNativoDisponivel())throw Error('Exportar vídeo precisa do app instalado (montagem iOS/Android).');
   const r=await exportarVideoCriado(c.current,pronto.cena,som?somDaCena():null,lado,setStatus,()=>cancelar.current);setVideo(r);setStatus('Vídeo pronto: '+r.nome+' ('+(r.bytes/1048576).toFixed(1)+' MB), salvo em Documentos/videos.')}
  catch(e){erro(e)}finally{setBusy(false)}}
 async function criarReal(v=semente){if(busy||!texto.trim())return;
  if(!ilustrarPronto()){Alert.alert('Telão realista','A cena realista usa o motor de imagens do Ilustrar (uma vez só; depois funciona sem internet). Sem ele, a cena fica em estilo desenho.',[{text:'Usar estilo desenho',onPress:()=>setModo('desenho')},...(onIlustrar?[{text:'Baixar o motor no Ilustrar',onPress:onIlustrar}]:[])]);return}
  cancelar.current=false;setBusy(true);setVideo(null);ditado.current?.parar();try{await activateKeepAwakeAsync('telao-criar')}catch{/* segue */}
  try{const r=await criarRealista(texto,v,setStatus,()=>cancelar.current);salvarRealista(r);setReal(r);setPausado(false);
   setStatus('Cena realista pronta. Incline o celular ou arraste o dedo para ver o volume. Troque a moldura ou o movimento sem fazer a foto de novo.')}
  catch(e){erro(e)}finally{setBusy(false);try{deactivateKeepAwake('telao-criar')}catch{/* nada */}}}
 async function exportarReal(){if(busy||!c.current||!real)return;cancelar.current=false;setVideo(null);setBusy(true);try{
   if(!videoNativoDisponivel())throw Error('Exportar vídeo precisa do app instalado (montagem iOS/Android).');
   const r=await exportarVideoRealista(c.current,real.cena,lado,setStatus,()=>cancelar.current);setVideo(r);setStatus('Vídeo pronto: '+r.nome+' ('+(r.bytes/1048576).toFixed(1)+' MB), salvo em Documentos/videos.')}
  catch(e){erro(e)}finally{setBusy(false)}}
 async function sair(a:AcaoArquivo){if(!video)return;try{setStatus(await executarAcao(a,{uri:video.uri,nome:video.nome}))}catch(e){erro(e)}}
 function levar(destino:(t:Timeline)=>void){if(!pronto)return;try{destino(linhaDoTempoCriado(pronto.cena,pronto.folhaUri,som?somDaCena():null))}catch(e){erro(e)}}

 const botao=(rotulo:string,fn:()=>void,ativo=false,desligado=false,dica?:string,testID?:string)=><Pressable testID={testID} accessibilityRole="button" accessibilityLabel={dica??rotulo} accessibilityState={{selected:ativo,disabled:desligado}} disabled={desligado} onPress={fn} style={[s.botao,ativo&&s.ativo,desligado&&{opacity:.4}]}><Text style={[s.txtBotao,ativo&&{color:'#fff'}]}>{rotulo}</Text></Pressable>;
 return <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" style={s.raiz} contentContainerStyle={s.corpo} scrollEnabled={!busy} keyboardShouldPersistTaps="handled">
  <View style={s.topo}>{botao('Voltar',onBack,false,busy)}<View style={{flex:1}}><Brand compact/></View></View>
  <Text testID="telao-criar-abrir" accessibilityRole="header" style={s.titulo}>Criar meu Telão 3D</Text>
  <Text style={s.texto}>Diga o que você quer ver saindo da tela, do seu jeito: um bicho, uma comida, um carro, um avião, qualquer coisa, quantos e como se mexem. O app monta a cena em 3D.</Text>
  <TextInput value={texto} onChangeText={setTexto} multiline editable={!busy} placeholder={'Ex.: '+EXEMPLO} placeholderTextColor="#7a8c96" style={s.campo} accessibilityLabel="Descrição da cena" testID="telao-descricao"/>
  <View style={s.linha}>{botao('Realista (foto)',()=>setModo('realista'),modo==='realista',busy,'Modo realista: foto da IA com profundidade','telao-modo-realista')}{botao('Desenho 3D',()=>setModo('desenho'),modo==='desenho',busy,'Modo desenho 3D montado no aparelho','telao-modo-desenho')}</View>
  {modo==='desenho'&&!ilustrarPronto()&&<View style={s.cartao}><Text style={s.nota}>Sem o motor de imagens do Ilustrar, a cena fica em estilo desenho. Para ficar realista (como foto), baixe o motor uma vez no Ilustrar.</Text>{onIlustrar&&botao('Baixar o motor no Ilustrar',onIlustrar,false,busy)}</View>}
  {modo==='realista'?<>
   <View style={s.linha}>{botao(ditado.current?'Parar ditado':'Ditar',()=>void ditar(),!!ditado.current,busy)}{busy?botao('Cancelar',()=>{cancelar.current=true;cancelarMP4()},false,false,undefined,'telao-cancelar'):botao(real?'Fazer a foto de novo':'Criar a cena realista',()=>void criarReal(),true,!texto.trim(),undefined,'telao-criar-realista')}{real&&!busy&&botao('Variar (outra foto)',()=>{const v=semente+1;setSemente(v);void criarReal(v)})}</View>
   {real&&<><Text style={s.sub}>Moldura</Text><View style={s.linha}>{FUNDOS.map(f=><React.Fragment key={f}>{botao(NOME_FUNDO[f],()=>{setReal({...real,cena:{...real.cena,fundo:f}});setVideo(null)},real.cena.fundo===f,busy)}</React.Fragment>)}</View>
    <Text style={s.sub}>Movimento</Text><View style={s.linha}>{ANIMACOES.map(a=><React.Fragment key={a}>{botao(NOME_ANIMACAO[a],()=>{setReal({...real,cena:{...real.cena,animacao:a}});setVideo(null)},real.cena.animacao===a,busy)}</React.Fragment>)}</View>
    <Telao3D realista={real} altura={altura} pausado={pausado||busy} giroscopio={giro&&!busy} controllerRef={c} onError={e=>setStatus('3D indisponível: '+e)}/>
    <View style={s.linha}>{botao(pausado?'Continuar':'Pausar',()=>setPausado(v=>!v),pausado,busy)}{botao(giro?'Giroscópio: ligado':'Giroscópio: desligado',()=>setGiro(v=>!v),giro,busy)}</View>
    <Text style={s.sub}>Vídeo MP4 (vertical)</Text>
    <View style={s.linha}>{botao('HD 720p',()=>setLado(720),lado===720,busy)}{botao('Full HD 1080p',()=>setLado(1080),lado===1080,busy)}</View>
    {!busy&&botao('Exportar vídeo MP4',()=>void exportarReal(),false,false,undefined,'telao-exportar-realista')}
    {video&&<View style={s.linha}>{acoesPara(video.nome).map(a=><React.Fragment key={a}>{botao(rotuloDaAcao[a],()=>void sair(a),false,busy)}</React.Fragment>)}</View>}</>}
   <Text accessibilityLiveRegion="polite" style={s.status}>{status}</Text>
   <Text style={s.nota}>Tudo é feito no aparelho, sem internet: o Ilustrar faz uma foto realista do que você descreveu, a profundidade neural dá o volume e o app faz sair da moldura (tela de rede social genérica, celular ou telão).</Text>
  </>:<>
  <View style={s.linha}>{botao(ditado.current?'Parar ditado':'Ditar',()=>void ditar(),!!ditado.current,busy)}{botao('Entender a descrição',()=>entender(),false,busy||!texto.trim(),undefined,'telao-entender')}{!texto.trim()&&botao('Usar o exemplo',()=>{setTexto(EXEMPLO);entender(EXEMPLO)},false,busy)}</View>
  {desc&&<><Text style={s.sub}>Elementos e movimentos</Text>
   {desc.elementos.map(e=><View key={e.id} style={s.cartao}>
    <View style={s.linha}><TextInput value={e.nome} editable={!busy} onChangeText={t=>{if(t.trim())mudar(e.id,{nome:t})}} style={s.nome} accessibilityLabel={'Nome do elemento '+e.nome}/>{botao('Tirar',()=>tirar(e.id),false,busy,'Tirar '+e.nome)}</View>
    <Text style={s.nota}>{e.ancora?'Sai de: '+(desc.elementos.find(x=>x.id===e.ancora)?.nome??'')+' · ':''}{fotos[e.id]?'Foto da galeria em relevo 3D':e.forma==='fio'?'Fios moles (escorrem), montados no aparelho':e.forma==='modelo'?'Modelo 3D montado no aparelho':'Foto da IA (Ilustrar) em relevo 3D'}</Text>
    <View style={s.linha}>{MOVIMENTOS.map(m=><React.Fragment key={m}>{botao(NOME_MOVIMENTO[m],()=>mudar(e.id,{movimento:m}),e.movimento===m,busy)}</React.Fragment>)}</View>
    <View style={s.linha}>{botao('−',()=>mudar(e.id,{quantidade:Math.max(1,e.quantidade-1)}),false,busy||e.quantidade<=1,'Menos '+e.nome)}<Text style={s.texto}>Quantidade: {e.quantidade}</Text>{botao('+',()=>mudar(e.id,{quantidade:Math.min(30,e.quantidade+1)}),false,busy||e.quantidade>=30,'Mais '+e.nome)}
     {botao('Modelo 3D',()=>mudar(e.id,{forma:'modelo'}),e.forma==='modelo',busy,'Usar modelo 3D em '+e.nome)}{botao('Fios',()=>mudar(e.id,{forma:'fio'}),e.forma==='fio',busy,'Usar fios moles em '+e.nome)}{botao('Foto da IA',()=>mudar(e.id,{forma:'relevo'}),e.forma==='relevo',busy,'Desenhar '+e.nome+' com o Ilustrar')}
     {botao(fotos[e.id]?'Trocar foto':'Foto da galeria',()=>void foto(e),!!fotos[e.id],busy)}{fotos[e.id]&&botao('Tirar a foto',()=>{setFotos(f=>{const x={...f};delete x[e.id];return x});setPronto(null)},false,busy)}</View>
   </View>)}
   <View style={s.linha}><TextInput value={novo} onChangeText={setNovo} editable={!busy} placeholder="Acrescentar: ex. balões" placeholderTextColor="#7a8c96" style={[s.nome,{minWidth:160}]} accessibilityLabel="Novo elemento"/>{botao('Acrescentar',acrescentar,false,busy||!novo.trim())}</View>
   {busy?botao('Cancelar',()=>{cancelar.current=true;cancelarMP4()},false,false,undefined,'telao-cancelar'):botao(pronto?'Criar de novo':'Criar a cena 3D',()=>void criar(),true,false,undefined,'telao-criar-cena')}
   {pronto&&!busy&&botao('Variar (outros desenhos)',()=>{const v=variacao+1;setVariacao(v);void criar(v)})}
  </>}
  <Text accessibilityLiveRegion="polite" style={s.status}>{status}</Text>
  {pronto&&<>
   <Telao3D criado={pronto} altura={altura} pausado={pausado||busy} giroscopio={giro&&!busy} controllerRef={c} onReady={()=>{}} onError={e=>setStatus('3D indisponível: '+e)} onLaco={()=>void tocarSom()}/>
   <View style={s.linha}>{botao(pausado?'Continuar':'Pausar',()=>setPausado(v=>!v),pausado,busy)}{botao(som?'Som: ligado':'Som: desligado',()=>setSom(v=>!v),som,busy)}{botao(giro?'Giroscópio: ligado':'Giroscópio: desligado',()=>setGiro(v=>!v),giro,busy)}</View>
   <Text style={s.sub}>Vídeo MP4 (vertical)</Text>
   <View style={s.linha}>{botao('HD 720p',()=>setLado(720),lado===720,busy)}{botao('Full HD 1080p',()=>setLado(1080),lado===1080,busy)}</View>
   {!busy&&botao('Exportar vídeo MP4',()=>void exportar(),false,false,undefined,'telao-exportar')}
   {video&&<View style={s.linha}>{acoesPara(video.nome).map(a=><React.Fragment key={a}>{botao(rotuloDaAcao[a],()=>void sair(a),false,busy)}</React.Fragment>)}</View>}
   <Text style={s.sub}>Levar para</Text>
   <View style={s.linha}>{onAnimar&&botao('Animar (camada Telão 3D)',()=>levar(onAnimar),false,busy)}{onPDF&&botao('Criar meu PDF Animado',()=>levar(onPDF),false,busy)}</View>
  </>}
  <Text style={s.nota}>Tudo é feito no aparelho, sem internet. Cada coisa descrita vira um modelo 3D montado na hora (forma, cores, partes que se mexem); se preferir, "Foto da IA" desenha o elemento com o Ilustrar e a profundidade neural dá o volume. Os sons são sintetizados pelo app.</Text>
  </>}
 </ScrollView>;
}
const s=StyleSheet.create({raiz:{flex:1,backgroundColor:'#ffffff'},corpo:{padding:14,gap:10,paddingBottom:48},topo:{flexDirection:'row',alignItems:'center',gap:8},linha:{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'center'},
 titulo:{color:TINTA,fontSize:24,fontWeight:'800'},sub:{color:TINTA,fontSize:17,fontWeight:'700',marginTop:4},texto:{color:TINTA,fontSize:15},status:{color:VERDE,fontSize:15,fontWeight:'600'},nota:{color:TINTA,fontSize:13,opacity:.8},
 campo:{minHeight:88,borderWidth:2,borderColor:VERDE,borderRadius:14,padding:12,fontSize:17,color:TINTA,textAlignVertical:'top'},nome:{flexGrow:1,borderWidth:1,borderColor:'#9cc9cc',borderRadius:10,paddingHorizontal:10,paddingVertical:6,fontSize:16,color:TINTA,fontWeight:'700'},
 cartao:{borderWidth:1,borderColor:'#cfe6e8',borderRadius:14,padding:10,gap:6,backgroundColor:'#f6fbfc'},
 botao:{backgroundColor:'#eef7f8',paddingVertical:10,paddingHorizontal:12,borderRadius:14,borderWidth:1,borderColor:'#cfe6e8'},ativo:{backgroundColor:VERDE,borderColor:VERDE},txtBotao:{color:TINTA,fontSize:14,fontWeight:'600'}});
