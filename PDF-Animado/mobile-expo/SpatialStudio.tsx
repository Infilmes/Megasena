import React,{useState} from 'react';
import {StyleSheet,View} from 'react-native';
import {File} from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Crypto from 'expo-crypto';
import {resourceReference,type Digest} from './nativePortableWriter';
import {validateBoundDepth,type NativeIllustration} from './nativeIllustration';
import {NativeDepthOverlay} from './NativeDepthOverlay';
import SceneStudio from './SceneStudio';
import OlhoNu3D from './OlhoNu3D';
import TelaoStudio from './TelaoStudio';
import {TELAO_ATIVO} from './recursos';
import {entregarTelao} from './telaoEntrega';
import {calcularProfundidade} from './profundidadeModelo';
import type {Timeline} from './timelineModel';
import {NotificationsPanel} from './StudioHome';
import {avisosAtuais,lerTodos,naoLidos} from './studioNotifications';
import {Botao,Cabecalho,Secao,Tela,TituloTela,type NomeIcone} from './pmi/kit';
import {Colunas,Texto} from './pmi/telaPdf3d';
export type LocalPick={uri:string;name:string};
export type SpatialPair={image:LocalPick;depth:LocalPick};
const digest:Digest=async bytes=>Array.from(new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256,Uint8Array.from(bytes))),b=>b.toString(16).padStart(2,'0')).join('');
async function localBytes(p:LocalPick,max:number){if(!p.uri.startsWith('file:///'))throw Error('Selecione um arquivo local.');const f=new File(p.uri);if(!Number.isSafeInteger(f.size)||f.size<=0||f.size>max)throw Error('Arquivo fora do limite seguro.');return f.bytes()}
export default function SpatialStudio({onBack,onUse,onTimeline,onAnimar}:{onBack:()=>void;onUse:(pair:SpatialPair)=>void;onTimeline?:(t:Timeline)=>void;onAnimar?:()=>void}){
 const [modeling,setModeling]=useState(true),[olhoNu,setOlhoNu]=useState(false),[telao,setTelao]=useState(false),[sino,setSino]=useState(false);
 const [image,setImage]=useState<LocalPick|null>(null),[depth,setDepth]=useState<LocalPick|null>(null),[asset,setAsset]=useState<NativeIllustration|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState('Importe uma imagem e seu mapa neural já gerado.');
 async function pick(kind:'image'|'depth'){setBusy(true);try{const p=await DocumentPicker.getDocumentAsync({type:kind==='image'?'image/*':'application/json',copyToCacheDirectory:true});if(p.canceled)return;const v=p.assets[0];if(!v.uri.startsWith('file:///'))throw Error('Arquivo não local.');if(kind==='image')setImage({uri:v.uri,name:v.name});else setDepth({uri:v.uri,name:v.name});setReady(false);setStatus('Verifique o par antes de usar.')}catch(e){setStatus(String(e))}finally{setBusy(false)}}
 async function gerar(){if(!image||busy)return;setBusy(true);setReady(false);try{const r=await calcularProfundidade(image.uri,(_f,t)=>setStatus(t));setDepth({uri:r.depthJsonUri,name:'profundidade (calculada no aparelho)'});setStatus('Profundidade calculada no aparelho em '+(r.ms/1000).toFixed(1)+' s. Use Visualizar Naked Eye 3D.')}catch(e){setStatus(e instanceof Error?e.message:String(e))}finally{setBusy(false)}}
 async function preview(){if(!image||!depth||busy)return;setBusy(true);setReady(false);try{const photo=await localBytes(image,64*1024*1024),map=await localBytes(depth,65536);const v=validateBoundDepth(photo,map,await resourceReference(photo,digest));setAsset(v);setStatus('Integridade verificada. Preparando renderização local 3D.')}catch(e){setStatus(String(e))}finally{setBusy(false)}}
 const button=(label:string,fn:()=>void,disabled=false,icone?:NomeIcone,teal=false)=><Botao rotulo={label} icone={icone} teal={teal} desligado={disabled} onPress={fn}/>;
 if(telao)return <TelaoStudio onBack={()=>setTelao(false)} onAnimar={onAnimar?t=>{entregarTelao(t);setTelao(false);onAnimar()}:undefined} onPDF={onTimeline?t=>{setTelao(false);onTimeline(t)}:undefined}/>;
 if(olhoNu)return <OlhoNu3D onBack={()=>setOlhoNu(false)} onPDF={onTimeline?t=>{setOlhoNu(false);onTimeline(t)}:undefined}/>;
 return <View style={{flex:1}}><View style={{flex:1,display:modeling?'flex':'none'}} accessibilityElementsHidden={!modeling} importantForAccessibility={modeling?'auto':'no-hide-descendants'}><SceneStudio activeScreen={modeling} onBack={onBack} onDepth={()=>setModeling(false)} onTelao={!TELAO_ATIVO?undefined:()=>setTelao(true)}/></View>{!modeling&&<View style={StyleSheet.absoluteFill}><Tela testID="relevo-rolagem" sobre={<NotificationsPanel visible={sino} avisos={avisosAtuais()} onClose={()=>setSino(false)}/>}>
  <Cabecalho onVoltar={()=>setModeling(true)} voltarDesligado={busy} novos={naoLidos(avisosAtuais())} onSino={()=>{setSino(true);lerTodos()}}/>
  <TituloTela icone="cubo" titulo="Relevo neural" sub="Sua foto com profundidade, para ver em 3D e usar no PDF animado."/>
  <Colunas t={2} x={3}><Secao icone="imagem" titulo="1 Foto e profundidade">{button(image?image.name:'Importar imagem',()=>void pick('image'),busy,'imagem',!image)}{button(depth?depth.name:'Importar profundidade neural',()=>void pick('depth'),busy,'camadas')}{button('Calcular profundidade no aparelho',()=>void gerar(),busy||!image,'cubo')}</Secao>
  <Secao icone="olho" titulo="2 Ver e usar">{button('Visualizar Naked Eye 3D',()=>void preview(),busy||!image||!depth,'olho')}{button('Usar no PDF Animado',()=>{if(image&&depth&&ready)onUse({image,depth})},busy||!ready,'certo',true)}<Texto aoVivo>{status}</Texto></Secao>
  <Secao icone="brilho" titulo="Outros caminhos 3D">{button('Modelagem e cena 3D',()=>setModeling(true),busy,'cubo')}{button('3D a olho nu (foto que se mexe)',()=>setOlhoNu(true),busy,'imagem')}{button('Telão 3D (crie o que quiser saindo da tela)',()=>setTelao(true),busy,'video')}</Secao></Colunas></Tela>{asset&&<NativeDepthOverlay asset={asset} onPresented={()=>{setReady(true);setStatus('Primeiro quadro enviado à superfície 3D local. Aprovação artística permanece pendente.')}} onClose={()=>setAsset(null)} onError={e=>{setAsset(null);setReady(false);setStatus('3D indisponível: '+e)}}/>}</View>}</View>
}
