import * as T from 'three';
import {Font,type FontData} from 'three/addons/loaders/FontLoader.js';
import {TextGeometry} from 'three/addons/geometries/TextGeometry.js';
import {validateObjMesh,type ObjMesh} from './objMesh.ts';
import {validateScene,effectivelyVisible,type SceneDraft,type SceneObject,type Shape} from './sceneModel.ts';
import {cenaFonte} from './cenaFonte.ts';
import {malhaDeRelevo,type Relevo} from './relevo3D.ts';
let font:Font|undefined;
/** Fonte 3D embutida (Poppins Bold, OFL 1.1). Caracteres ausentes viram a forma sem acento ou '?'. */
export function sceneFont(){return font??=new Font(cenaFonte as unknown as FontData)}
export function printableText(text:string){const glyphs=cenaFonte.glyphs as Record<string,unknown>;return Array.from(text).map(c=>glyphs[c]?c:glyphs[c.normalize('NFD').replace(/[̀-ͯ]/g,'')]?c.normalize('NFD').replace(/[̀-ͯ]/g,''):'?').join('')}
export type GeometryExtra={text?:string;imageAspect?:number;relief?:Relevo};
/** Malha real de cada tipo. Agrupadores não têm malha (geometria vazia; use objectGeometry, que devolve null). */
export function geometryFor(shape:Shape,detail:SceneDraft['detail'],mesh?:ObjMesh,extra:GeometryExtra={}):T.BufferGeometry{const n=detail==='detailed'?32:12;switch(shape){case 'cube':return new T.BoxGeometry(1.5,1.5,1.5);case 'sphere':return new T.SphereGeometry(.9,n,Math.max(8,n/2));case 'cylinder':return new T.CylinderGeometry(.65,.65,1.6,n);case 'cone':return new T.ConeGeometry(.85,1.7,n);case 'plane':return new T.PlaneGeometry(2,2);case 'group':return new T.BufferGeometry();
 case 'image':{const a=extra.imageAspect??1;return new T.PlaneGeometry(a>=1?2:2*a,a>=1?2/a:2)}
 case 'text':{const g=new TextGeometry(printableText(extra.text??'?'),{font:sceneFont(),size:.6,depth:.18,curveSegments:detail==='detailed'?8:3,bevelEnabled:detail==='detailed',bevelThickness:.02,bevelSize:.012,bevelSegments:2});g.computeBoundingBox();const b=g.boundingBox!;g.translate(-(b.min.x+b.max.x)/2,-(b.min.y+b.max.y)/2,-(b.min.z+b.max.z)/2);return g}
 case 'relief':{if(!extra.relief)throw Error('Relevo ausente.');const m=malhaDeRelevo(extra.relief,extra.imageAspect??1),g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(m.positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(m.uvs,2));g.setIndex(new T.BufferAttribute(m.indices,1));g.computeVertexNormals();return g}
 case 'obj':{const m=validateObjMesh(mesh),g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(m.vertices,3));g.setIndex(m.triangles);g.computeVertexNormals();return g}}}
export function objectGeometry(o:SceneObject,detail:SceneDraft['detail']):T.BufferGeometry|null{return o.shape==='group'?null:geometryFor(o.shape,detail,o.mesh,{text:o.text,imageAspect:o.imageAspect,relief:o.relief})}
export function localMatrix(o:SceneObject){return new T.Matrix4().compose(new T.Vector3(...o.position),new T.Quaternion().setFromEuler(new T.Euler(...o.rotation.map(v=>v*Math.PI/180) as [number,number,number])),new T.Vector3(...o.scale))}
/** Matriz no mundo, aplicando os agrupadores acima do objeto. */
export function worldMatrix(s:SceneDraft,o:SceneObject){const m=localMatrix(o);let p=o.parent,guard=0;while(p&&guard++<6){const parent=s.objects.find(x=>x.id===p);if(!parent)break;m.premultiply(localMatrix(parent));p=parent.parent}return m}
/** Índices das faces da caixa que recebem o mapa: BoxGeometry ordena +X,−X,+Y,−Y,+Z,−Z. */
export function texturedFaces(shape:Shape,face:'all'|'front'|'back'):number[]|'all'{if(shape!=='cube'||face==='all')return 'all';return face==='front'?[4]:[5]}
/** Nome do arquivo da textura dentro do pacote exportado (só letras, números, hífen e .png/.jpg). */
export type NomeTextura=(uri:string)=>string;
/**
 * OBJ + MTL da cena visível, com coordenadas de textura (vt) de cada malha.
 * Com `texturas`, cada material com mapa de imagem ganha map_Kd (e map_d em PNG transparente) apontando
 * para o arquivo de imagem que vai junto no pacote; `textures` lista as imagens que precisam ir junto.
 */
