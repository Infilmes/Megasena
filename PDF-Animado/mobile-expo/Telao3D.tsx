// Visor do Telão 3D no aparelho: a cena de telaoCena.ts no motor 3D do Criar em 3D
// (three/webgpu sobre react-native-webgpu), com sombras, giroscópio e dedo mexendo o olho.
import React,{useEffect,useMemo,useRef} from 'react';
import {View,StyleSheet,PixelRatio,PanResponder} from 'react-native';
import {Canvas,type CanvasRef,requestAnimationFrame,cancelAnimationFrame} from 'react-native-webgpu';
import * as T from 'three/webgpu';
import {DeviceMotion} from 'expo-sensors';
import {criarTelao,DURACAO_MS,olhoDoGiroscopio,OLHO_MAX,type Personagem,type Three,type Olho} from './telaoCena';
import {criarTelaoCriado} from './telaoCriadoCena';
import type {CenaCriada} from './telaoCriado';
import {criarTelaoRealista,olhoDoVideo} from './telaoRealistaCena';
import type {CenaRealista} from './telaoRealista';
import type {Imagem} from './profundidadeImagem';

/** Cena criada pela pessoa ("Criar meu Telão 3D") com a folha de imagens já decodificada. */
export type CriadoPronto={cena:CenaCriada;folha:Imagem};
/** Cena realista (foto da IA + profundidade, telaoRealista.ts) com a foto recortada já decodificada. */
export type RealistaVisor={cena:CenaRealista;foto:Imagem};
type Visor={scene:import('three').Scene;camera:import('three').Camera;atualizar:(ms:number,olho?:Olho)=>void;liberar:()=>void};

/** Captura um quadro (RGBA, linhas de cima para baixo) do instante `ms`, com o olho no centro. */
export type TelaoController={capture:(largura:number,altura:number,ms:number)=>Promise<Uint8Array>};

