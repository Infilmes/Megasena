// Gravador da própria voz, reutilizado no Narrar, na narração do Criar meu PDF Animado e no Animar.
// Gravar, pausar, continuar, parar, ouvir, regravar (descarta a tomada) e salvar com nome no aparelho.
// Usa a gravação nativa do expo-audio (AVAudioRecorder no iPhone, MediaRecorder no Android).
import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TextInput,Pressable,StyleSheet,Alert,Linking} from 'react-native';
import {File} from 'expo-file-system';
import {useAudioRecorder,useAudioRecorderState,requestRecordingPermissionsAsync,setAudioModeAsync,createAudioPlayer,type AudioPlayer} from 'expo-audio';
import {PRESET_GRAVACAO,LIMITE_GRAVACAO_MS,proximaFase,podeFazer,dicaDaFase,nomeGravacao,relogio,nivelDoMedidor,conferirGravacao,descricaoGravacao,type FaseGravador,type AcaoGravador,type Gravacao} from './gravadorVoz';
import {avisar} from './studioNotifications';
import {listarGravacoes,salvarGravacao,apagarGravacao,uriDe,descartarTemporario} from './gravacoesArquivos';

const erro=(e:unknown,padrao:string)=>e instanceof Error&&e.message?e.message:padrao;

export type GravadorVozProps={
 /** Texto do título do bloco. */
 titulo?:string;
 /** Começo do nome sugerido (ex.: "Página 3"). */
 tituloSugerido?:string;
 desligado?:boolean;
 /** Rótulo do botão que usa uma gravação salva na tela (ex.: "Anexar à página 3"). */
 rotuloUsar?:string;
 aoUsar?:(g:Gravacao)=>void|Promise<void>;
 /** Ao salvar, já usa a gravação na tela. */
 usarAoSalvar?:boolean;
 /** Avisa a tela quando o microfone está ocupado (para parar ditado e outras falas). */
 aoOcupar?:(ocupado:boolean)=>void;
};