export function exportSceneOBJ(s:SceneDraft,materialFile:string,opcoes:{texturas?:NomeTextura}={}){validateScene(s);if(!/^[a-zA-Z0-9-]+\.mtl$/.test(materialFile))throw Error('Nome do material inválido.');const obj=['# PDF Animado local scene','mtllib '+materialFile],mtl=['# PDF Animado local materials'];let offset=1,uvOffset=1,visible=0;const f=(x:number)=>Number(x.toFixed(7)).toString();const textures=new Map<string,string>();
 for(const o of s.objects){if(o.shape==='group'||!effectivelyVisible(s,o))continue;const geom=objectGeometry(o,s.detail);if(!geom)continue;visible++;try{const p=geom.getAttribute('position'),n=geom.getAttribute('normal'),uvAttr=geom.getAttribute('uv') as T.BufferAttribute|undefined,index=geom.getIndex(),matrix=worldMatrix(s,o),normalMatrix=new T.Matrix3().getNormalMatrix(matrix);const name='object_'+visible;obj.push('o '+name);
  const rgb=[1,3,5].map(i=>parseInt(o.color.slice(i,i+2),16)/255),common=['Ks '+[0,1,2].map(()=>f(o.metalness)).join(' '),'Ns '+f((1-o.roughness)*1000),'illum 2'];
  let file:string|undefined;if(o.texture&&opcoes.texturas&&uvAttr){file=textures.get(o.texture.uri)??opcoes.texturas(o.texture.uri);if(!/^[a-zA-Z0-9-]+\.(png|jpg)$/.test(file))throw Error('Nome de textura inválido.');textures.set(o.texture.uri,file)}
  const faces=file&&o.texture?texturedFaces(o.shape,o.texture.face):[],textured=(g:number)=>!!file&&(faces==='all'||faces.includes(g));
  const groupOf=(tri:number)=>{if(!geom.groups.length)return 0;const at=tri*3;const g=geom.groups.find(x=>at>=x.start&&at<x.start+x.count);return g?.materialIndex??0};
  const count=index?.count??p.count,used=new Set<boolean>();for(let i=0;i<count;i+=3)used.add(textured(groupOf(i/3)));
  if(used.has(false))mtl.push('newmtl '+name,'Kd '+rgb.map(f).join(' '),'Ka '+rgb.map(x=>f(x*.2)).join(' '),...common);
  if(used.has(true))mtl.push('newmtl '+name+'_tex','Kd 1 1 1','Ka 0.2 0.2 0.2',...common,'map_Kd '+file,...(o.transparent&&file!.endsWith('.png')?['map_d '+file]:[]));
  for(let i=0;i<p.count;i++){const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(matrix);obj.push('v '+[v.x,v.y,v.z].map(f).join(' '))}
  if(uvAttr){const rep=o.texture?.repeat??1;for(let i=0;i<uvAttr.count;i++)obj.push('vt '+f(uvAttr.getX(i)*rep)+' '+f(uvAttr.getY(i)*rep))}
  for(let i=0;i<n.count;i++){const v=new T.Vector3().fromBufferAttribute(n,i).applyMatrix3(normalMatrix).normalize();obj.push('vn '+[v.x,v.y,v.z].map(f).join(' '))}
  let current='';for(let i=0;i<count;i+=3){const m=textured(groupOf(i/3))?name+'_tex':name;if(m!==current){obj.push('usemtl '+m);current=m}const face=[0,1,2].map(j=>index?index.getX(i+j):i+j);obj.push('f '+face.map(v=>uvAttr?(offset+v)+'/'+(uvOffset+v)+'/'+(offset+v):(offset+v)+'//'+(offset+v)).join(' '))}
  offset+=p.count;if(uvAttr)uvOffset+=uvAttr.count}finally{geom.dispose()}}
 if(!visible)throw Error('Adicione objeto visível para exportar.');return {obj:obj.join('\n')+'\n',mtl:mtl.join('\n')+'\n',textures:[...textures].map(([uri,file])=>({uri,file}))}
}
