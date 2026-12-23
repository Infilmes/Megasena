// Ferramentas Mover / Rotacionar / Escalar da tela Criar em 3D (lógica pura, testável em node:test).
// O dedo arrasta no próprio viewport; o deslocamento em pixels vira mudança no objeto selecionado.
import * as T from 'three';
import {cameraPosition,type SceneDraft,type SceneObject,type XYZ} from './sceneModel.ts';
import {worldMatrix} from './sceneGeometry.ts';
import {CAMERA_FOV} from './cenaGestos.ts';
export type Ferramenta3D='selecionar'|'mover'|'rotacionar'|'escalar';
export const FERRAMENTAS_3D:readonly Ferramenta3D[]=['selecionar','mover','rotacionar','escalar'];
export const NOME_FERRAMENTA:Record<Ferramenta3D,string>={selecionar:'Selecionar',mover:'Mover',rotacionar:'Rotacionar',escalar:'Escalar'};
type View=SceneDraft['camera'];
const clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n));
const limpo=(n:number)=>Math.round(n*1000)/1000;
const giro=(deg:number)=>{const w=((deg+180)%360+360)%360-180;return limpo(w===-180?180:w)};
/** Mover: o objeto acompanha o dedo no plano da tela, na profundidade em que está. Respeita o grupo (posição local). */
export function moverArrasto(s:SceneDraft,o:SceneObject,dx:number,dy:number,width:number,height:number):XYZ{
 if(!(width>0&&height>0))return o.position;
 const c=new T.PerspectiveCamera(CAMERA_FOV,width/height,.1,100);c.position.set(...cameraPosition(s.camera));c.lookAt(...(s.camera.target??[0,0,0]));c.updateMatrixWorld();
 const mundo=worldMatrix(s,o),onde=new T.Vector3().setFromMatrixPosition(mundo);
 const prof=Math.max(.5,onde.clone().sub(c.position).dot(new T.Vector3().setFromMatrixColumn(c.matrixWorld,2).negate()));
 const porPixel=2*prof*Math.tan(CAMERA_FOV*Math.PI/360)/height;
 const direita=new T.Vector3().setFromMatrixColumn(c.matrixWorld,0),cima=new T.Vector3().setFromMatrixColumn(c.matrixWorld,1);
 const destino=onde.clone().addScaledVector(direita,dx*porPixel).addScaledVector(cima,-dy*porPixel);
 // de mundo para o espaço do pai (grupo), para que o objeto não salte
 const pai=o.parent?s.objects.find(x=>x.id===o.parent):undefined;
 const inv=pai?worldMatrix(s,pai).invert():new T.Matrix4();
 const a=onde.clone().applyMatrix4(inv),b=destino.applyMatrix4(inv),d=b.sub(a);
 return [limpo(clamp(o.position[0]+d.x,-20,20)),limpo(clamp(o.position[1]+d.y,-20,20)),limpo(clamp(o.position[2]+d.z,-20,20))];
}
/** Rotacionar: arrastar para o lado gira em Y; para cima/baixo gira em X (largura inteira = 180°). */
export function rotacionarArrasto(o:SceneObject,dx:number,dy:number,width:number,height:number):XYZ{
 if(!(width>0&&height>0))return o.rotation;
 return [giro(o.rotation[0]+dy/height*180),giro(o.rotation[1]+dx/width*180),o.rotation[2]];
}
/** Escalar: arrastar para cima ou para a direita aumenta, para baixo ou esquerda diminui (proporcional nos 3 eixos). */
export function escalarArrasto(o:SceneObject,dx:number,dy:number,width:number,height:number):XYZ{
 if(!(width>0&&height>0))return o.scale;
 const f=Math.exp((dx/width-dy/height)*2);
 return o.scale.map(v=>limpo(clamp(v*f,.01,10))) as XYZ;
}
/** Aplica a ferramenta ao objeto. Devolve o pedaço a editar, ou null para "Selecionar". */
export function aplicarFerramenta(f:Ferramenta3D,s:SceneDraft,o:SceneObject,dx:number,dy:number,width:number,height:number):Partial<Pick<SceneObject,'position'|'rotation'|'scale'>>|null{
 if(f==='mover')return {position:moverArrasto(s,o,dx,dy,width,height)};
 if(f==='rotacionar')return {rotation:rotacionarArrasto(o,dx,dy,width,height)};
 if(f==='escalar')return {scale:escalarArrasto(o,dx,dy,width,height)};
 return null;
}
/** Modo objeto: o toque escolhe o objeto inteiro (o grupo mais alto, como o Livro 3D) em vez da peça. */
export function objetoInteiro(s:SceneDraft,id:string):string{let atual=s.objects.find(o=>o.id===id),guarda=0;while(atual?.parent&&guarda++<8){const p=s.objects.find(o=>o.id===atual!.parent);if(!p)break;atual=p}return atual?.id??id}
