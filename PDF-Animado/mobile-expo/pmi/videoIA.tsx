// Área "Criar vídeo com IA" do Animar. Guarda o pedido e as escolhas; não finge gerar vídeo.
import React,{useEffect,useRef,useState} from 'react';
import {Image,View} from 'react-native';
import {File,Paths} from 'expo-file-system';
import {Aviso,Botao,CampoPedido,Grade,Palco,Redondo,Secao,Seletor,T,Tracejado,cor,por,usePmi} from './kit';
import {comecarDitado,type Ditado} from '../dictationNative';
import {DURACOES,PROPORCOES_VIDEO,QUALIDADES,SEM_GERACAO,lerPedido,type PedidoVideo} from './videoIALogica';
const arquivo=()=>new File(Paths.document,'pmi-video-ia-v1.json');
const ler=()=>{try{const f=arquivo();return lerPedido(f.exists?f.textSync():null)}catch{return lerPedido(null)}};
function guardar(p:PedidoVideo){const f=arquivo();if(!f.exists)f.create();f.writeSync(JSON.stringify(p))}
const nomeProp={'9:16':'9:16 vertical','16:9':'16:9 horizontal','1:1':'1:1 quadrado'} as const,nomeQual={adaptativa:'Adaptativa ao aparelho','720p':'HD 720p','1080p':'Full HD 1080p'} as const;
export default function VideoIA({escolherImagem}:{escolherImagem:()=>Promise<string|null>}){
 const m=usePmi(),[p,setP]=useState<PedidoVideo>(ler),[msg,setMsg]=useState(''),[ouvindo,setOuvindo]=useState(false),[area,setArea]=useState({w:300,h:200}),ditado=useRef<Ditado|null>(null),primeiro=useRef(true);
 useEffect(()=>()=>ditado.current?.parar(),[]);
 // Cada escolha fica guardada sozinha; o texto espera a pessoa parar de digitar.
 useEffect(()=>{if(primeiro.current){primeiro.current=false;return}const k=setTimeout(()=>{try{guardar(p)}catch(e){setMsg(e instanceof Error?e.message:String(e))}},400);return()=>clearTimeout(k)},[p]);
 const muda=(x:Partial<PedidoVideo>)=>setP(v=>({...v,...x}));
 const salvar=(depois:string)=>{try{guardar(p);setMsg(depois)}catch(e){setMsg(e instanceof Error?e.message:String(e))}};
 async function imagem(){try{const u=await escolherImagem();if(u){muda({imagem:u});setMsg('Imagem de referência guardada no pedido.')}}catch(e){setMsg(e instanceof Error?e.message:String(e))}}
 async function microfone(){if(ditado.current){ditado.current.parar();ditado.current=null;setOuvindo(false);return}setOuvindo(true);const d=await comecarDitado(p.texto,texto=>muda({texto}),(t,fim)=>{if(fim){ditado.current=null;setOuvindo(false)}if(t)setMsg(t)});if(d)ditado.current=d;else setOuvindo(false)}
 const [a,b]=p.proporcao.split(':').map(Number),k=Math.min(area.w*.94/a,area.h*.92/b);
 const formulario=<View style={{gap:m.d(por(m,11,12,13))}}>
  <CampoPedido estreito rotulo="Descreva o vídeo" placeholder={m.w<760?'Descreva o vídeo…':'Descreva o vídeo que você quer criar…'} valor={p.texto} onMudar={texto=>muda({texto})} onMicrofone={()=>void microfone()} ouvindo={ouvindo} extra={<Redondo t={por(m,37,42,44)} icone="imagem" rotulo="Escolher imagem de referência do vídeo" onPress={()=>void imagem()}/>}/>
  <Tracejado testID="video-ia-referencia" icone="imagem" texto={p.imagem?'Trocar imagem de referência':'Texto para vídeo ou imagem de referência'} onPress={()=>void imagem()}/>
  {p.imagem&&<Botao rotulo="Tirar imagem de referência" icone="fechar" onPress={()=>muda({imagem:null})}/>}
  <Seletor testID="video-ia-duracao" rotulo="Duração" valor={p.duracao} opcoes={DURACOES.map(id=>({id,rotulo:id+' segundos'}))} onMudar={duracao=>muda({duracao})}/>
  <Seletor testID="video-ia-proporcao" rotulo="Proporção" valor={p.proporcao} opcoes={PROPORCOES_VIDEO.map(id=>({id,rotulo:nomeProp[id]}))} onMudar={proporcao=>muda({proporcao})}/>
  <Seletor testID="video-ia-qualidade" rotulo="Qualidade" valor={p.qualidade} opcoes={QUALIDADES.map(id=>({id,rotulo:nomeQual[id]}))} onMudar={qualidade=>muda({qualidade})}/>
  <Botao testID="video-ia-gerar" grande teal icone="brilho" rotulo="Gerar vídeo com IA" onPress={()=>salvar(SEM_GERACAO+' Seu pedido ficou guardado neste aparelho.')}/>
  <Aviso testID="video-ia-aviso" texto={msg} onFechar={()=>setMsg('')}/>
  <T tam={por(m,12.5,12.5,16)} c={cor.apoio}>{SEM_GERACAO} Você já pode deixar o pedido e as escolhas guardados. Para animar agora, use as camadas e a IA Motion desta tela.</T></View>;
 const quadro=<View style={{gap:m.d(12),flexGrow:1}}><Palco proporcao={por(m,1.75,1.45,2.2)}><View onLayout={e=>setArea({w:e.nativeEvent.layout.width,h:e.nativeEvent.layout.height})} style={{flex:1,alignItems:'center',justifyContent:'center'}}>
   <View testID="video-ia-quadro" accessible accessibilityLabel={'Quadro '+nomeProp[p.proporcao]+', '+p.duracao+' segundos'} style={{width:a*k,height:b*k,borderRadius:m.d(10),borderWidth:1.5,borderColor:'rgba(150,240,240,0.7)',overflow:'hidden',backgroundColor:'#05222f'}}><Image accessibilityIgnoresInvertColors source={p.imagem?{uri:p.imagem}:require('../assets/pmi/animar-abertura.jpg')} resizeMode="cover" style={{width:'100%',height:'100%',opacity:p.imagem?1:.8}}/></View>
   <View pointerEvents="none" style={{position:'absolute',left:m.d(8),right:m.d(8),bottom:m.d(8),alignItems:'center'}}><View style={{backgroundColor:'rgba(4,30,42,0.82)',borderRadius:m.d(9),paddingHorizontal:m.d(9),paddingVertical:m.d(5)}}><T tam={por(m,11,11,13.5)} c="#fff" style={{textAlign:'center'}}>{(p.imagem?'Sua referência':'Ilustração')+' no quadro '+p.proporcao+' · ainda não é vídeo'}</T></View></View></View></Palco>
  <Grade cols={m.formato==='tablet'&&m.w<760?2:3}>{[<Botao key="p" rotulo="Pré-visualizar" icone="tocar" onPress={()=>setMsg('Ainda não há vídeo para ver. '+SEM_GERACAO)}/>,<Botao key="s" testID="video-ia-salvar" rotulo="Salvar" icone="salvar" onPress={()=>salvar('Pedido e escolhas salvos neste aparelho.')}/>,<Botao key="e" rotulo="Exportar" icone="compartilhar" teal onPress={()=>setMsg('Ainda não há vídeo para exportar. '+SEM_GERACAO+' Para exportar a sua animação, use o Exportar no fim da tela.')}/>]}</Grade></View>;
 return <Secao testID="animar-video-ia" icone="brilho" titulo="Criar vídeo com IA: até 60 segundos">{m.formato==='celular'?<>{formulario}{quadro}</>:<View style={{flexDirection:'row',gap:m.d(14)}}><View style={{flex:1,minWidth:0}}>{formulario}</View><View style={{flex:m.formato==='tablet'?1:1.35,minWidth:0}}>{quadro}</View></View>}</Secao>}
