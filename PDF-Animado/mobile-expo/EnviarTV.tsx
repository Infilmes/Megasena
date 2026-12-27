// Janela "Enviar para a TV" do Reprodutor no Android: procura Smart TVs na Wi-Fi (DLNA), envia o item
// aberto e controla na TV (pausar, continuar, voltar/avançar 10 s, parar). Sem Google Cast e sem internet.
// Se a TV não aparecer, o botão "Espelhar a tela" abre o Transmitir/espelhamento do próprio Android.
import React,{useEffect,useRef,useState} from 'react';
import {Modal,SafeAreaView,ScrollView,View,Text,Pressable,StyleSheet,ActivityIndicator} from 'react-native';
import {palette} from './ApprovedGlass';
import {transmissor,tvDisponivel} from './tvNativo';
import {mimeDoArquivo,type TV} from './tvDlna';

export type ItemTV={uri:string;name:string;kind:'audio'|'video';durationMs?:number};

export default function EnviarTV({visible,item,inicioMs,onClose,onEnviado,onEspelhar}:{visible:boolean;item:ItemTV|undefined;inicioMs:number;onClose:()=>void;onEnviado:()=>void;onEspelhar:()=>void}){
 const [tvs,setTvs]=useState<TV[]>([]),[procurando,setProcurando]=useState(false),[ocupado,setOcupado]=useState(false),[status,setStatus]=useState(''),[naTv,setNaTv]=useState<TV|null>(null),[pausado,setPausado]=useState(false);
 const pos=useRef(0);
 async function procurar(){if(procurando)return;setProcurando(true);setStatus('Procurando TVs na rede Wi-Fi…');try{const l=await transmissor().procurar(3000);setTvs(l);setStatus(l.length?l.length+(l.length>1?' TVs encontradas.':' TV encontrada.')+' Toque na TV.':'Nenhuma TV respondeu. Ligue a TV, deixe na mesma Wi-Fi e procure de novo, ou use "Espelhar a tela".')}catch(e){setStatus(e instanceof Error?e.message:String(e))}finally{setProcurando(false)}}
 useEffect(()=>{if(visible&&tvDisponivel()&&!naTv)void procurar();if(visible&&!tvDisponivel())setStatus('Enviar para a TV precisa do app instalado (montagem Android).')},[visible]);
 async function enviar(tv:TV){if(!item||ocupado)return;setOcupado(true);setStatus('Enviando "'+item.name+'" para '+tv.nome+'…');
  try{onEnviado();await transmissor().transmitir(tv,item.uri,mimeDoArquivo(item.name,item.kind),item.name,item.durationMs);setNaTv(tv);setPausado(false);pos.current=0;
   if(inicioMs>2000){try{await transmissor().irPara(inicioMs);pos.current=inicioMs}catch{/* algumas TVs só aceitam ir para depois de carregar */}}
   setStatus('Tocando na TV: '+tv.nome+'.')}
  catch(e){setStatus(e instanceof Error?e.message:String(e))}finally{setOcupado(false)}}
 async function comando(f:()=>Promise<unknown>,ok:string){if(ocupado)return;setOcupado(true);try{await f();setStatus(ok)}catch(e){setStatus(e instanceof Error?e.message:String(e))}finally{setOcupado(false)}}
 async function pular(ms:number){await comando(async()=>{const t=transmissor();let atual=pos.current;try{atual=(await t.posicao()).tempoMs}catch{}const alvo=Math.max(0,atual+ms);await t.irPara(alvo);pos.current=alvo},(ms>0?'Avançou':'Voltou')+' 10 s na TV.')}
 const b=(rotulo:string,fn:()=>void,desligado=false,destaque=false,id?:string)=><Pressable testID={id} accessibilityRole="button" accessibilityLabel={rotulo} disabled={desligado} onPress={fn} style={[s.botao,destaque&&s.destaque,desligado&&{opacity:.4}]}><Text style={[s.texto,destaque&&{color:'#fff',fontWeight:'700'}]}>{rotulo}</Text></Pressable>;
 return <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
  <View style={s.fundo}><SafeAreaView style={s.folha}><ScrollView contentContainerStyle={{gap:10,padding:16}}>
   <View style={s.linha}><Text style={s.titulo}>Enviar para a TV</Text>{b('Fechar',onClose,false,false,'tv-fechar')}</View>
   <Text style={s.texto}>{item?'"'+item.name+'"':'Abra um vídeo ou áudio da biblioteca.'} · Smart TV na mesma Wi-Fi (DLNA). Não usa internet nem conta.</Text>
   {naTv?<>
    <Text style={s.subtitulo}>Na TV: {naTv.nome}</Text>
    <View style={s.linha}>{b('−10 s',()=>void pular(-10000),ocupado)}{pausado?b('Continuar na TV',()=>void comando(async()=>{await transmissor().continuar();setPausado(false)},'Tocando na TV.'),ocupado,true,'tv-continuar'):b('Pausar na TV',()=>void comando(async()=>{await transmissor().pausar();setPausado(true)},'Pausado na TV.'),ocupado,true,'tv-pausar')}{b('+10 s',()=>void pular(10000),ocupado)}</View>
    {b('Parar e voltar para o celular',()=>void comando(async()=>{await transmissor().parar();setNaTv(null)},'A TV parou. O arquivo deixou de ser servido.'),ocupado,false,'tv-parar')}
   </>:<>
    <View style={s.linha}><Text style={s.subtitulo}>TVs na rede</Text>{procurando?<ActivityIndicator color={palette.ink}/>:b('Procurar de novo',()=>void procurar(),ocupado||!tvDisponivel(),false,'tv-procurar')}</View>
    {tvs.map(tv=><Pressable key={tv.id} testID={'tv-'+tv.nome} accessibilityRole="button" accessibilityLabel={'Enviar para '+tv.nome} disabled={ocupado||!item} onPress={()=>void enviar(tv)} style={[s.tv,(ocupado||!item)&&{opacity:.5}]}><Text style={s.subtitulo}>📺 {tv.nome}</Text><Text style={s.texto}>{[tv.fabricante,tv.modelo].filter(Boolean).join(' · ')}</Text></Pressable>)}
   </>}
   <Text testID="tv-status" accessibilityLiveRegion="polite" style={s.texto}>{status}</Text>
   <Text style={s.subtitulo}>A TV não aparece?</Text>
   <Text style={s.texto}>TVs com Google TV/Chromecast podem não aceitar DLNA. Espelhe a tela do Android (Transmitir, Smart View ou Espelhamento): imagem e som do app vão para a TV.</Text>
   {b('Espelhar a tela do Android',onEspelhar,false,false,'tv-espelhar')}
  </ScrollView></SafeAreaView></View>
 </Modal>;
}
const s=StyleSheet.create({
 fundo:{flex:1,backgroundColor:'rgba(0,0,0,.35)',justifyContent:'flex-end'},
 folha:{maxHeight:'85%',backgroundColor:palette.background,borderTopLeftRadius:24,borderTopRightRadius:24},
 titulo:{color:palette.ink,fontSize:20,fontWeight:'700',flex:1},subtitulo:{color:palette.ink,fontSize:16,fontWeight:'700',flex:1},texto:{color:palette.ink,fontSize:14},
 linha:{flexDirection:'row',flexWrap:'wrap',gap:8,alignItems:'center'},
 botao:{paddingVertical:12,paddingHorizontal:14,backgroundColor:palette.panel,borderWidth:1,borderColor:'#fff',borderRadius:14},destaque:{backgroundColor:'#0f8f86'},
 tv:{padding:14,borderRadius:16,borderWidth:1,borderColor:'#0f9ea6',backgroundColor:palette.panel,gap:4},
});
