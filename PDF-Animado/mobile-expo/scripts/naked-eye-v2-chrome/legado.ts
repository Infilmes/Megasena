// Cópia fiel do desenho do NativeDepthOverlay ANTERIOR (commit 4a3230d), só para comparação nas provas:
// malha 72x128 com MeshBasicMaterial, vértices recalculados no processador, sem teste de profundidade
// (depthWrite false) e máscara de dissolução 72x128 como alphaMap.
import * as T from 'three/webgpu';
import {depthAt,motionAt,projectedScale,type DepthField} from '../../../packages/visual-engine/src/nakedEyeMath.ts';
export function legacyScene(texture:T.Texture,depth:DepthField){
 const mask=new Uint8Array(72*128*4);mask.fill(255);
 const alpha=new T.DataTexture(mask,72,128,T.RGBAFormat);alpha.needsUpdate=true;alpha.minFilter=T.LinearFilter;alpha.magFilter=T.LinearFilter;
 const geometry=new T.PlaneGeometry(2,2,72,128);
 const position=geometry.getAttribute('position'),uv=geometry.getAttribute('uv'),base=Float32Array.from(position.array),depths=new Float32Array(position.count);
 for(let i=0;i<position.count;i++)depths[i]=depthAt(depth,uv.getX(i),1-uv.getY(i));
 const material=new T.MeshBasicMaterial({map:texture,alphaMap:alpha,transparent:true,depthWrite:false,side:T.DoubleSide});
 const mesh=new T.Mesh(geometry,material);mesh.frustumCulled=false;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,10);camera.position.z=2;scene.add(mesh);
 return {scene,camera,setFrame({seconds,p,reduced}:{seconds:number;p:number;reduced:boolean}){
  const motion=motionAt(seconds,reduced?0:1);
  for(let i=0;i<position.count;i++){const d=depths[i],scale=projectedScale(d,motion.advance);position.setXYZ(i,(base[3*i]*1.035+motion.x*d)*scale,(base[3*i+1]*1.035+motion.y*d)*scale,d*.4)}
  position.needsUpdate=true;
  for(let y=0;y<128;y++)for(let x=0;x<72;x++){const v=y/127,cloud=.18*Math.sin(x*.21+v*9+p*4)+.1*Math.sin(x*.53-v*18-p*3);const edge=v+cloud;const keep=reduced?1-p:Math.max(0,Math.min(1,(edge-(-.35+1.7*p)+.06)/.22));const value=p===0?255:Math.round(255*keep),i=(y*72+x)*4;mask[i]=mask[i+1]=mask[i+2]=mask[i+3]=value}
  alpha.needsUpdate=true;
 },dispose(){geometry.dispose();material.dispose();alpha.dispose()}};
}
