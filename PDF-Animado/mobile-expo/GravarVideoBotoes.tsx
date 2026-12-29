// Botões "Gravar vídeo meu" que abrem o GravadorVideo numa tela própria e entregam o vídeo:
//  - GravarVideoPagina: Criar meu PDF Animado, vídeo da página (mídia kind 'video' do leitor).
//  - GravarVideoBiblioteca: Reprodutor, entra na biblioteca.
//  - GravarVideoAnimar: Animar, faixa de vídeo na linha do tempo no tempo atual.
import React,{useState} from 'react';
import {Modal,SafeAreaView,ScrollView,View,Text,Pressable,StyleSheet} from 'react-native';
import {File,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import GravadorVideo from './GravadorVideo';
import {Bt} from './pmi/animar';
import {bytesDoVideo,arquivoDoVideoSalvo} from './videosArquivos';
import {midiaDaPagina,clipeVideoAnimar,relogioVideo,type VideoGravado} from './gravadorVideo';
import type {StagedMedia} from './nativePageMedia';
import type {TimedAudio} from './timedAudio';
import {Botao} from './pmi/kit';

function Tela({aberto,fechar,cabecalho,explicacao,children}:{aberto:boolean;fechar:()=>void;cabecalho:string;explicacao:string;children:React.ReactNode}){
 return <Modal visible={aberto} animationType="slide" onRequestClose={fechar}><SafeAreaView style={a.tela}><ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag" contentContainerStyle={a.corpo} keyboardShouldPersistTaps="handled">
  <View style={a.topo}><Pressable testID="video-fechar" accessibilityRole="button" accessibilityLabel="Fechar" onPress={fechar} style={a.botao}><Text style={a.texto}>Fechar</Text></Pressable><Text accessibilityRole="header" style={a.titulo}>{cabecalho}</Text></View>
  <Text style={a.texto}>{explicacao}</Text>{children}
 </ScrollView></SafeAreaView></Modal>;
}
function Abrir({rotulo,desligado,abrir,testID}:{rotulo:string;desligado:boolean;abrir:()=>void;testID:string}){
 return <Botao testID={testID} rotulo={rotulo} icone="video" desligado={desligado} onPress={abrir}/>;
}

/** Criar meu PDF Animado: o vídeo gravado vira mídia da página escolhida (o leitor toca com "Abrir"). */
export function GravarVideoPagina({pagina,desligado,roteiro,aoAnexar}:{pagina:number;desligado:boolean;roteiro?:string;aoAnexar:(m:StagedMedia)=>void|Promise<void>}){
 const [aberto,setAberto]=useState(false),ok=Number.isSafeInteger(pagina)&&pagina>=1;
 async function usar(g:VideoGravado){if(!ok)throw Error('Página inválida.');await aoAnexar(midiaDaPagina(g,pagina-1,await bytesDoVideo(g)));setAberto(false)}
 return <><Abrir testID="pdf-gravar-video" rotulo="Gravar vídeo meu (falando)" desligado={desligado||!ok} abrir={()=>setAberto(true)}/>
  <Tela aberto={aberto} fechar={()=>setAberto(false)} cabecalho={'Vídeo da página '+(ok?pagina:'')} explicacao="Grave você falando (uma aula, ou explicando o que escreveu). O vídeo fica dentro do PDF Animado, nesta página, e toca no leitor. Cada página aceita um vídeo de até 64 MB.">
   <GravadorVideo titulo="Gravar vídeo meu" tituloSugerido={'Página '+(ok?pagina:'')} roteiroInicial={roteiro} rotuloUsar={'Anexar à página '+(ok?pagina:'')} aoUsar={usar} usarAoSalvar desligado={desligado}/>
  </Tela></>;
}

/** Reprodutor: o vídeo gravado entra na biblioteca (a tela copia o arquivo para a pasta dela). */
export function GravarVideoBiblioteca({desligado,aoGravar}:{desligado:boolean;aoGravar:(g:VideoGravado,uri:string)=>void|Promise<void>}){
 const [aberto,setAberto]=useState(false);
 async function usar(g:VideoGravado,uri:string){await aoGravar(g,uri);setAberto(false)}
 return <><Botao testID="reprodutor-gravar-video" rotulo="Gravar vídeo meu" icone="video" desligado={desligado} onPress={()=>setAberto(true)}/>
  <Tela aberto={aberto} fechar={()=>setAberto(false)} cabecalho="Gravar vídeo meu" explicacao="Grave você falando. Ao salvar, o vídeo entra na Biblioteca do Reprodutor.">
   <GravadorVideo titulo="Gravar vídeo meu" tituloSugerido="Reprodutor" rotuloUsar="Pôr na biblioteca" aoUsar={usar} usarAoSalvar desligado={desligado}/>
  </Tela></>;
}

/** Animar: o vídeo gravado vira faixa de vídeo da linha do tempo, começando no tempo atual. */
export function GravarVideoAnimar({tempoMs,desligado,aoCriar}:{tempoMs:number;desligado:boolean;aoCriar:(clip:TimedAudio)=>void}){
 const [aberto,setAberto]=useState(false);
 async function usar(g:VideoGravado){
  const origem=arquivoDoVideoSalvo(g);if(!origem.exists)throw Error('O arquivo do vídeo não está mais no aparelho.');
  const id=Crypto.randomUUID(),destino=new File(Paths.document,'animation-media-'+id+'.'+g.recipiente);
  if(destino.exists)throw Error('Preserve o original.');origem.copySync(destino);if(destino.size!==origem.size)throw Error('Cópia do vídeo incompleta.');
  aoCriar(clipeVideoAnimar(g,id,destino.uri,tempoMs));setAberto(false);
 }
 return <><Bt testID="animar-gravar-video" icone="video" rotulo="Gravar vídeo meu (faixa de vídeo)" desligado={desligado} onPress={()=>setAberto(true)}/>
  <Tela aberto={aberto} fechar={()=>setAberto(false)} cabecalho="Vídeo no Animar" explicacao={'O vídeo entra como faixa de vídeo a partir de '+relogioVideo(tempoMs)+' na linha do tempo.'}>
   <GravadorVideo titulo="Gravar vídeo meu" tituloSugerido="Animar" rotuloUsar={'Pôr na linha do tempo em '+relogioVideo(tempoMs)} aoUsar={usar} usarAoSalvar desligado={desligado}/>
  </Tela></>;
}
const a=StyleSheet.create({tela:{flex:1,backgroundColor:'#ffffff'},corpo:{padding:16,gap:12},topo:{flexDirection:'row',alignItems:'center',gap:10},titulo:{fontSize:20,fontWeight:'800',color:'#0b1f2e',flexShrink:1},botao:{padding:8,backgroundColor:'#f5f7f8',borderWidth:1,borderColor:'#dde5ea',borderRadius:12},texto:{color:'#0b1f2e',fontSize:14}});