export default function Telao3D({personagem='gato',criado,realista,aspecto=9/16,tempoMs,pausado=false,giroscopio=false,dedo=true,altura,controllerRef,onReady,onError,onLaco}:{
 personagem?:Personagem;
 /** Cena criada pela pessoa; quando presente, substitui o personagem pronto. */
 criado?:CriadoPronto|null;
 /** Cena realista; quando presente, tem prioridade sobre as outras. */
 realista?:RealistaVisor|null;aspecto?:number;
 /** Tempo controlado de fora (camada do Animar/leitor). Sem ele o visor anda sozinho, em laço. */
 tempoMs?:number;pausado?:boolean;giroscopio?:boolean;dedo?:boolean;altura:number;
 controllerRef?:React.MutableRefObject<TelaoController|null>;onReady?:()=>void;onError?:(e:string)=>void;
 /** Chamado quando a animação recomeça (para o som tocar junto). */
 onLaco?:()=>void}){
 const duracao=realista?realista.cena.duracaoMs:criado?criado.cena.duracaoMs:DURACAO_MS[personagem];
 const ref=useRef<CanvasRef>(null),props=useRef({tempoMs,pausado,onReady,onError,onLaco});props.current={tempoMs,pausado,onReady,onError,onLaco};
 const olhoDedo=useRef<Olho|null>(null),olhoSensor=useRef<Olho>({x:0,y:0});
 const pan=useMemo(()=>PanResponder.create({onStartShouldSetPanResponder:()=>dedo,onMoveShouldSetPanResponder:()=>dedo,
  onPanResponderMove:(_,g)=>{olhoDedo.current={x:Math.max(-1,Math.min(1,-g.dx/120))*OLHO_MAX,y:Math.max(-1,Math.min(1,g.dy/160))*OLHO_MAX}},
  onPanResponderRelease:()=>{olhoDedo.current=null},onPanResponderTerminate:()=>{olhoDedo.current=null}}),[dedo]);
 // giroscópio: a primeira leitura vira a posição de repouso; inclinar o celular muda o ponto de vista
 useEffect(()=>{if(!giroscopio){olhoSensor.current={x:0,y:0};return}let sub:{remove:()=>void}|null=null,vivo=true,repouso:{beta:number;gamma:number}|null=null;
  DeviceMotion.isAvailableAsync().then(ok=>{if(!ok||!vivo)return;DeviceMotion.setUpdateInterval(16);sub=DeviceMotion.addListener(m=>{const r=m.rotation;if(!r)return;if(!repouso)repouso={beta:r.beta,gamma:r.gamma};const o=olhoDoGiroscopio(r.beta,r.gamma,repouso);olhoSensor.current={x:olhoSensor.current.x+(o.x-olhoSensor.current.x)*.2,y:olhoSensor.current.y+(o.y-olhoSensor.current.y)*.2}})}).catch(()=>{});
  return()=>{vivo=false;sub?.remove();olhoSensor.current={x:0,y:0}}},[giroscopio]);
 useEffect(()=>{let fechado=false,quadro=0,renderer:T.WebGPURenderer|undefined,device:(GPUDevice&{destroy?:()=>void})|undefined,telao:Visor|undefined;
  let relogio=0,ultimo=performance.now(),volta=-1,capturando=false;
  async function iniciar(){let context;for(let i=0;i<120&&!fechado;i++){context=ref.current?.getContext('webgpu');if(context&&context.canvas.clientWidth>0&&context.canvas.clientHeight>0)break;await new Promise<void>(r=>setTimeout(r,16))}
   if(fechado)return;if(!context)throw Error('Superfície 3D indisponível.');const adapter=await navigator.gpu.requestAdapter();if(!adapter)throw Error('GPU indisponível.');const d=await adapter.requestDevice();if(fechado){d.destroy?.();return}device=d;
   const canvas=context.canvas;renderer=new T.WebGPURenderer({canvas,context,device,antialias:true} as unknown as ConstructorParameters<typeof T.WebGPURenderer>[0]);
   renderer.shadowMap.enabled=true;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;await renderer.init();if(fechado){renderer.dispose();return}
   telao=realista?criarTelaoRealista(T as unknown as Three,realista.cena,realista.foto,aspecto):criado?criarTelaoCriado(T as unknown as Three,criado.cena,criado.folha,aspecto):criarTelao(T as unknown as Three,personagem,aspecto,{detalhe:20});let pronto=false;
   if(controllerRef)controllerRef.current={capture:async(w,h,ms)=>{if(!renderer||!telao||fechado)throw Error('Telão 3D fechado.');if(capturando)throw Error('Captura em andamento.');capturando=true;const rt=new T.RenderTarget(w,h,{depthBuffer:true});const antes=renderer.getOutputRenderTarget();
     try{telao.atualizar(ms,realista?olhoDoVideo(ms):{x:0,y:0});renderer.setRenderTarget(null);renderer.setOutputRenderTarget(rt);renderer.render(telao.scene,telao.camera);const px=await renderer.readRenderTargetPixelsAsync(rt,0,0,w,h);return new Uint8Array(px.buffer,px.byteOffset,px.byteLength).slice()}
     finally{renderer.setOutputRenderTarget(antes);rt.dispose();capturando=false}}};
   const desenhar=()=>{if(fechado||!renderer||!telao)return;try{const ratio=Math.min(2,PixelRatio.get()),w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio));
     if(canvas.width!==w||canvas.height!==h||!pronto){canvas.width=w;canvas.height=h;renderer.setSize(w,h,false)}
     const agora=performance.now(),p=props.current;if(!p.pausado&&p.tempoMs===undefined)relogio+=Math.min(100,agora-ultimo);ultimo=agora;
     const ms=p.tempoMs??relogio,v=Math.floor(ms/duracao);if(v!==volta&&p.tempoMs===undefined&&!p.pausado){volta=v;p.onLaco?.()}
     if(!capturando){telao.atualizar(ms,olhoDedo.current??olhoSensor.current);renderer.render(telao.scene,telao.camera);context.present();if(!pronto){pronto=true;p.onReady?.()}}
     quadro=requestAnimationFrame(desenhar)}catch(e){props.current.onError?.(String(e))}};
   quadro=requestAnimationFrame(desenhar)}
  void iniciar().catch(e=>{if(!fechado)props.current.onError?.(String(e))});
  return()=>{fechado=true;if(controllerRef)controllerRef.current=null;cancelAnimationFrame(quadro);telao?.liberar();renderer?.dispose();device?.destroy?.()};
 },[personagem,criado,realista,aspecto]);
 return <View {...pan.panHandlers} accessibilityLabel={'Telão 3D: '+(realista?realista.cena.descricao.slice(0,80):criado?criado.cena.elementos.map(e=>e.nome).join(', '):personagem==='gato'?'gato':'dragão')+' saindo da tela. Arraste ou incline o celular para mudar o ponto de vista.'} style={[s.caixa,{height:altura,width:altura*aspecto}]}><Canvas ref={ref} style={StyleSheet.absoluteFill}/></View>;
}
const s=StyleSheet.create({caixa:{alignSelf:'center',backgroundColor:'#030507',overflow:'hidden',borderRadius:12}});
