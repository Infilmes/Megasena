import * as T from 'three';
import {objectGeometry,worldMatrix} from './sceneGeometry.ts';
import {validateScene,effectivelyVisible,type SceneDraft,type SceneObject,type XYZ} from './sceneModel.ts';
const descends=(s:SceneDraft,o:SceneObject,ancestor:string)=>{let p:string|undefined=o.id,guard=0;while(p&&guard++<6){if(p===ancestor)return true;p=s.objects.find(x=>x.id===p)?.parent}return false};
/** Frame the actual transformed visible meshes, not their primitive names. A selected group frames its members. */
export function frameScene(draft:SceneDraft,aspect:number,selected?:string):SceneDraft{
 validateScene(draft);if(!Number.isFinite(aspect)||aspect<=0)throw Error('Área de visualização inválida.');
 const objects=draft.objects.filter(o=>o.shape!=='group'&&effectivelyVisible(draft,o)&&(selected===undefined||descends(draft,o,selected)));if(!objects.length)throw Error('Nenhum objeto visível.');
 const bounds=new T.Box3();for(const o of objects){const g=objectGeometry(o,draft.detail);if(!g)continue;try{g.computeBoundingBox();if(!g.boundingBox||g.boundingBox.isEmpty())throw Error('Geometria vazia.');bounds.union(g.boundingBox.clone().applyMatrix4(worldMatrix(draft,o)))}finally{g.dispose()}}
 const sphere=bounds.getBoundingSphere(new T.Sphere()),halfV=Math.PI/8,halfH=Math.atan(Math.tan(halfV)*aspect),half=Math.min(halfV,halfH),distance=Math.max(2,sphere.radius/Math.sin(half)*1.08);
 if(!Number.isFinite(distance)||distance>40)throw Error('A cena excede o limite atual de enquadramento.');
 const target=sphere.center.toArray() as XYZ;return validateScene({...draft,camera:{...draft.camera,target,distance}});
}
