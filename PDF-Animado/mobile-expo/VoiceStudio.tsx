import React,{useEffect,useRef,useState} from 'react';
import {SafeAreaView,ScrollView,View,Text,TextInput,Pressable,StyleSheet,Keyboard} from 'react-native';
import {BottomNavigation} from './ApprovedGlass';
import {estiloFundo,estiloVidro,TopoPMI} from './pmi/kit';
import type {StudioRoute} from './studioNavigation';
import {useAudioPlayer,useAudioPlayerStatus} from 'expo-audio';
import Slider from '@react-native-community/slider';
import {boundedPlaybackTime,playbackTimeLabel} from './playbackControls';
import {validateVoiceReferences,type VoiceReference} from './voiceReferences';
import {estaInstalado,instalarRapido,origemConfigurada,lerVozEscolhida,guardarVozEscolhida,lerEmVozAlta,ouvirAmostra,type Leitura} from './vozesRapido';
import {listaVozes,rotuloVoz} from './vozesRapidoLogica';
import {retirarPedido} from './studioHandoff';
import {avisar} from './studioNotifications';
const refs=validateVoiceReferences(require('./assets/approved_voices/catalog.json'));
const assets:Record<number,number>={
 1:require('./assets/approved_voices/voz-1.mp3'),
 2:require('./assets/approved_voices/voz-2.mp3'),
 3:require('./assets/approved_voices/voz-3.mp3'),
 4:require('./assets/approved_voices/voz-4.mp3'),
 5:require('./assets/approved_voices/voz-5.mp3'),
 6:require('./assets/approved_voices/voz-6.mp3'),
 7:require('./assets/approved_voices/voz-7.mp3'),
 8:require('./assets/approved_voices/voz-8.mp3'),
 9:require('./assets/approved_voices/voz-9.mp3'),
 10:require('./assets/approved_voices/voz-10.mp3'),
 11:require('./assets/approved_voices/voz-11.mp3'),
 12:require('./assets/approved_voices/voz-12.mp3'),
 13:require('./assets/approved_voices/voz-13.mp3'),
 14:require('./assets/approved_voices/voz-14.mp3'),
 15:require('./assets/approved_voices/voz-15.mp3'),
 19:require('./assets/approved_voices/voz-19.mp3'),
};
export default function VoiceStudio({onBack,onNavigate}:{onBack:()=>void;onNavigate?:(r:StudioRoute)=>void}){
 const player=useAudioPlayer(null),status=useAudioPlayerStatus(player);
 const [rate,setRate]=useState(1);
 const [selected,setSelected]=useState<number|null>(null),[message,setMessage]=useState('Ouça as gravações originais disponíveis neste aparelho.');
 // Vozes do aparelho (Rápido, 42 vozes pt-BR): instalar, escolher, ouvir amostra e ler textos do usuário.
 const [instalada,setInstalada]=useState(()=>estaInstalado()),[instalando,setInstalando]=useState(false);
 const [voz,setVoz]=useState(()=>lerVozEscolhida()),[texto,setTexto]=useState(''),[lendo,setLendo]=useState(false);
 const [estado,setEstado]=useState(()=>estaInstalado()?'Vozes instaladas neste aparelho. Funcionam sem internet.':'Instale as 42 vozes uma vez (cerca de 270 MB); depois funcionam sem internet.');
 const leitura=useRef<Leitura|null>(null),vivo=useRef(true);
 useEffect(()=>()=>{vivo.current=false;leitura.current?.parar()},[]);
 // Texto pedido no campo do Estúdio ("Narrar ...") vai para a caixa de leitura em voz alta.
 useEffect(()=>{const pedido=retirarPedido('voices');if(pedido){setTexto(pedido.slice(0,20000));setEstado('Texto do Estúdio pronto para ler em voz alta.')}},[]);
 function pararLeitura(){leitura.current?.parar();leitura.current=null;setLendo(false)}
 async function instalar(){if(instalando)return;setInstalando(true);try{await instalarRapido(origemConfigurada(),(t,f)=>{if(vivo.current)setEstado(t+' '+Math.round(f*100)+'%')});if(vivo.current){setInstalada(estaInstalado());setEstado('Vozes instaladas neste aparelho. Funcionam sem internet.');avisar({titulo:'Vozes instaladas',texto:'As 42 vozes funcionam sem internet neste aparelho.',tipo:'sucesso'})}}catch(e){if(vivo.current)setEstado(e instanceof Error?e.message:'Não foi possível instalar as vozes.')}finally{if(vivo.current)setInstalando(false)}}
 function escolher(n:number){setVoz(n);try{guardarVozEscolhida(n)}catch{}setEstado(rotuloVoz(n)+' escolhida.')}
 function tocar(l:Leitura,fimMsg:string){player.pause();pararLeitura();leitura.current=l;setLendo(true);l.fim.then(()=>{if(vivo.current&&leitura.current===l)setEstado(fimMsg)}).catch(e=>{if(vivo.current)setEstado(e instanceof Error?e.message:'Não foi possível gerar a voz.')}).finally(()=>{if(vivo.current&&leitura.current===l){leitura.current=null;setLendo(false)}})}
 const aoEstado=(m:string)=>{if(vivo.current)setEstado(rotuloVoz(voz)+' · '+m)};
 function amostra(){Keyboard.dismiss();try{tocar(ouvirAmostra(voz,aoEstado),rotuloVoz(voz)+' · amostra terminada.')}catch(e){setEstado(e instanceof Error?e.message:'Voz inválida.')}}
 function lerTexto(){Keyboard.dismiss();if(!texto.trim()){setEstado('Digite ou cole um texto para ouvir.');return}try{tocar(lerEmVozAlta(texto,voz,{velocidade:rate,aoEstado}),rotuloVoz(voz)+' · leitura terminada.')}catch(e){setEstado(e instanceof Error?e.message:'Voz inválida.')}}
 function select(row:VoiceReference){try{pararLeitura();player.pause();player.replace(assets[row.number]);setSelected(row.number);player.setPlaybackRate(rate);player.play();setMessage(row.label+' · gravação original');}catch(e){setMessage(e instanceof Error?e.message:'Não foi possível reproduzir a gravação.');}}
 const button=(label:string,action:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} style={[s.button,disabled&&{opacity:.4}]} onPress={action}><Text style={s.white}>{label}</Text></Pressable>;
 return <View style={s.root}><SafeAreaView style={{flex:1}}><ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
 <TopoPMI onVoltar={()=>{pararLeitura();player.pause();onBack()}}/><Text style={s.title}>Vozes</Text>
 <Text style={s.white}>Vozes do aparelho · 42 vozes em português do Brasil</Text>
 <Text accessibilityLiveRegion="polite" style={s.muted}>{estado}</Text>
 {!instalada&&button(instalando?'Instalando…':'Instalar vozes',()=>void instalar(),instalando)}
 <ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={s.row} accessibilityLabel="Escolher voz">{listaVozes().map(n=><Pressable key={n} accessibilityRole="button" accessibilityLabel={'Escolher '+rotuloVoz(n)} accessibilityState={{selected:voz===n}} onPress={()=>escolher(n)} style={[s.card,voz===n&&s.selected]}><Text style={s.white}>{rotuloVoz(n)}</Text></Pressable>)}</ScrollView>
 <View style={s.row}>{button('Ouvir amostra',amostra,!instalada||lendo)}{button('Parar',pararLeitura,!lendo)}</View>
 <TextInput testID="vozes-texto" accessibilityLabel="Texto para ler em voz alta" multiline placeholder="Digite ou cole o texto para ouvir…" placeholderTextColor="#c0cddd" value={texto} onChangeText={setTexto} maxLength={20000} style={[s.card,s.white,{minHeight:110,textAlignVertical:'top'}]}/>
 {button(lendo?'Lendo…':'Ler em voz alta com '+rotuloVoz(voz),lerTexto,!instalada||lendo)}
 <Text style={s.white}>Gravações originais preservadas · reprodução local</Text>
 <Text style={s.muted}>16 entradas, 15 gravações distintas. A narração aprovada do livro continua usando as gravações prontas.</Text>
 <Text accessibilityLiveRegion="polite" style={s.white}>{message}</Text>
 <View style={s.row}>{button(status.playing?'Pausar':'Continuar',()=>{if(status.playing)player.pause();else player.play()},selected===null)}{button('Recomeçar',()=>{void player.seekTo(0);player.play()},selected===null)}</View>
 <Text style={s.white}>{playbackTimeLabel(status.currentTime)} / {playbackTimeLabel(status.duration)}</Text><Slider accessibilityLabel="Posição da gravação" minimumValue={0} maximumValue={status.duration>0?status.duration:1} value={boundedPlaybackTime(status.currentTime,status.duration)} disabled={selected===null||!status.duration} onSlidingComplete={n=>void player.seekTo(boundedPlaybackTime(n,status.duration))}/><View style={s.row}>{[.75,1,1.25,1.5].map(n=><React.Fragment key={n}>{button(n+'×'+(n===rate?' selecionado':''),()=>{player.setPlaybackRate(n);setRate(n)},selected===null)}</React.Fragment>)}</View>
 {refs.map(row=><Pressable key={row.number} accessibilityRole="button" accessibilityLabel={'Ouvir '+row.label} accessibilityState={{selected:selected===row.number}} onPress={()=>select(row)} style={[s.card,selected===row.number&&s.selected]}><Text style={s.white}>{row.label}</Text><Text style={s.muted}>{row.label==='Frederico'?'Narrador original da obra · referência 17':'Referência original '+row.number}</Text></Pressable>)}
 </ScrollView>{onNavigate&&<BottomNavigation active="voices" onNavigate={onNavigate}/>}</SafeAreaView></View>
}
const s=StyleSheet.create({root:{flex:1,...estiloFundo},body:{padding:20,gap:12},title:{fontSize:30,color:'#007c83',fontWeight:'700'},white:{color:'#082438',fontSize:16},muted:{color:'#3d5566',fontSize:14},button:{...estiloVidro,padding:12,borderRadius:18},row:{flexDirection:'row',gap:10},card:{padding:14,borderRadius:18,backgroundColor:'rgba(255,255,255,0.8)',gap:4,borderWidth:1,borderColor:'#ffffff'},selected:{borderColor:'#33d6ba'}});
