// Painel "Narração da página" do Criar meu PDF Animado: escolhe Voz 1..42, gera a fala do texto da
// página no aparelho (vozesRapido, sem internet depois de instalado), mostra a forma de onda do WAV,
// deixa ouvir e anexa como áudio da página (nativePageMedia). A opção "Minha voz", ao lado das 42 vozes,
// grava a voz da própria pessoa (GravadorVoz) e anexa a gravação como a narração da página.
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {View,Text,TextInput,Pressable,ScrollView,StyleSheet} from 'react-native';
import {Directory,File,Paths} from 'expo-file-system';
import {createAudioPlayer,setAudioModeAsync,type AudioPlayer} from 'expo-audio';
import {estaInstalado,instalarRapido,origemConfigurada,abrirRapido,lerVozEscolhida,guardarVozEscolhida} from './vozesRapido';
import {listaVozes,rotuloVoz,nomeVoz} from './vozesRapidoLogica';
import {synthesizeNarration,waveformPeaks,parseWav16,narrationText,type NarrationEngine} from './pdfAnimadoNarration';
import {palette} from './ApprovedGlass';
import {avisar} from './studioNotifications';
import GravadorVoz from './GravadorVoz';
import {bytesDe} from './gravacoesArquivos';
import {MINHA_VOZ,ROTULO_MINHA_VOZ,relogio,type Gravacao} from './gravadorVoz';
export function Waveform({peaks,label}:{peaks:number[];label:string}){
 return <View accessible accessibilityLabel={label} style={s.wave}>{peaks.map((p,i)=><View key={i} style={[s.bar,{height:Math.max(2,Math.round(p*56))}]}/>)}</View>;
}
export default function PdfAnimadoNarrationPanel({page,count,initialText,busy,blocked,onAttach,inicialMinhaVoz=false}:{page:number;count:number;initialText:string;busy:boolean;blocked:string|null;onAttach:(pageIndex:number,voice:number,wav:Uint8Array)=>void;/** Abre já em "Minha voz" (escolhido na barra de narração da tela). */inicialMinhaVoz?:boolean}){
 const [text,setText]=useState(initialText),[voice,setVoice]=useState(1),[installed,setInstalled]=useState(false),[working,setWorking]=useState(false),[status,setStatus]=useState(''),[wav,setWav]=useState<{bytes:Uint8Array;page:number;voice:number}|null>(null);
 const [ownVoice,setOwnVoice]=useState(inicialMinhaVoz);
 const alive=useRef(true),player=useRef<AudioPlayer|null>(null);
 useEffect(()=>{alive.current=true;try{setInstalled(estaInstalado());setVoice(lerVozEscolhida())}catch{setInstalled(false)}return()=>{alive.current=false;player.current?.remove();player.current=null}},[]);
 useEffect(()=>{setText(initialText);setWav(null)},[page,initialText]);
 const peaks=useMemo(()=>{try{return wav?waveformPeaks(wav.bytes,56):[]}catch{return []}},[wav]);
 const duration=useMemo(()=>{try{return wav?parseWav16(wav.bytes).durationMs:0}catch{return 0}},[wav]);
 const pageOK=Number.isSafeInteger(page)&&page>=0&&page<count,off=busy||working||!!blocked||!pageOK;
 function choose(v:number){setOwnVoice(false);setVoice(v);setWav(null);try{guardarVozEscolhida(v)}catch{}}
 function chooseOwn(){player.current?.pause();setOwnVoice(true);setWav(null);setStatus('Grave a narração desta página com a sua voz.')}
 async function attachRecording(g:Gravacao){if(off)throw Error('Escolha uma página válida antes de anexar.');const bytes=await bytesDe(g);onAttach(page,MINHA_VOZ,bytes);if(alive.current)setStatus('Sua gravação "'+g.nome+'" ('+relogio(g.duracaoMs)+') é a narração da página '+(page+1)+'.');avisar({titulo:'Narração anexada',texto:ROTULO_MINHA_VOZ+' · '+g.nome+' · página '+(page+1)+'.',tipo:'sucesso'})}
 async function install(){setWorking(true);try{await instalarRapido(origemConfigurada(),(t,f)=>{if(alive.current)setStatus(t+' '+Math.round(f*100)+'%')});if(alive.current){setInstalled(estaInstalado());setStatus('Vozes instaladas no aparelho.')}}catch(e){if(alive.current)setStatus(String(e))}finally{if(alive.current)setWorking(false)}}
 async function generate(){setWorking(true);setWav(null);try{const t=narrationText(text),engine=await abrirRapido() as unknown as NarrationEngine,bytes=await synthesizeNarration(engine,t,voice,(i,n)=>{if(alive.current)setStatus('Gerando frase '+(i+1)+' de '+n+'…')},()=>alive.current);if(alive.current){setWav({bytes,page,voice});setStatus('Narração pronta: '+rotuloVoz(voice)+', página '+(page+1)+'. Ouça e anexe.');avisar({titulo:'Narração gerada',texto:rotuloVoz(voice)+', página '+(page+1)+'. Ouça e anexe.',tipo:'sucesso'})}}catch(e){if(alive.current)setStatus(String(e))}finally{if(alive.current)setWorking(false)}}
 async function listen(){if(!wav)return;try{const dir=new Directory(Paths.cache,'pdfanimado-narracao');if(!dir.exists)dir.create({idempotent:true});const f=new File(dir,'pagina-'+(wav.page+1)+'-voz-'+wav.voice+'.wav');f.create({overwrite:true});f.writeSync(wav.bytes);await setAudioModeAsync({playsInSilentMode:true});player.current?.remove();const p=createAudioPlayer(null);player.current=p;p.replace({uri:f.uri});p.play();setStatus('Tocando…')}catch(e){setStatus(String(e))}}
 function attach(){if(!wav)return;player.current?.pause();onAttach(wav.page,wav.voice,wav.bytes);setStatus('Narração anexada como áudio da página '+(wav.page+1)+'.');setWav(null)}
 const button=(label:string,fn:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={fn} style={[s.button,disabled&&{opacity:.4}]}><Text style={s.text}>{label}</Text></Pressable>;
 return <View style={s.root}><Text accessibilityRole="header" style={s.title}>Narração da página {pageOK?page+1:''}</Text>
  {blocked?<Text style={s.text}>{blocked}</Text>:<>
  <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}><Pressable accessibilityRole="button" accessibilityLabel={ROTULO_MINHA_VOZ} accessibilityState={{selected:ownVoice}} disabled={working} onPress={chooseOwn} style={[s.chip,s.chipOwn,ownVoice&&s.chipOn]}><Text style={[s.text,ownVoice&&{color:'#fff'}]}>🎙 {ROTULO_MINHA_VOZ}</Text></Pressable>{listaVozes().map(v=><Pressable key={v} accessibilityRole="button" accessibilityLabel={rotuloVoz(v)} accessibilityState={{selected:!ownVoice&&v===voice}} disabled={working} onPress={()=>choose(v)} style={[s.chip,!ownVoice&&v===voice&&s.chipOn]}><Text style={[s.text,!ownVoice&&v===voice&&{color:'#fff'}]}>{nomeVoz(v)}</Text></Pressable>)}</ScrollView>
  {ownVoice?<GravadorVoz titulo={'Minha voz · página '+(pageOK?page+1:'')} tituloSugerido={'Página '+(pageOK?page+1:'')} desligado={off} rotuloUsar={'Anexar à página '+(pageOK?page+1:'')} aoUsar={attachRecording} usarAoSalvar/>:<>
  {!installed&&<>{button(working?'Instalando…':'Instalar as 42 vozes no aparelho',()=>void install(),busy||working)}</>}
  <TextInput accessibilityLabel="Texto da página para narrar" multiline value={text} onChangeText={v=>{setText(v);setWav(null)}} placeholder="Cole ou escreva o texto desta página" maxLength={4000} style={[s.input,{minHeight:80,textAlignVertical:'top'}]}/>
  <Text style={s.text}>Voz escolhida: {rotuloVoz(voice)}</Text>
  {button(working?'Gerando…':'Gerar narração com '+rotuloVoz(voice),()=>void generate(),off||!installed||!text.trim())}
  {wav&&<><Waveform peaks={peaks} label={'Forma de onda da narração, '+(duration/1000).toFixed(1)+' segundos'}/><Text style={s.text}>{(duration/1000).toFixed(1)} s · {rotuloVoz(wav.voice)}</Text><View style={s.row}>{button('Ouvir',()=>void listen(),working)}{button('Anexar à página '+(wav.page+1),attach,off)}</View></>}
  </>}</>}
  {!!status&&<Text accessibilityLiveRegion="polite" style={s.text}>{status}</Text>}</View>;
}
const s=StyleSheet.create({root:{gap:8},title:{color:palette.ink,fontSize:18,fontWeight:'700'},text:{color:palette.ink,fontSize:13},input:{color:palette.ink,backgroundColor:'#fff',padding:9,borderRadius:12},button:{backgroundColor:'#d7edf4',borderColor:'#fff',borderWidth:1,padding:9,borderRadius:14},row:{flexDirection:'row',alignItems:'center',gap:5,flexWrap:'wrap'},chips:{flexDirection:'row',alignItems:'center',gap:5},chip:{minWidth:34,alignItems:'center',padding:7,borderRadius:12,backgroundColor:'#d7edf4'},chipOn:{backgroundColor:palette.active},chipOwn:{paddingHorizontal:10},wave:{flexDirection:'row',alignItems:'center',height:60,gap:1,padding:2,backgroundColor:'#fff',borderRadius:10},bar:{flex:1,backgroundColor:'#008b93',borderRadius:1}});
