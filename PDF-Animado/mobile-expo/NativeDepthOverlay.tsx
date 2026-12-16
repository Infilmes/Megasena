import React,{useEffect,useRef} from 'react';
import {View,Pressable,StyleSheet,PixelRatio,useWindowDimensions,AccessibilityInfo} from 'react-native';
import {Canvas,type CanvasRef,requestAnimationFrame,cancelAnimationFrame} from 'react-native-webgpu';
import * as T from 'three/webgpu';
import {depthAt,motionAt,projectedScale} from '../packages/visual-engine/src/nakedEyeMath';
import {PRESENTATION_MS} from '../packages/visual-engine/src/presentation';
import {NativePresentationSession} from './nativePresentationSession';
import type {NativeIllustration} from './nativeIllustration';

// The native surface uses actual neural mesh geometry; its only state is visual.
// It never calls the audio player and never creates a network request.
export function NativeDepthOverlay({asset,onClose,onError,onPresented}:{asset:NativeIllustration;onClose:()=>void;onError:(e:string)=>void;onPresented?:()=>void}){
 const canvasRef=useRef<CanvasRef>(null),sessionRef=useRef<NativePresentationSession|null>(null);
 const handlers=useRef({onClose,onError,onPresented});handlers.current={onClose,onError,onPresented};
 const {width,height}=useWindowDimensions(),w=Math.min(width,height*9/16),h=w*16/9;
 useEffect(()=>{
  let cancelled=false,frame=0,deadline:ReturnType<typeof setTimeout>|undefined,renderer:T.WebGPURenderer|undefined,device:(GPUDevice & {destroy?:()=>void})|undefined,bitmap:ImageBitmap|undefined,texture:T.Texture|undefined,alpha:T.DataTexture|undefined,geometry:T.PlaneGeometry|undefined,material:T.MeshBasicMaterial|undefined;
  const session=new NativePresentationSession();sessionRef.current=session;
  const stop=()=>{cancelAnimationFrame(frame);if(deadline!==undefined)clearTimeout(deadline)};
  const close=()=>{if(!cancelled&&session.finish()){stop();handlers.current.onClose()}};
  const fail=(e:unknown)=>{if(!cancelled&&session.finish()){stop();handlers.current.onError(e instanceof Error?e.message:String(e))}};
  const waitLayout=async()=>{for(let i=0;i<120&&!cancelled;i++){const context=canvasRef.current?.getContext('webgpu');if(context&&context.canvas.clientWidth>0&&context.canvas.clientHeight>0)return context;await new Promise<void>(resolve=>setTimeout(resolve,16))}throw Error('Superfície 3D indisponível')};
  async function init(){
   const context=await waitLayout();const adapter=await navigator.gpu.requestAdapter();if(!adapter)throw Error('GPU nativa indisponível');
   const acquired=await adapter.requestDevice() as GPUDevice & {destroy?:()=>void};
   if(!acquired)throw Error('GPU device indisponível');
   if(cancelled){acquired.destroy?.();return}
   device=acquired;
   const bytes=Uint8Array.from(asset.photo).buffer;
   bitmap=await createImageBitmap(bytes as unknown as Blob);
   if(cancelled){bitmap.close();return}
   if(Math.abs(bitmap.width/bitmap.height-9/16)>.01)throw Error('Imagem fora da proporção 9:16');
   const canvas=context.canvas;const ratio=Math.min(2,PixelRatio.get());
   canvas.width=Math.max(1,Math.round(canvas.clientWidth*ratio));canvas.height=Math.max(1,Math.round(canvas.clientHeight*ratio));
   renderer=new T.WebGPURenderer({canvas,context,device,alpha:true,antialias:true} as unknown as ConstructorParameters<typeof T.WebGPURenderer>[0]);
   renderer.setClearColor(0,0);renderer.setSize(canvas.width,canvas.height,false);
   texture=new T.Texture(bitmap);texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true;
   const mask=new Uint8Array(72*128*4);mask.fill(255);
   alpha=new T.DataTexture(mask,72,128,T.RGBAFormat);alpha.needsUpdate=true;alpha.minFilter=T.LinearFilter;alpha.magFilter=T.LinearFilter;
   geometry=new T.PlaneGeometry(2,2,72,128);
   const position=geometry.getAttribute('position'),uv=geometry.getAttribute('uv'),base=Float32Array.from(position.array),depths=new Float32Array(position.count);
   for(let i=0;i<position.count;i++)depths[i]=depthAt(asset.depth,uv.getX(i),1-uv.getY(i));
   material=new T.MeshBasicMaterial({map:texture,alphaMap:alpha,transparent:true,depthWrite:false,side:T.DoubleSide});
   const mesh=new T.Mesh(geometry,material);mesh.frustumCulled=false;
   const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,10);camera.position.z=2;scene.add(mesh);
   await renderer.init();if(cancelled){renderer.dispose();return;}
   const reduced=await AccessibilityInfo.isReduceMotionEnabled();if(cancelled)return;
   const render=()=>{
    if(cancelled||session.finished||!renderer||!geometry||!alpha||!material)return;
    try{
     const now=performance.now(),p=session.progress(now),motion=motionAt(session.startedAt===null?0:(now-session.startedAt)/1000,reduced?0:1);
     if(p>=1){close();return}
     for(let i=0;i<position.count;i++){
      const d=depths[i],scale=projectedScale(d,motion.advance);
      position.setXYZ(i,(base[3*i]*1.035+motion.x*d)*scale,(base[3*i+1]*1.035+motion.y*d)*scale,d*.4);
     }
     position.needsUpdate=true;
     // Coherent moving cloud erosion, not a uniform cut; native renderer remains independent of audio.
     for(let y=0;y<128;y++)for(let x=0;x<72;x++){const v=y/127,cloud=.18*Math.sin(x*.21+v*9+p*4)+.1*Math.sin(x*.53-v*18-p*3);const edge=v+cloud;const keep=reduced?1-p:Math.max(0,Math.min(1,(edge-(-.35+1.7*p)+.06)/.22));const value=p===0?255:Math.round(255*keep),i=(y*72+x)*4;mask[i]=mask[i+1]=mask[i+2]=mask[i+3]=value}
     alpha.needsUpdate=true;renderer.render(scene,camera);context.present();
     if(session.present(performance.now())){deadline=setTimeout(close,PRESENTATION_MS);handlers.current.onPresented?.()}
     if(!cancelled&&!session.finished)frame=requestAnimationFrame(render);
    }catch(e){fail(e)}
   };
   frame=requestAnimationFrame(render);
  }
  void init().catch(fail);
  return()=>{cancelled=true;session.finish();stop();if(sessionRef.current===session)sessionRef.current=null;geometry?.dispose();material?.dispose();texture?.dispose();alpha?.dispose();renderer?.dispose();bitmap?.close();device?.destroy?.()};
 },[asset]);
 return <View style={s.overlay}><View style={{width:w,height:h}}><Canvas ref={canvasRef} style={StyleSheet.absoluteFill}/><Pressable accessibilityRole="button" accessibilityLabel="Revelar texto" onPress={()=>sessionRef.current?.reveal(performance.now())} style={StyleSheet.absoluteFill}/></View></View>;
}
const s=StyleSheet.create({overlay:{...StyleSheet.absoluteFill,zIndex:20,elevation:20,alignItems:'center',justifyContent:'center'}});
