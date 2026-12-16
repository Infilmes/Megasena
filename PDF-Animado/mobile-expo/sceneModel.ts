import {validateObjMesh,type ObjMesh} from './objMesh.ts';
import {validarRelevo,type Relevo} from './relevo3D.ts';
export type PrimitiveShape='cube'|'sphere'|'cylinder'|'cone'|'plane';
/** group: agrupador sem malha própria (ex.: Livro 3D); text: texto 3D extrudado; image: plano com imagem; relief: objeto 3D com IA (foto + profundidade neural). */
export type Shape=PrimitiveShape|'obj'|'group'|'text'|'image'|'relief';
export type XYZ=[number,number,number];
/** Mapa de imagem do material. uri: arquivo local copiado para Documentos (file:///) ou recurso embutido (bundle:capa|bundle:contracapa|bundle:logo). face: em caixas, só a frente (+Z) ou só o verso (−Z). */
export type SceneTexture={uri:string;face:'all'|'front'|'back';repeat?:number};
export type SceneObject={id:string;name:string;shape:Shape;mesh?:ObjMesh;visible:boolean;position:XYZ;rotation:XYZ;scale:XYZ;color:string;metalness:number;roughness:number;parent?:string;text?:string;imageAspect?:number;texture?:SceneTexture;transparent?:boolean;relief?:Relevo};
export type SceneLighting={ambient:number;directional:number;rim?:number;mainVisible?:boolean;rimVisible?:boolean;cameraName?:string};
export type SceneDraft={version:1;objects:SceneObject[];camera:{azimuth:number;elevation:number;distance:number;target?:XYZ};lighting:SceneLighting;detail:'fast'|'detailed'};
export const shapes:PrimitiveShape[]=['cube','sphere','cylinder','cone','plane'];
export const bundledTextures=['bundle:capa','bundle:contracapa','bundle:logo'] as const;
export const MAX_SCENE_OBJECTS=32,MAX_TEXT_LENGTH=60;
const range=(n:unknown,min:number,max:number):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const xyz=(a:unknown,min:number,max:number)=>Array.isArray(a)&&a.length===3&&a.every(n=>range(n,min,max));
export function validTextureUri(uri:unknown):uri is string{return typeof uri==='string'&&((bundledTextures as readonly string[]).includes(uri)||(uri.startsWith('file:///')&&uri.length<=2048&&!uri.includes('..')&&/\.(png|jpe?g)$/i.test(uri)))}
export function validText(text:unknown):text is string{return typeof text==='string'&&text.trim().length>0&&Array.from(text).length<=MAX_TEXT_LENGTH&&!/[\x00-\x1f\x7f]/.test(text)}
export function validateScene(s:SceneDraft):SceneDraft{
 const l=s?.lighting;
 if(!s||s.version!==1||!Array.isArray(s.objects)||s.objects.length>MAX_SCENE_OBJECTS||!s.camera||!range(s.camera.azimuth,-360,360)||!range(s.camera.elevation,-80,80)||!range(s.camera.distance,2,40)||(s.camera.target!==undefined&&!xyz(s.camera.target,-40,40))||!l||!range(l.ambient,0,3)||!range(l.directional,0,5)||(l.rim!==undefined&&!range(l.rim,0,5))||(l.mainVisible!==undefined&&typeof l.mainVisible!=='boolean')||(l.rimVisible!==undefined&&typeof l.rimVisible!=='boolean')||(l.cameraName!==undefined&&(typeof l.cameraName!=='string'||!l.cameraName.trim()||l.cameraName.length>60))||!['fast','detailed'].includes(s.detail))throw Error('Cena 3D inválida.');
 const seen=new Map<string,SceneObject>();
 for(const o of s.objects){if(!o||typeof o.id!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(o.id)||seen.has(o.id)||typeof o.name!=='string'||!o.name.trim()||o.name.length>120||!(o.shape==='obj'||o.shape==='group'||o.shape==='text'||o.shape==='image'||o.shape==='relief'||shapes.includes(o.shape as PrimitiveShape))||typeof o.visible!=='boolean'||!xyz(o.position,-20,20)||!xyz(o.rotation,-360,360)||!xyz(o.scale,.01,10)||typeof o.color!=='string'||!/^#[a-fA-F0-9]{6}$/.test(o.color)||!range(o.metalness,0,1)||!range(o.roughness,.05,1)||(o.transparent!==undefined&&typeof o.transparent!=='boolean'))throw Error('Objeto 3D inválido.');
  if(o.shape==='obj')validateObjMesh(o.mesh);else if(o.mesh!==undefined)throw Error('Geometria inesperada.');
  if(o.shape==='text'){if(!validText(o.text))throw Error('Texto 3D inválido (1 a '+MAX_TEXT_LENGTH+' caracteres).')}else if(o.text!==undefined)throw Error('Texto inesperado.');
  if(o.shape==='image'||o.shape==='relief'){if(!range(o.imageAspect,.05,20)||!o.texture)throw Error('Imagem 3D inválida.')}else if(o.imageAspect!==undefined)throw Error('Proporção inesperada.');
  if(o.shape==='relief')validarRelevo(o.relief);else if(o.relief!==undefined)throw Error('Relevo inesperado.');
  if(o.texture!==undefined){const t=o.texture;if(!t||!validTextureUri(t.uri)||!['all','front','back'].includes(t.face)||(t.repeat!==undefined&&!range(t.repeat,.1,20))||o.shape==='group')throw Error('Textura inválida.')}
  if(o.parent!==undefined&&(typeof o.parent!=='string'||o.parent===o.id))throw Error('Hierarquia inválida.');
  seen.set(o.id,o)}
 // Pai precisa existir e ser agrupador; sem ciclos; no máximo 4 níveis.
 for(const o of s.objects){let p=o.parent,depth=0;while(p!==undefined){const parent=seen.get(p);if(!parent||parent.shape!=='group'||++depth>4)throw Error('Hierarquia inválida.');p=parent.parent}}
 return s}
export function blankScene():SceneDraft{return {version:1,objects:[],camera:{azimuth:40,elevation:25,distance:7},lighting:{ambient:.65,directional:2},detail:'detailed'}}
const base=(id:string,name:string,shape:Shape):SceneObject=>({id,name,shape,visible:true,position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#33d6ba',metalness:0,roughness:.5});
export function addSceneObject(s:SceneDraft,id:string,shape:PrimitiveShape){return validateScene({...s,objects:[...s.objects,base(id,shape,shape)]})}
export function addTextObject(s:SceneDraft,id:string,text:string){if(!validText(text))throw Error('Digite de 1 a '+MAX_TEXT_LENGTH+' caracteres.');return validateScene({...s,objects:[...s.objects,{...base(id,'Texto: '+text.slice(0,40),'text'),text,color:'#d4af37',metalness:.6,roughness:.3,scale:[.6,.6,.6]}]})}
export function addImageObject(s:SceneDraft,id:string,name:string,uri:string,aspect:number){if(!validTextureUri(uri))throw Error('Imagem local inválida.');return validateScene({...s,objects:[...s.objects,{...base(id,name.slice(0,120)||'Imagem','image'),imageAspect:Math.min(20,Math.max(.05,aspect)),texture:{uri,face:'all'},color:'#ffffff',transparent:true}]})}
/** Objeto 3D com IA: a foto vira textura e a profundidade neural vira o relevo da malha. */
export function addReliefObject(s:SceneDraft,id:string,name:string,uri:string,aspect:number,relief:Relevo){if(!validTextureUri(uri))throw Error('Foto local inválida.');return validateScene({...s,objects:[...s.objects,{...base(id,name.slice(0,120)||'Objeto 3D com IA','relief'),imageAspect:Math.min(20,Math.max(.05,aspect)),texture:{uri,face:'all'},relief:validarRelevo(relief),color:'#ffffff',roughness:.8}]})}
export function editSceneObject(s:SceneDraft,id:string,patch:Partial<Omit<SceneObject,'id'>>){if(!s.objects.some(o=>o.id===id))throw Error('Objeto ausente.');return validateScene({...s,objects:s.objects.map(o=>{if(o.id!==id)return o;const next={...o,...patch};for(const [k,v] of Object.entries(patch))if(v===undefined)delete (next as Record<string,unknown>)[k];return next})})}
/** Remove o objeto e, se for agrupador, todos os descendentes. */
export function removeSceneObject(s:SceneDraft,id:string){const gone=new Set([id]);let grew=true;while(grew){grew=false;for(const o of s.objects)if(o.parent&&gone.has(o.parent)&&!gone.has(o.id)){gone.add(o.id);grew=true}}return validateScene({...s,objects:s.objects.filter(o=>!gone.has(o.id))})}
/** Visível de fato: o próprio objeto e todos os agrupadores acima dele. */
export function effectivelyVisible(s:SceneDraft,o:SceneObject){let cur:SceneObject|undefined=o,guard=0;while(cur&&guard++<6){if(!cur.visible)return false;cur=cur.parent?s.objects.find(x=>x.id===cur!.parent):undefined}return true}
/** Profundidade na hierarquia (0 = raiz), para recuo na lista. */
export function hierarchyDepth(s:SceneDraft,o:SceneObject){let d=0,p=o.parent;while(p&&d<5){d++;p=s.objects.find(x=>x.id===p)?.parent}return d}
/** Ordem de exibição: cada agrupador seguido dos seus filhos. */
export function hierarchyOrder(s:SceneDraft):SceneObject[]{const out:SceneObject[]=[];const visit=(parent:string|undefined)=>{for(const o of s.objects)if(o.parent===parent){out.push(o);if(o.shape==='group')visit(o.id)}};visit(undefined);return out}
export function cameraPosition(c:SceneDraft['camera']):XYZ{const a=c.azimuth*Math.PI/180,e=c.elevation*Math.PI/180;const target=c.target??[0,0,0];return [target[0]+c.distance*Math.cos(e)*Math.sin(a),target[1]+c.distance*Math.sin(e),target[2]+c.distance*Math.cos(e)*Math.cos(a)]}

export function addImportedMesh(s:SceneDraft,id:string,name:string,mesh:ObjMesh){const o:SceneObject={...base(id,name,'obj'),mesh:validateObjMesh(mesh)};return validateScene({...s,objects:[...s.objects,o]})}
