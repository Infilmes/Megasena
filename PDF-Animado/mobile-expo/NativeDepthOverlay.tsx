import React,{useEffect,useRef} from 'react';
import {View,Pressable,StyleSheet,PixelRatio,useWindowDimensions,AccessibilityInfo,Animated,Easing} from 'react-native';
import {Canvas,type CanvasRef,requestAnimationFrame,cancelAnimationFrame} from 'react-native-webgpu';
import * as T from 'three/webgpu';
import {motionAt} from '../packages/visual-engine/src/nakedEyeMath';
import {PRESENTATION_MS,TAP_DISSOLVE_MS} from '../packages/visual-engine/src/presentation';
import {NativePresentationSession} from './nativePresentationSession';
import {decodificarImagem} from './profundidadeImagem';
import {prepareV2,type Guide,type PreparedV2} from './nakedEyeV2';
import {createNakedEyeV2Scene,photoTexture} from './nakedEyeV2Scene';
import type {NativeIllustration} from './nativeIllustration';

// Naked Eye 3D v2 (motor do ChatGPT/Floot recuperado + correções de 04/12): malha 144x256 com a profundidade neural
// refinada pela própria foto, projeção anamórfica por vértice na GPU, rasgo nas bordas com o fundo espelhado da foto
// nítida (sem esticar nem borrar), fumaça com névoa e poeira com as cores reais, em 4 s pelo PresentationClock.
// Só estado visual: nunca toca no áudio/narração e não faz pedido de rede.

/** Preparação por ilustração (pixels, malha, fundo, poeira), guardada enquanto os bytes da foto existirem. */
const preparadas=new WeakMap<Uint8Array,Promise<{photo:Guide|null;prep:PreparedV2}>>();
const pausa=()=>new Promise<void>(r=>setTimeout(r,0));
function preparar(asset:NativeIllustration){
 let p=preparadas.get(asset.photo);
 if(!p){p=(async()=>{await pausa();let photo:Guide|null=null;try{photo=decodificarImagem(asset.photo)}catch{photo=null/* WebP: segue sem pixels (malha simples) */}
  await pausa();return {photo,prep:prepareV2(photo,asset.depth)}})();p.catch(()=>preparadas.delete(asset.photo));preparadas.set(asset.photo,p)}
 return p;
}