export default function GravadorVoz({titulo='Gravar minha voz',tituloSugerido='',desligado=false,rotuloUsar,aoUsar,usarAoSalvar=false,aoOcupar}:GravadorVozProps){
 const recorder=useAudioRecorder(PRESET_GRAVACAO),estado=useAudioRecorderState(recorder,200);
 const [fase,setFase]=useState<FaseGravador>('pronto'),[status,setStatus]=useState(dicaDaFase('pronto'));
 const [tomada,setTomada]=useState<{uri:string;duracaoMs:number}|null>(null),[nome,setNome]=useState(''),[sugerido,setSugerido]=useState('');
 const [lista,setLista]=useState<Gravacao[]>(()=>listarGravacoes()),[tocandoSalva,setTocandoSalva]=useState<string|null>(null),[trabalhando,setTrabalhando]=useState(false);
 const vivo=useRef(true),player=useRef<AudioPlayer|null>(null),faseAtual=useRef(fase),tomadaAtual=useRef(tomada);
 faseAtual.current=fase;tomadaAtual.current=tomada;
 const msg=(m:string)=>{if(vivo.current)setStatus(m)};
 const ir=(a:AcaoGravador)=>{const n=proximaFase(faseAtual.current,a);faseAtual.current=n;setFase(n);return n};

 useEffect(()=>{vivo.current=true;return()=>{vivo.current=false;player.current?.remove();player.current=null;
  if(faseAtual.current==='gravando'||faseAtual.current==='pausado'){void recorder.stop().catch(()=>{}).finally(()=>descartarTemporario(recorder.uri))}else descartarTemporario(tomadaAtual.current?.uri);
  void setAudioModeAsync({allowsRecording:false,playsInSilentMode:true}).catch(()=>{})}},[]);
 useEffect(()=>{aoOcupar?.(fase==='gravando'||fase==='pausado')},[fase]);
 // Limite de 30 minutos por gravação: para sozinho.
 useEffect(()=>{if(fase==='gravando'&&estado.durationMillis>=LIMITE_GRAVACAO_MS)void parar()},[estado.durationMillis,fase]);

 function pararPlayer(){player.current?.pause();setTocandoSalva(null);if(faseAtual.current==='tocando')ir('pararOuvir')}
 async function tocar(uri:string,aoTerminar:()=>void){
  await setAudioModeAsync({allowsRecording:false,playsInSilentMode:true});
  if(!player.current)player.current=createAudioPlayer(null);const p=player.current;p.replace({uri});p.play();
  const sub=p.addListener('playbackStatusUpdate',s=>{if(s.didJustFinish){sub.remove();if(vivo.current)aoTerminar()}});
 }

 async function gravar(){
  if(!podeFazer(faseAtual.current,'gravar')||desligado)return;pararPlayer();setTrabalhando(true);
  try{
   const perm=await requestRecordingPermissionsAsync();
   if(!perm.granted){msg('O PDF Animado precisa do microfone para gravar sua voz. Libere em Ajustes > PDF Animado > Microfone.');if(!perm.canAskAgain)Alert.alert('Microfone bloqueado','Libere o microfone para o PDF Animado nos Ajustes do aparelho.',[{text:'Agora não',style:'cancel'},{text:'Abrir Ajustes',onPress:()=>void Linking.openSettings()}]);return}
   await setAudioModeAsync({allowsRecording:true,playsInSilentMode:true});
   await recorder.prepareToRecordAsync();recorder.record();
   setSugerido(nomeGravacao(new Date(),tituloSugerido));ir('gravar');msg(dicaDaFase('gravando'));
  }catch(e){msg(erro(e,'Não foi possível começar a gravar.'));void setAudioModeAsync({allowsRecording:false,playsInSilentMode:true}).catch(()=>{})}
  finally{if(vivo.current)setTrabalhando(false)}
 }
 function pausar(){if(!podeFazer(faseAtual.current,'pausar'))return;try{recorder.pause();ir('pausar');msg(dicaDaFase('pausado'))}catch(e){msg(erro(e,'Não foi possível pausar.'))}}
 function continuar(){if(!podeFazer(faseAtual.current,'continuar'))return;try{recorder.record();ir('continuar');msg(dicaDaFase('gravando'))}catch(e){msg(erro(e,'Não foi possível continuar.'))}}
 async function parar(){
  if(!podeFazer(faseAtual.current,'parar'))return;setTrabalhando(true);
  try{
   await recorder.stop();const uri=recorder.uri;await setAudioModeAsync({allowsRecording:false,playsInSilentMode:true}).catch(()=>{});
   if(!uri){faseAtual.current='pronto';setFase('pronto');msg('A gravação não gerou arquivo. Tente de novo.');return}
   const info=conferirGravacao(await new File(uri).bytes());
   ir('parar');setTomada({uri,duracaoMs:info.duracaoMs});msg('Gravado: '+relogio(info.duracaoMs)+'. '+dicaDaFase('gravado'));
  }catch(e){descartarTemporario(recorder.uri);faseAtual.current='pronto';setFase('pronto');setTomada(null);msg(erro(e,'Não foi possível terminar a gravação.'))}
  finally{if(vivo.current)setTrabalhando(false)}
 }
 async function ouvir(){
  const t=tomadaAtual.current;if(!t)return;
  if(faseAtual.current==='tocando'){pararPlayer();return}
  try{setTocandoSalva(null);await tocar(t.uri,()=>{if(faseAtual.current==='tocando')ir('pararOuvir');msg(dicaDaFase('gravado'))});ir('ouvir');msg(dicaDaFase('tocando'))}catch(e){msg(erro(e,'Não foi possível tocar.'))}
 }
 async function regravar(){
  if(!podeFazer(faseAtual.current,'regravar'))return;player.current?.pause();
  if(faseAtual.current==='pausado'){try{await recorder.stop()}catch{}descartarTemporario(recorder.uri)}
  descartarTemporario(tomadaAtual.current?.uri);setTomada(null);faseAtual.current='pronto';setFase('pronto');msg('Gravação descartada. '+dicaDaFase('pronto'));
 }
 async function salvar(){
  const t=tomadaAtual.current;if(!t||!podeFazer(faseAtual.current,'salvar'))return;player.current?.pause();setTrabalhando(true);
  try{
   const g=await salvarGravacao(t.uri,nome,sugerido);avisar({titulo:'Gravação de voz salva',texto:g.nome+' ('+relogio(g.duracaoMs)+')',tipo:'sucesso'});if(!vivo.current)return;
   setTomada(null);setNome('');ir('salvar');setLista(listarGravacoes());msg('Salva: '+g.nome+' ('+relogio(g.duracaoMs)+').');
   if(usarAoSalvar&&aoUsar)await aoUsar(g);
  }catch(e){msg(erro(e,'Não foi possível salvar a gravação.'))}
  finally{if(vivo.current)setTrabalhando(false)}
 }
 async function ouvirSalva(g:Gravacao){
  if(tocandoSalva===g.id){pararPlayer();return}
  if(faseAtual.current==='gravando'||faseAtual.current==='pausado')return;
  try{if(faseAtual.current==='tocando')ir('pararOuvir');await tocar(uriDe(g),()=>setTocandoSalva(t=>t===g.id?null:t));setTocandoSalva(g.id)}catch(e){msg(erro(e,'Não foi possível tocar.'))}
 }
 function apagar(g:Gravacao){
  Alert.alert('Apagar gravação?','"'+g.nome+'" será apagada deste aparelho. Não dá para desfazer.',[{text:'Cancelar',style:'cancel'},{text:'Apagar',style:'destructive',onPress:()=>{try{if(tocandoSalva===g.id)pararPlayer();apagarGravacao(g);setLista(listarGravacoes());msg('Gravação apagada.')}catch(e){msg(erro(e,'Não foi possível apagar.'))}}}]);
 }
 async function usar(g:Gravacao){if(!aoUsar)return;pararPlayer();setTrabalhando(true);try{await aoUsar(g)}catch(e){msg(erro(e,'Não foi possível usar a gravação.'))}finally{if(vivo.current)setTrabalhando(false)}}

 const gravando=fase==='gravando',pausado=fase==='pausado',ocupadoMic=gravando||pausado,tempo=ocupadoMic?estado.durationMillis:(tomada?.duracaoMs??0);
 const nivel=gravando?nivelDoMedidor(estado.metering):0;
 const botao=(rotulo:string,icone:string,fn:()=>void,off=false,tipo:'normal'|'gravar'|'principal'='normal')=><Pressable key={rotulo} accessibilityRole="button" accessibilityLabel={rotulo} disabled={off||trabalhando} onPress={fn} style={({pressed})=>[s.botao,tipo==='gravar'&&s.botaoGravar,tipo==='principal'&&s.botaoPrincipal,(off||trabalhando)&&{opacity:.4},pressed&&{opacity:.7}]}><Text style={[s.icone,tipo!=='normal'&&{color:'#fff'}]}>{icone}</Text><Text style={[s.rotulo,tipo!=='normal'&&{color:'#fff'}]}>{rotulo}</Text></Pressable>;

 return <View style={s.raiz}>
  <Text accessibilityRole="header" style={s.titulo}>{titulo}</Text>
  <View style={s.painel}>
   <View style={s.linha}><View style={[s.luz,gravando&&s.luzOn,pausado&&s.luzPausa]}/><Text accessibilityLabel={'Tempo '+relogio(tempo)} style={s.relogio}>{relogio(tempo)}</Text><Text style={s.miudo}>{gravando?'gravando':pausado?'pausado':tomada?'pronto para ouvir':''}</Text></View>
   <View style={s.medidor} accessibilityLabel={'Nível do microfone '+Math.round(nivel*100)+'%'}><View style={[s.medidorCheio,{width:Math.round(nivel*100)+'%'}]}/></View>
   <View style={s.linha}>
    {fase==='pronto'&&botao('Gravar','●',()=>void gravar(),desligado,'gravar')}
    {gravando&&botao('Pausar','❚❚',pausar)}
    {pausado&&botao('Continuar','●',continuar,false,'gravar')}
    {ocupadoMic&&botao('Parar','■',()=>void parar())}
    {(fase==='gravado'||fase==='tocando')&&botao(fase==='tocando'?'Parar de ouvir':'Ouvir','▶',()=>void ouvir())}
    {(fase==='gravado'||fase==='tocando'||pausado)&&botao('Regravar','↺',()=>void regravar())}
   </View>
   {(fase==='gravado'||fase==='tocando')&&<>
    <TextInput accessibilityLabel="Nome da gravação" value={nome} onChangeText={setNome} placeholder={sugerido} placeholderTextColor="#7b8a94" maxLength={80} style={s.caixa}/>
    <View style={s.linha}>{botao(usarAoSalvar&&rotuloUsar?'Salvar e '+rotuloUsar.charAt(0).toLowerCase()+rotuloUsar.slice(1):'Salvar','✓',()=>void salvar(),false,'principal')}</View>
   </>}
   <Text accessibilityLiveRegion="polite" style={s.texto}>{status}</Text>
  </View>
  {lista.length>0&&<View style={s.lista}><Text style={s.subtitulo}>Minhas gravações</Text>
   {lista.slice(0,20).map(g=><View key={g.id} style={s.item}><Text style={s.textoForte} numberOfLines={2}>{g.nome}</Text><Text style={s.miudo}>{descricaoGravacao(g)}</Text>
    <View style={s.linha}>{botao(tocandoSalva===g.id?'Parar':'Ouvir',tocandoSalva===g.id?'■':'▶',()=>void ouvirSalva(g),ocupadoMic)}{aoUsar&&rotuloUsar&&botao(rotuloUsar,'＋',()=>void usar(g),ocupadoMic||desligado,'principal')}{botao('Apagar','✕',()=>apagar(g),ocupadoMic)}</View></View>)}
  </View>}
 </View>;
}
const s=StyleSheet.create({
 raiz:{gap:8},titulo:{color:'#0b1f2e',fontSize:17,fontWeight:'800'},subtitulo:{color:'#0b1f2e',fontSize:15,fontWeight:'700'},
 painel:{backgroundColor:'#ffffff',borderWidth:1,borderColor:'#dde5ea',borderRadius:16,padding:12,gap:10},
 linha:{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'},
 luz:{width:12,height:12,borderRadius:6,backgroundColor:'#c9d3d9'},luzOn:{backgroundColor:'#d93025'},luzPausa:{backgroundColor:'#f2a900'},
 relogio:{fontSize:30,fontWeight:'300',color:'#0b1f2e',fontVariant:['tabular-nums']},
 medidor:{height:6,borderRadius:3,backgroundColor:'#eef2f4',overflow:'hidden'},medidorCheio:{height:6,backgroundColor:'#1aa260'},
 botao:{flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'#f5f7f8',borderWidth:1,borderColor:'#dde5ea',paddingVertical:10,paddingHorizontal:14,borderRadius:12,minHeight:44},
 botaoGravar:{backgroundColor:'#d93025',borderColor:'#d93025'},botaoPrincipal:{backgroundColor:'#007c83',borderColor:'#007c83'},
 icone:{fontSize:15,color:'#0b1f2e'},rotulo:{fontSize:15,color:'#0b1f2e',fontWeight:'600'},
 caixa:{borderWidth:1,borderColor:'#dde5ea',borderRadius:12,paddingVertical:9,paddingHorizontal:12,fontSize:15,color:'#0b1f2e',backgroundColor:'#fff'},
 texto:{color:'#33444f',fontSize:14},textoForte:{color:'#0b1f2e',fontSize:15,fontWeight:'700'},miudo:{color:'#5f6f79',fontSize:13},
 lista:{gap:8},item:{backgroundColor:'#ffffff',borderWidth:1,borderColor:'#dde5ea',borderRadius:14,padding:10,gap:6},
});
