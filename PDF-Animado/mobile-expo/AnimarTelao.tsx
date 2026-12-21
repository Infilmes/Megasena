// Camada "Telão 3D" no palco do Animar e no leitor do PDF Animado: a cena 3D calculada pelo tempo
// da camada (mesmo tempo = mesmo quadro). Na exportação de vídeo do Animar, cada quadro vira também
// uma imagem por cima da superfície 3D, porque a fotografia da tela (snapshot) não enxerga a GPU em
// todos os aparelhos; a exportação espera essas imagens com aguardarTelao().
import React,{useEffect,useRef,useState} from 'react';
import {View,Image,StyleSheet} from 'react-native';
import {Directory,File,Paths} from 'expo-file-system';
import Telao3D,{type TelaoController,type CriadoPronto} from './Telao3D';
import {lerFolha} from './telaoCriadoArquivos';
import {encodePNG} from './cenaPng';
import {DURACAO_MS} from './telaoCena';
import type {Layer} from './timelineModel';

const pendentes=new Set<Promise<void>>();
/** A exportação chama antes de fotografar o palco: espera os quadros do Telão 3D ficarem prontos. */
export async function aguardarTelao(limiteMs=8000){const fim=Date.now()+limiteMs;while(pendentes.size&&Date.now()<fim)await Promise.race([Promise.allSettled([...pendentes]),new Promise(r=>setTimeout(r,100))])}

export default function AnimarTelao({layer,time,height,aspecto=9/16,exportando=false}:{layer:Layer;time:number;height:number;aspecto?:number;exportando?:boolean}){
 const c=useRef<TelaoController|null>(null),[pronto,setPronto]=useState(false),[foto,setFoto]=useState<string|null>(null),[erro,setErro]=useState('');
 const cenaCriada=layer.telao3d?.criado,[criado,setCriado]=useState<CriadoPronto|null>(null);
 // cena criada pela pessoa: a folha de imagens dos elementos vem do arquivo da camada
 useEffect(()=>{if(!cenaCriada||!layer.image){setCriado(null);return}let vivo=true;lerFolha(layer.image,cenaCriada).then(f=>{if(vivo)setCriado({cena:cenaCriada,folha:f})}).catch(e=>setErro(String(e)));return()=>{vivo=false}},[cenaCriada,layer.image]);
 const p=layer.telao3d?.personagem??'gato',duracao=cenaCriada?cenaCriada.duracaoMs:DURACAO_MS[p],ms=Math.max(0,time-layer.start)%duracao,h=Math.max(40,height*.8);
 const pasta=useRef<Directory|null>(null),aoCarregar=useRef<(()=>void)|null>(null);
 useEffect(()=>{if(!exportando||!pronto){setFoto(null);return}let vivo=true;let fim:()=>void=()=>{};const espera=new Promise<void>(r=>{fim=r});pendentes.add(espera);
  (async()=>{try{if(!pasta.current){pasta.current=new Directory(Paths.cache,'telao-quadros-'+layer.id);pasta.current.create({idempotent:true,intermediates:true})}
   const w=Math.round(h*aspecto/2)*2,hh=Math.round(h/2)*2,px=await c.current!.capture(w,hh,ms);if(!vivo)return;
   const f=new File(pasta.current,'q-'+Math.round(ms)+'.png');if(f.exists)f.delete();f.create();f.writeSync(encodePNG(w,hh,px));
   aoCarregar.current=()=>{aoCarregar.current=null;fim()};setFoto(f.uri+'?v='+Math.round(ms))}catch(e){setErro(String(e));fim()}})();
  const t=setTimeout(fim,6000);return()=>{vivo=false;clearTimeout(t);fim();pendentes.delete(espera)}},[exportando,pronto,ms,h,aspecto,layer.id]);
 useEffect(()=>()=>{try{if(pasta.current?.exists)pasta.current.delete()}catch{/* cache */}},[]);
 return <View accessibilityLabel={'Telão 3D '+layer.name} style={{width:h*aspecto,height:h}}>
  {(!cenaCriada||criado)&&<Telao3D personagem={p} criado={criado} aspecto={aspecto} tempoMs={ms} altura={h} dedo={false} onReady={()=>setPronto(true)} onError={setErro}/>}
  {exportando&&foto&&<Image source={{uri:foto}} onLoad={()=>aoCarregar.current?.()} onError={()=>aoCarregar.current?.()} style={StyleSheet.absoluteFill} resizeMode="stretch"/>}
  {!!erro&&<View style={[StyleSheet.absoluteFill,{backgroundColor:'#300'}]}/>}
 </View>;
}