export function NativeDepthOverlay({asset,onClose,onError,onPresented}:{asset:NativeIllustration;onClose:()=>void;onError:(e:string)=>void;onPresented?:()=>void}){
 const canvasRef=useRef<CanvasRef>(null),sessionRef=useRef<NativePresentationSession|null>(null);
 const handlers=useRef({onClose,onError,onPresented});handlers.current={onClose,onError,onPresented};
 // Garantia no compositor (thread de interface, driver nativo): a opacidade chega a 0 no prazo absoluto de 4 s
 // mesmo que um quadro do JavaScript atrase; o toque leva a 0 em até 360 ms.
 const envelope=useRef(new Animated.Value(1)).current,envAnim=useRef<Animated.CompositeAnimation|null>(null),tapRef=useRef<()=>void>(()=>{});
 const {width,height}=useWindowDimensions(),w=Math.min(width,height*9/16),h=w*16/9;
 useEffect(()=>{
  let cancelled=false,frame=0,deadline:ReturnType<typeof setTimeout>|undefined,renderer:T.WebGPURenderer|undefined,device:(GPUDevice & {destroy?:()=>void})|undefined,bitmap:ImageBitmap|undefined,photoTex:T.Texture|undefined,view:ReturnType<typeof createNakedEyeV2Scene>|undefined;
  const session=new NativePresentationSession();sessionRef.current=session;envelope.setValue(1);
  const stop=()=>{cancelAnimationFrame(frame);if(deadline!==undefined)clearTimeout(deadline);envAnim.current?.stop()};
  const close=()=>{if(!cancelled&&session.finish()){stop();handlers.current.onClose()}};
  const fail=(e:unknown)=>{if(!cancelled&&session.finish()){stop();handlers.current.onError(e instanceof Error?e.message:String(e))}};
  const fadeBy=(ms:number,duration:number)=>{envAnim.current?.stop();envAnim.current=Animated.sequence([Animated.delay(Math.max(0,ms)),Animated.timing(envelope,{toValue:0,duration:Math.max(1,duration),easing:Easing.inOut(Easing.quad),useNativeDriver:true})]);envAnim.current.start()};
  let tapped=false;
  tapRef.current=()=>{const now=performance.now();tapped=true;session.reveal(now);const start=session.startedAt;if(start!==null)fadeBy(0,Math.min(TAP_DISSOLVE_MS,Math.max(1,start+PRESENTATION_MS-now)))};
  const waitLayout=async()=>{for(let i=0;i<120&&!cancelled;i++){const context=canvasRef.current?.getContext('webgpu');if(context&&context.canvas.clientWidth>0&&context.canvas.clientHeight>0)return context;await new Promise<void>(resolve=>setTimeout(resolve,16))}throw Error('Superfície 3D indisponível')};
  async function init(){
   const ready=await preparar(asset);if(cancelled)return;
   const context=await waitLayout();const adapter=await navigator.gpu.requestAdapter();if(!adapter)throw Error('GPU nativa indisponível');
   const acquired=await adapter.requestDevice() as GPUDevice & {destroy?:()=>void};
   if(!acquired)throw Error('GPU device indisponível');
   if(cancelled){acquired.destroy?.();return}
   device=acquired;
   if(ready.photo){if(Math.abs(ready.photo.width/ready.photo.height-9/16)>.01)throw Error('Imagem fora da proporção 9:16');photoTex=photoTexture(ready.photo)}
   else{bitmap=await createImageBitmap(Uint8Array.from(asset.photo).buffer as unknown as Blob);if(cancelled){bitmap.close();return}
    if(Math.abs(bitmap.width/bitmap.height-9/16)>.01)throw Error('Imagem fora da proporção 9:16');photoTex=photoTexture(null,bitmap)}
   const canvas=context.canvas,ratio=Math.min(3,PixelRatio.get());
   canvas.width=Math.max(1,Math.round(canvas.clientWidth*ratio));canvas.height=Math.max(1,Math.round(canvas.clientHeight*ratio));
   renderer=new T.WebGPURenderer({canvas,context,device,alpha:true,antialias:true} as unknown as ConstructorParameters<typeof T.WebGPURenderer>[0]);
   renderer.setClearColor(0,0);renderer.setSize(canvas.width,canvas.height,false);
   view=createNakedEyeV2Scene(ready.prep,photoTex,{aspect:canvas.clientWidth/canvas.clientHeight,logicalWidth:canvas.clientWidth});
   await renderer.init();if(cancelled)return;
   const reduced=await AccessibilityInfo.isReduceMotionEnabled();if(cancelled)return;
   const render=()=>{
    if(cancelled||session.finished||!renderer||!view)return;
    try{
     const now=performance.now(),p=session.progress(now),seconds=session.startedAt===null?0:(now-session.startedAt)/1000;
     if(p>=1){close();return}
     view.setFrame({motion:motionAt(seconds,reduced?0:1),dissolve:p,reduced});
     renderer.render(view.scene,view.camera);context.present();
     if(session.present(performance.now())){deadline=setTimeout(close,PRESENTATION_MS);if(tapped)fadeBy(0,TAP_DISSOLVE_MS);else fadeBy(PRESENTATION_MS-700,700);handlers.current.onPresented?.()}
     if(!cancelled&&!session.finished)frame=requestAnimationFrame(render);
    }catch(e){fail(e)}
   };
   frame=requestAnimationFrame(render);
  }
  void init().catch(fail);
  return()=>{cancelled=true;session.finish();stop();if(sessionRef.current===session)sessionRef.current=null;view?.dispose();photoTex?.dispose();renderer?.dispose();bitmap?.close();device?.destroy?.()};
 },[asset]);
 return <View style={s.overlay}><Animated.View style={{width:w,height:h,opacity:envelope}}><Canvas ref={canvasRef} style={StyleSheet.absoluteFill}/><Pressable accessibilityRole="button" accessibilityLabel="Revelar texto" onPress={()=>tapRef.current()} style={StyleSheet.absoluteFill}/></Animated.View></View>;
}
const s=StyleSheet.create({overlay:{...StyleSheet.absoluteFill,zIndex:20,elevation:20,alignItems:'center',justifyContent:'center'}});
