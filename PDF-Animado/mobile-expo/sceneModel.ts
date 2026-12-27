import {validateObjMesh,type ObjMesh} from './objMesh.ts';
import {validarRelevo,type Relevo} from './relevo3D.ts';
import {Matrix4,Euler,Quaternion,Vector3} from 'three';
export type PrimitiveShape='cube'|'sphere'|'cylinder'|'cone'|'plane';
/** group: agrupador sem malha própria (ex.: Livro 3D); text: texto 3D extrudado; image: plano com imagem; relief: objeto 3D com IA (foto + profundidade neural). */
export type Shape=PrimitiveShape|'obj'|'group'|'text'|'image'|'relief';
export type XYZ=[number,number,number];
/** Mapa de imagem do material. uri: arquivo local copiado para Documentos (file:///) ou recurso embutido (bundle:capa|bundle:contracapa|bundle:logo). face: em caixas, só a frente (+Z) ou só o verso (−Z). */
export type SceneTexture={uri:string;face:'all'|'front'|'back';repeat?:number};
export type SceneObject={id:string;name:string;shape:Shape;mesh?:ObjMesh;visible:boolean;position:XYZ;rotation:XYZ;scale:XYZ;color:string;metalness:number;roughness:number;parent?:string;text?:string;imageAspect?:number;texture?:SceneTexture;transparent?:boolean;relief?:Relevo;emissive?:number};
/** Luzes: intensidade, visibilidade, cor (#rrggbb) e direção (azimute/elevação em graus, de onde a luz vem). */
export type SceneLighting={ambient:number;directional:number;rim?:number;mainVisible?:boolean;rimVisible?:boolean;cameraName?:string;ambientColor?:string;mainColor?:string;rimColor?:string;mainAzimuth?:number;mainElevation?:number;rimAzimuth?:number;rimElevation?:number};
export const LIGHT_DEFAULTS={mainColor:'#ffffff',rimColor:'#bfefff',ambientColor:'#ffffff',mainAzimuth:31,mainElevation:41,rimAzimuth:-135,rimElevation:28} as const;
export type SceneDraft={version:1;objects:SceneObject[];camera:{azimuth:number;elevation:number;distance:number;target?:XYZ};lighting:SceneLighting;detail:'fast'|'detailed';render?:SceneRender;/** Qualidade da imagem (sceneQualidade.ts). Sem o campo: segue detail. */quality?:'baixa'|'media'|'alta'};
/** Renderização: 'fast' = a atual (leve); 'realistic' = sombras suaves, luz de céu/reflexo, tons de cinema e resolução maior. Fica salva na cena. */
export type SceneRender='fast'|'realistic';
export const shapes:PrimitiveShape[]=['cube','sphere','cylinder','cone','plane'];
export const bundledTextures=['bundle:capa','bundle:contracapa','bundle:logo'] as const;
export const MAX_SCENE_OBJECTS=32,MAX_TEXT_LENGTH=60;
const range=(n:unknown,min:number,max:number):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const hex=(c:unknown)=>typeof c==='string'&&/^#[a-fA-F0-9]{6}$/.test(c);
const optHex=(c:unknown)=>c===undefined||hex(c),optRange=(n:unknown,min:number,max:number)=>n===undefined||range(n,min,max);
const xyz=(a:unknown,min:number,max:number)=>Array.isArray(a)&&a.length===3&&a.every(n=>range(n,min,max));
export function validTextureUri(uri:unknown):uri is string{return typeof uri==='string'&&((bundledTextures as readonly string[]).includes(uri)||(uri.startsWith('file:///')&&uri.length<=2048&&!uri.includes('..')&&/\.(png|jpe?g)$/i.test(uri)))}
export function validText(text:unknown):text is string{return typeof text==='string'&&text.trim().length>0&&Array.from(text).length<=MAX_TEXT_LENGTH&&!/[\x00-\x1f\x7f]/.test(text)}
export function validateScene(s:SceneDraft):SceneDraft{
 const l=s?.lighting;
 if(!s||s.version!==1||!Array.isArray(s.objects)||s.objects.length>MAX_SCENE_OBJECTS||!s.camera||!range(s.camera.azimuth,-360,360)||!range(s.camera.elevation,-80,80)||!range(s.camera.distance,2,40)||(s.camera.target!==undefined&&!xyz(s.camera.target,-40,40))||!l||!range(l.ambient,0,3)||!range(l.directional,0,5)||(l.rim!==undefined&&!range(l.rim,0,5))||(l.mainVisible!==undefined&&typeof l.mainVisible!=='boolean')||(l.rimVisible!==undefined&&typeof l.rimVisible!=='boolean')||(l.cameraName!==undefined&&(typeof l.cameraName!=='string'||!l.cameraName.trim()||l.cameraName.length>60))||!optHex(l.ambientColor)||!optHex(l.mainColor)||!optHex(l.rimColor)||!optRange(l.mainAzimuth,-360,360)||!optRange(l.rimAzimuth,-360,360)||!optRange(l.mainElevation,-89,89)||!optRange(l.rimElevation,-89,89)||!['fast','detailed'].includes(s.detail)||(s.render!==undefined&&s.render!=='fast'&&s.render!=='realistic')||(s.quality!==undefined&&!['baixa','media','alta'].includes(s.quality)))throw Error('Cena 3D inválida.');
 const seen=new Map<string,SceneObject>();
 for(const o of s.objects){if(!o||typeof o.id!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(o.id)||seen.has(o.id)||typeof o.name!=='string'||!o.name.trim()||o.name.length>120||!(o.shape==='obj'||o.shape==='group'||o.shape==='text'||o.shape==='image'||o.shape==='relief'||shapes.includes(o.shape as PrimitiveShape))||typeof o.visible!=='boolean'||!xyz(o.position,-20,20)||!xyz(o.rotation,-360,360)||!xyz(o.scale,.01,10)||typeof o.color!=='string'||!/^#[a-fA-F0-9]{6}$/.test(o.color)||!range(o.metalness,0,1)||!range(o.roughness,.05,1)||(o.transparent!==undefined&&typeof o.transparent!=='boolean')||!optRange(o.emissive,0,1))throw Error('Objeto 3D inválido.');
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

/** Direção de uma luz (de onde vem), a partir de azimute/elevação em graus, na distância pedida. */
export function lightDirection(azimuth:number,elevation:number,distance=8):XYZ{const a=azimuth*Math.PI/180,e=elevation*Math.PI/180;return [distance*Math.cos(e)*Math.sin(a),distance*Math.sin(e),distance*Math.cos(e)*Math.cos(a)]}
/** Matriz local do objeto (mesma ordem do renderizador: posição, rotação XYZ em graus, escala). */
function localMatrix(o:SceneObject){const d=Math.PI/180;return new Matrix4().compose(new Vector3(...o.position),new Quaternion().setFromEuler(new Euler(o.rotation[0]*d,o.rotation[1]*d,o.rotation[2]*d,'XYZ')),new Vector3(...o.scale))}
/** Matriz mundial: produto das matrizes do objeto e de todos os agrupadores acima dele. */
export function worldMatrix(s:SceneDraft,id:string|undefined){const m=new Matrix4();let cur=id?s.objects.find(o=>o.id===id):undefined,guard=0;while(cur&&guard++<8){m.premultiply(localMatrix(cur));cur=cur.parent?s.objects.find(o=>o.id===cur!.parent):undefined}return m}
const limpo=(n:number)=>{const r=Math.round(n*1e6)/1e6;return Object.is(r,-0)?0:r};
/** Recalcula posição/rotação/escala locais para que o objeto fique no MESMO lugar do mundo sob o novo pai.
 * Aproximação documentada: se um pai tem escala não uniforme E rotação, o resultado pode conter cisalhamento, que
 * posição/rotação/escala não representam; a decomposição mantém a posição exata e a rotação/escala mais próximas. */
function keepWorld(s:SceneDraft,o:SceneObject,newParent:string|undefined):SceneObject{const world=worldMatrix(s,o.id),parentWorld=worldMatrix(s,newParent);if(Math.abs(parentWorld.determinant())<1e-12)throw Error('Grupo com escala zero.');
 const local=parentWorld.clone().invert().multiply(world),p=new Vector3(),q=new Quaternion(),sc=new Vector3();local.decompose(p,q,sc);const e=new Euler().setFromQuaternion(q,'XYZ'),g=180/Math.PI;
 const next:SceneObject={...o,parent:newParent,position:[limpo(p.x),limpo(p.y),limpo(p.z)],rotation:[limpo(e.x*g),limpo(e.y*g),limpo(e.z*g)],scale:[limpo(sc.x),limpo(sc.y),limpo(sc.z)]};if(newParent===undefined)delete next.parent;
 if(!xyz(next.position,-20,20)||!xyz(next.scale,.01,10))throw Error('No novo grupo o objeto ficaria fora dos limites de posição (±20) ou escala (0,01 a 10). Ajuste o grupo antes.');return next}
function descendants(s:SceneDraft,id:string){const out=new Set<string>();let grew=true;while(grew){grew=false;for(const o of s.objects)if(o.parent&&(o.parent===id||out.has(o.parent))&&!out.has(o.id)){out.add(o.id);grew=true}}return out}
/** Agrupa objetos num novo agrupador (fica no mesmo nível do primeiro objeto). */
export function groupSceneObjects(s:SceneDraft,groupId:string,ids:string[],name:string){const set=new Set(ids);if(!set.size||[...set].some(id=>!s.objects.some(o=>o.id===id)))throw Error('Escolha objetos da cena para agrupar.');if(s.objects.some(o=>o.id===groupId))throw Error('Grupo já existe.');
 const first=s.objects.find(o=>set.has(o.id))!;const group:SceneObject={...base(groupId,name.trim().slice(0,120)||'Grupo','group'),parent:set.has(first.parent??'')?undefined:first.parent};
 const comGrupo:SceneDraft={...s,objects:[...s.objects,group]};return validateScene({...s,objects:[...s.objects.map(o=>set.has(o.id)&&!set.has(o.parent??'')?keepWorld(comGrupo,o,groupId):o),group]})}
/** Coloca o objeto dentro de um agrupador (ou na raiz, com parent indefinido). Impede ciclos. */
export function setSceneParent(s:SceneDraft,id:string,parent:string|undefined){const o=s.objects.find(x=>x.id===id);if(!o)throw Error('Objeto ausente.');if(parent!==undefined){const p=s.objects.find(x=>x.id===parent);if(!p||p.shape!=='group')throw Error('Escolha um grupo.');if(parent===id||descendants(s,id).has(parent))throw Error('Um grupo não pode ficar dentro dele mesmo.')}
 return validateScene({...s,objects:s.objects.map(x=>x.id===id?keepWorld(s,x,parent):x)})}
/** Desfaz o grupo: os filhos sobem um nível e o agrupador sai da cena. */
export function ungroupSceneObject(s:SceneDraft,groupId:string){const g=s.objects.find(o=>o.id===groupId);if(!g||g.shape!=='group')throw Error('Selecione um grupo.');
 return validateScene({...s,objects:s.objects.filter(o=>o.id!==groupId).map(o=>o.parent===groupId?keepWorld(s,o,g.parent):o)})}
