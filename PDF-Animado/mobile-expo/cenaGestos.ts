import * as T from 'three';
import {cameraPosition,effectivelyVisible,type SceneDraft,type XYZ} from './sceneModel.ts';
import {objectGeometry,worldMatrix} from './sceneGeometry.ts';
export const CAMERA_FOV=45;
type View=SceneDraft['camera'];
const clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n));
const wrap=(deg:number)=>{const w=((deg+180)%360+360)%360-180;return w===-180?180:w};
/** Arrastar com um dedo: gira a câmera em volta do alvo (largura inteira da tela = 180°). */
export function orbitDrag(v:View,dx:number,dy:number,width:number,height:number):View{if(!(width>0&&height>0))return v;return {...v,azimuth:wrap(v.azimuth-dx/width*180),elevation:clamp(v.elevation+dy/height*120,-80,80)}}
/** Pinça: aproxima ou afasta mantendo o alvo; limites 2–40 da cena. */
export function pinchZoom(v:View,startDistance:number,startSpan:number,span:number):View{if(!(startSpan>0&&span>0))return v;return {...v,distance:clamp(startDistance*startSpan/span,2,40)}}
function lens(v:View,aspect:number){const c=new T.PerspectiveCamera(CAMERA_FOV,aspect,.1,100);c.position.set(...cameraPosition(v));c.lookAt(...(v.target??[0,0,0]));c.updateMatrixWorld();return c}
/** Dois dedos movendo juntos: desloca o alvo no plano da tela, acompanhando os dedos. */
export function panDrag(v:View,dx:number,dy:number,width:number,height:number):View{if(!(width>0&&height>0))return v;const c=lens(v,width/height),perPixel=2*v.distance*Math.tan(CAMERA_FOV*Math.PI/360)/height;const right=new T.Vector3().setFromMatrixColumn(c.matrixWorld,0),up=new T.Vector3().setFromMatrixColumn(c.matrixWorld,1);const t=new T.Vector3(...(v.target??[0,0,0])).addScaledVector(right,-dx*perPixel).addScaledVector(up,dy*perPixel);return {...v,target:t.toArray().map(n=>clamp(n,-40,40)) as XYZ}}
export type Touch={x:number;y:number};
export const span=(a:Touch,b:Touch)=>Math.hypot(a.x-b.x,a.y-b.y);
export const middle=(a:Touch,b:Touch):Touch=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
/** Toque curto e quase parado = seleção. */
export function isTap(durationMs:number,dx:number,dy:number){return durationMs<350&&Math.hypot(dx,dy)<10}
/** Seleção por toque: raio da câmera contra as malhas reais transformadas; devolve o objeto mais próximo. */
export function pickObject(s:SceneDraft,x:number,y:number,width:number,height:number):string|null{if(!(width>0&&height>0))return null;const c=lens(s.camera,width/height),ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(x/width*2-1,-(y/height)*2+1),c);let best:{id:string;d:number}|null=null;
 for(const o of s.objects){if(o.shape==='group'||!effectivelyVisible(s,o))continue;const g=objectGeometry(o,s.detail);if(!g)continue;try{const m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));m.applyMatrix4(worldMatrix(s,o));m.updateMatrixWorld(true);const hit=ray.intersectObject(m,false)[0];if(hit&&(!best||hit.distance<best.d))best={id:o.id,d:hit.distance};(m.material as T.Material).dispose()}finally{g.dispose()}}
 return best?.id??null}
/** Eixos locais X/Y/Z do objeto selecionado (ou do agrupador), no mundo. */
export function selectionAxes(s:SceneDraft,id:string):{origin:XYZ;x:XYZ;y:XYZ;z:XYZ}|null{const o=s.objects.find(x=>x.id===id);if(!o||!effectivelyVisible(s,o))return null;const m=worldMatrix(s,o),origin=new T.Vector3().setFromMatrixPosition(m);let radius=.8;
 const members=o.shape==='group'?s.objects.filter(x=>{let p=x.parent;while(p){if(p===o.id)return true;p=s.objects.find(y=>y.id===p)?.parent}return false}):[o];const box=new T.Box3();for(const x of members){const g=objectGeometry(x,s.detail);if(!g)continue;try{g.computeBoundingBox();box.union(g.boundingBox!.clone().applyMatrix4(worldMatrix(s,x)))}finally{g.dispose()}}if(!box.isEmpty())radius=Math.max(.5,box.getBoundingSphere(new T.Sphere()).radius*1.15);
 const axis=(i:number)=>origin.clone().addScaledVector(new T.Vector3().setFromMatrixColumn(m,i).normalize(),radius).toArray() as XYZ;return {origin:origin.toArray() as XYZ,x:axis(0),y:axis(1),z:axis(2)}}
/** Projeta um ponto do mundo para pixels do viewport (null se atrás da câmera). */
export function projectPoint(v:View,p:XYZ,width:number,height:number):Touch|null{const c=lens(v,width/height),q=new T.Vector3(...p).project(c);if(q.z>1||q.z<-1)return null;return {x:(q.x+1)/2*width,y:(1-q.y)/2*height}}
