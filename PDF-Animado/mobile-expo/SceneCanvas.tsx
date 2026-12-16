import React,{useEffect,useRef} from 'react';
import {View,StyleSheet,PixelRatio} from 'react-native';
import {Canvas,type CanvasRef,requestAnimationFrame,cancelAnimationFrame} from 'react-native-webgpu';
import * as T from 'three/webgpu';
import {objectGeometry,texturedFaces} from './sceneGeometry';
import {cameraPosition,type SceneDraft,type SceneObject} from './sceneModel';
import {sceneOrbitCamera} from './sceneOrbit';
import {selectionAxes,CAMERA_FOV} from './cenaGestos';
import {textureBytes} from './cenaArquivos';
type View3D=SceneDraft['camera'];
/** Comandos que a tela pede ao renderizador: captura de um quadro RGBA (linhas de cima para baixo). */
export type SceneCanvasController={capture:(width:number,height:number,view?:View3D)=>Promise<Uint8Array>};
export default function SceneCanvas({draft,liveCamera=null,selectedId='',orbitStartedAt=null,height=330,controllerRef,onReady,onError,children}:{draft:SceneDraft;liveCamera?:View3D|null;selectedId?:string;orbitStartedAt?:number|null;height?:number;controllerRef?:React.MutableRefObject<SceneCanvasController|null>;onReady:()=>void;onError:(e:string)=>void;children?:React.ReactNode}){
 const ref=useRef<CanvasRef>(null),current=useRef(draft),live=useRef(liveCamera),selection=useRef(selectedId),orbit=useRef(orbitStartedAt),callbacks=useRef({onReady,onError});current.current=draft;live.current=liveCamera;selection.current=selectedId;orbit.current=orbitStartedAt;callbacks.current={onReady,onError};
 useEffect(()=>{let closed=false,frame=0,dirty=true,renderer:T.WebGPURenderer|undefined,device:(GPUDevice&{destroy?:()=>void})|undefined,lastObjects:SceneObject[]|undefined,lastDetail='',lastAxes='',lastKey='',gen=0,nodes:T.Object3D[]=[],axes:T.Object3D|undefined;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(CAMERA_FOV,1,.1,100),ambient=new T.AmbientLight(0xffffff,.65),light=new T.DirectionalLight(0xffffff,2),rim=new T.DirectionalLight(0xbfefff,.3);scene.background=new T.Color('#102b40');light.position.set(3,5,5);rim.position.set(-4,3,-4);scene.add(ambient,light,rim);
 const textures=new Map<string,Promise<T.Texture>>();
 function texture(uri:string){let t=textures.get(uri);if(!t){t=(async()=>{const bytes=await textureBytes(uri);const bitmap=await createImageBitmap(bytes);const tex=new T.Texture(bitmap as unknown as HTMLImageElement);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;tex.needsUpdate=true;return tex})();textures.set(uri,t);t.catch(e=>{textures.delete(uri);if(!closed)callbacks.current.onError('Textura não carregada: '+String(e))})}return t}
 function disposeNode(n:T.Object3D){n.traverse(x=>{const m=x as T.Mesh;if(m.isMesh||(x as T.Line).isLine){m.geometry?.dispose();(Array.isArray(m.material)?m.material:[m.material]).forEach(mat=>mat?.dispose())}})}
 function disposeNodes(){for(const n of nodes){n.removeFromParent();disposeNode(n)}nodes=[]}
 function material(o:SceneObject,textured:boolean){const mat=new T.MeshStandardMaterial({color:textured?'#ffffff':o.color,metalness:o.metalness,roughness:o.roughness,side:T.DoubleSide,transparent:!!o.transparent,alphaTest:o.transparent?.05:0});return mat}
 function build(next:SceneDraft){disposeNodes();const myGen=++gen;const made=new Map<string,T.Object3D>();
  for(const o of next.objects){let node:T.Object3D;const g=objectGeometry(o,next.detail);if(!g)node=new T.Group();else{const faces=o.texture?texturedFaces(o.shape,o.texture.face):[];let mats:T.MeshStandardMaterial|T.MeshStandardMaterial[];let mapped:T.MeshStandardMaterial[]=[];
    if(faces==='all'){mats=material(o,true);mapped=[mats]}else if(faces.length){mats=[0,1,2,3,4,5].map(i=>material(o,faces.includes(i)));mapped=faces.map(i=>(mats as T.MeshStandardMaterial[])[i])}else mats=material(o,false);
    node=new T.Mesh(g,mats);if(o.texture&&mapped.length){const {uri,repeat}=o.texture;void texture(uri).then(tex=>{if(closed||myGen!==gen)return;const t=repeat&&repeat!==1?tex.clone():tex;if(t!==tex){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(repeat!,repeat!);t.needsUpdate=true}for(const m of mapped){m.map=t;m.needsUpdate=true}dirty=true}).catch(()=>{})}}
   node.name=o.id;node.visible=o.visible;node.position.set(...o.position);node.rotation.set(o.rotation[0]*Math.PI/180,o.rotation[1]*Math.PI/180,o.rotation[2]*Math.PI/180);node.scale.set(...o.scale);made.set(o.id,node)}
  for(const o of next.objects){const node=made.get(o.id)!,parent=o.parent?made.get(o.parent):undefined;(parent??scene).add(node);if(!parent)nodes.push(node)}
  lastObjects=next.objects;lastDetail=next.detail;lastAxes='';dirty=true}
 function updateAxes(next:SceneDraft,id:string){const key=id+'|'+gen;if(key===lastAxes)return;lastAxes=key;if(axes){axes.removeFromParent();disposeNode(axes);axes=undefined}const a=id?selectionAxes(next,id):null;if(!a){dirty=true;return}const group=new T.Group();
  for(const [end,color] of [[a.x,'#ff3b3b'],[a.y,'#3bd16f'],[a.z,'#3b7bff']] as const){const geo=new T.BufferGeometry().setFromPoints([new T.Vector3(...a.origin),new T.Vector3(...end)]);const line=new T.Line(geo,new T.LineBasicMaterial({color,depthTest:false,transparent:true}));line.renderOrder=999;group.add(line);
   const tip=new T.Mesh(new T.SphereGeometry(.05,10,6),new T.MeshBasicMaterial({color,depthTest:false,transparent:true}));tip.position.set(...end);tip.renderOrder=999;group.add(tip)}
  axes=group;scene.add(group);dirty=true}
 function aim(view:View3D){camera.position.set(...cameraPosition(view));camera.lookAt(...(view.target??[0,0,0]));camera.updateMatrixWorld()}
 function applyLights(next:SceneDraft){const l=next.lighting;ambient.intensity=l.ambient;light.intensity=l.directional;light.visible=l.mainVisible!==false;rim.intensity=l.rim??.3;rim.visible=l.rimVisible!==false}
 function view(next:SceneDraft){const base=live.current??next.camera,start=orbit.current;return start!==null?sceneOrbitCamera(base,performance.now()-start):base}
 async function init(){let context;for(let i=0;i<120&&!closed;i++){context=ref.current?.getContext('webgpu');if(context&&context.canvas.clientWidth>0&&context.canvas.clientHeight>0)break;await new Promise<void>(r=>setTimeout(r,16))}if(closed)return;if(!context)throw Error('Superfície 3D indisponível.');const adapter=await navigator.gpu.requestAdapter();if(!adapter)throw Error('GPU indisponível.');const d=await adapter.requestDevice();if(closed){d.destroy?.();return}device=d;const canvas=context.canvas;renderer=new T.WebGPURenderer({canvas,context,device,antialias:true} as unknown as ConstructorParameters<typeof T.WebGPURenderer>[0]);await renderer.init();if(closed){renderer.dispose();return}let ready=false,capturing=false;
 if(controllerRef)controllerRef.current={capture:async(w,h,v)=>{if(!renderer||closed)throw Error('Renderizador 3D fechado.');if(capturing)throw Error('Captura em andamento.');capturing=true;const rt=new T.RenderTarget(w,h,{depthBuffer:true});const lens=new T.PerspectiveCamera(CAMERA_FOV,w/h,.1,100);const next=current.current,vw=v??view(next);lens.position.set(...cameraPosition(vw));lens.lookAt(...(vw.target??[0,0,0]));lens.updateMatrixWorld();
   const hidden=axes?.visible;if(axes)axes.visible=false;const previous=renderer.getOutputRenderTarget();try{if(next.objects!==lastObjects||next.detail!==lastDetail)build(next);applyLights(next);await Promise.allSettled([...textures.values()]);renderer.setRenderTarget(null);renderer.setOutputRenderTarget(rt);renderer.render(scene,lens);const px=await renderer.readRenderTargetPixelsAsync(rt,0,0,w,h);return new Uint8Array(px.buffer,px.byteOffset,px.byteLength).slice()}finally{renderer.setOutputRenderTarget(previous);if(axes)axes.visible=hidden??true;rt.dispose();capturing=false;dirty=true}}};
 const render=()=>{if(closed||!renderer)return;try{const next=current.current,ratio=Math.min(2,PixelRatio.get()),w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio));if(canvas.width!==w||canvas.height!==h||!ready){canvas.width=w;canvas.height=h;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();dirty=true}
  if(!capturing){if(next.objects!==lastObjects||next.detail!==lastDetail)build(next);updateAxes(next,selection.current);applyLights(next);const vw=view(next),key=JSON.stringify([vw,next.lighting,selection.current]);if(key!==lastKey){lastKey=key;aim(vw);dirty=true}
   if(dirty){dirty=false;renderer.render(scene,camera);context.present();if(!ready){ready=true;callbacks.current.onReady()}}}frame=requestAnimationFrame(render)}catch(e){callbacks.current.onError(String(e))}};frame=requestAnimationFrame(render)}
 void init().catch(e=>{if(!closed)callbacks.current.onError(String(e))});return()=>{closed=true;if(controllerRef)controllerRef.current=null;cancelAnimationFrame(frame);disposeNodes();if(axes)disposeNode(axes);for(const t of textures.values())void t.then(x=>x.dispose()).catch(()=>{});renderer?.dispose();device?.destroy?.()}
 },[]);
 return <View style={[s.wrap,{height}]}><Canvas ref={ref} style={StyleSheet.absoluteFill}/>{children}</View>
}
const s=StyleSheet.create({wrap:{width:'100%',backgroundColor:'#102b40',borderRadius:14,overflow:'hidden'}});
