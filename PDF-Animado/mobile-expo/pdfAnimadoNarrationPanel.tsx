// Painel "Narração da página" do Criar meu PDF Animado: escolhe Voz 1..42, gera a fala do texto da
// página no aparelho (vozesRapido, sem internet depois de instalado), mostra a forma de onda do WAV,
// deixa ouvir e anexa como áudio da página (nativePageMedia). A opção "Minha voz", ao lado das 42 vozes,
// grava a voz da própria pessoa (GravadorVoz) e anexa a gravação como a narração da página.
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {View} from 'react-native';
import {Directory,File,Paths} from 'expo-file-system';
import {createAudioPlayer,setAudioModeAsync,type AudioPlayer} from 'expo-audio';
import {estaInstalado,instalarRapido,origemConfigurada,abrirRapido,lerVozEscolhida,guardarVozEscolhida} from './vozesRapido';
import {listaVozes,rotuloVoz,nomeVoz} from './vozesRapidoLogica';
import {synthesizeNarration,waveformPeaks,parseWav16,narrationText,type NarrationEngine} from './pdfAnimadoNarration';
import {Botao,Grade,Onda,usePmi,type NomeIcone} from './pmi/kit';
import {Bloco,Campo,CampoAbrir,Fila,Folha,ItemFolha,Opcao,Texto} from './pmi/telaPdf3d';
import {avisar} from './studioNotifications';
import GravadorVoz from './GravadorVoz';
import {bytesDe} from './gravacoesArquivos';
import {MINHA_VOZ,ROTULO_MINHA_VOZ,relogio,type Gravacao} from './gravadorVoz';
export default function PdfAnimadoNarrationPanel({page,count,initialText,busy,blocked,onAttach,inicialMinhaVoz=false}:{page:number;count:number;initialText:string;busy:boolean;blocked:string|null;onAttach:(pageIndex:number,voice:number,wav:Uint8Array)=>void;/** Abre já em "Minha voz" (escolhido na barra de narração da tela). */inicialMinhaVoz?:boolean}){
 const m=usePmi(),[text,setText]=useState(initialText),[voice,setVoice]=useState(1),[installed,setInstalled]=useState(false),[working,setWorking]=useState(false),[status,setStatus]=useState(''),[wav,setWav]=useState<{bytes:Uint8Array;page:number;voice:number}|null>(null);
 const [ownVoice,setOwnVoice]=useState(inicialMinhaVoz),[listaAberta,setListaAberta]=useState(false);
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
 const button=(label:string,fn:()=>void,disabled=false,icone?:NomeIcone,teal=false)=><Botao rotulo={label} icone={icone} teal={teal} desligado={disabled} onPress={fn}/>;
 return <Bloco titulo={'Narração da página '+(pageOK?page+1:'')}>
  {blocked?<Texto>{blocked}</Texto>:<>
  <Fila><Opcao rotulo={ROTULO_MINHA_VOZ} ligado={ownVoice} desligado={working} onPress={chooseOwn}/><Opcao rotulo={nomeVoz(voice)} nome={rotuloVoz(voice)} ligado={!ownVoice} desligado={working} onPress={()=>choose(voice)}/><CampoAbrir texto="Trocar voz" nome="Trocar a voz da narração" desligado={working} onPress={()=>setListaAberta(true)} style={{minWidth:m.d(140)}}/></Fila>
  <Folha aberta={listaAberta} titulo="Escolher voz" nomeFechar="Fechar vozes" onFechar={()=>setListaAberta(false)}>{listaVozes().map(v=><ItemFolha key={v} icone="onda" rotulo={rotuloVoz(v)} ligado={!ownVoice&&v===voice} onPress={()=>{setListaAberta(false);choose(v)}}/>)}</Folha>
  {ownVoice?<GravadorVoz titulo={'Minha voz · página '+(pageOK?page+1:'')} tituloSugerido={'Página '+(pageOK?page+1:'')} desligado={off} rotuloUsar={'Anexar à página '+(pageOK?page+1:'')} aoUsar={attachRecording} usarAoSalvar/>:<>
  {!installed&&button(working?'Instalando…':'Instalar as 42 vozes no aparelho',()=>void install(),busy||working,'pasta')}
  <Campo accessibilityLabel="Texto da página para narrar" multiline value={text} onChangeText={v=>{setText(v);setWav(null)}} placeholder="Cole ou escreva o texto desta página" maxLength={4000} style={{minHeight:m.d(90),textAlignVertical:'top'}}/>
  <Texto>Voz escolhida: {rotuloVoz(voice)}</Texto>
  {button(working?'Gerando…':'Gerar narração com '+rotuloVoz(voice),()=>void generate(),off||!installed||!text.trim(),'onda',true)}
  {wav&&<><View accessible accessibilityLabel={'Forma de onda da narração, '+(duration/1000).toFixed(1)+' segundos'}><Onda picos={peaks} altura={44}/></View><Texto>{(duration/1000).toFixed(1).replace('.',',')} s · {rotuloVoz(wav.voice)}</Texto><Grade cols={2}>{button('Ouvir',()=>void listen(),working,'tocar')}{button('Anexar à página '+(wav.page+1),attach,off,'certo')}</Grade></>}
  </>}</>}
  {!!status&&<Texto aoVivo>{status}</Texto>}</Bloco>;
}
