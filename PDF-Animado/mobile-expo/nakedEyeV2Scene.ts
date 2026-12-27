// Cena three (WebGPU + TSL) do Naked Eye v2. O mesmo arquivo roda no aparelho (NativeDepthOverlay, react-native-webgpu)
// e no Chrome sem tela das provas (scripts/naked-eye-v2-chrome), para os quadros das provas saírem do mesmo código.
// A conta de cada vértice e da poeira é a de nakedEyeV2.ts (vertexClip/dustAt), escrita aqui em TSL para a GPU;
// a máscara da fumaça (smokeMask) é calculada no processador e enviada como textura a cada quadro.
// Convenção: todas as texturas têm a linha 0 em cima e a coordenada (u,v) com v=0 em cima (sem inversão).
import * as T from 'three/webgpu';
import {attribute,uniform,texture,uv,vec2,vec3,vec4,float,mix,max,smoothstep,select,sin,clamp,positionLocal} from 'three/tsl';
import {smokeMask,smokeTail,pixelDepthRGBA,grainTexture,FILL_REACH,MIST_RGB,MASK_W,MASK_H,type PreparedV2,type Motion,type Guide} from './nakedEyeV2.ts';

const srgbToLinear=(c:number)=>{const x=c/255;return x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4)};
function dataTexture(data:Uint8Array,w:number,h:number,srgb=false){const t=new T.DataTexture(data,w,h,T.RGBAFormat);t.minFilter=T.LinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=false;t.flipY=false;if(srgb)t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;return t}
/** Foto como textura sem inversão (linha 0 em cima). Com pixels decodificados, DataTexture; senão o bitmap. */
export function photoTexture(photo:Guide|null,bitmap?:ImageBitmap){
 if(photo)return dataTexture(photo.data,photo.width,photo.height,true);
 if(!bitmap)throw Error('Foto indisponível');
 const t=new T.Texture(bitmap as unknown as HTMLImageElement);t.flipY=false;t.colorSpace=T.SRGBColorSpace;t.minFilter=T.LinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=false;t.needsUpdate=true;return t;
}

export type FrameInput={motion:Motion;dissolve:number;reduced:boolean};
export function createNakedEyeV2Scene(prep:PreparedV2,photo:T.Texture,{aspect,logicalWidth=390}:{aspect:number;logicalWidth?:number}){
 const disposables:{dispose:()=>void}[]=[];const keep=<X extends {dispose:()=>void}>(x:X)=>{disposables.push(x);return x};
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,10);camera.position.z=2;
 const uAdv=uniform(0),uShift=uniform(new T.Vector2()),uDis=uniform(0),uTail=uniform(1),uAlive=uniform(1),uDust=uniform(0),uAspect=uniform(aspect),uLW=uniform(logicalWidth);
 const maskData=smokeMask(MASK_W,MASK_H,0,false),maskTex=keep(dataTexture(maskData,MASK_W,MASK_H));
 const depthTex=keep(dataTexture(pixelDepthRGBA(prep.pixel),prep.pixel.width,prep.pixel.height));
 const fill=prep.fill??{width:2,height:2,data:Uint8Array.from([128,128,0,0,128,128,0,0,128,128,0,0,128,128,0,0])},fillTex=keep(dataTexture(fill.data,fill.width,fill.height));
 const mist=vec3(...MIST_RGB);
 // cor e opacidade comuns: foto (com deslocamento opcional), névoa clara e fumaça
 const shade=(photoUV:ReturnType<typeof uv>)=>{const m=texture(maskTex,uv()),ph=texture(photo,photoUV);return {color:vec4(mix(ph.rgb,mist,m.g.mul(.68)),1),alpha:max(m.r,m.g.mul(uTail).mul(.38)).mul(uAlive)}};

 // fundo fixo atrás de tudo, com o fundo revelado espelhado da própria foto nítida
 const plateGeo=keep(new T.BufferGeometry());const s=1.035;
 plateGeo.setAttribute('position',new T.BufferAttribute(Float32Array.from([-s,s,-.2, -s,-s,-.2, s,s,-.2, s,-s,-.2]),3));
 plateGeo.setAttribute('uv',new T.BufferAttribute(Float32Array.from([0,0, 0,1, 1,0, 1,1]),2));plateGeo.setIndex([0,1,2,1,3,2]);
 const f=texture(fillTex,uv()),k=255*2*FILL_REACH/127,off=vec2(f.r.sub(128/255).mul(k),f.g.sub(128/255).mul(k)).mul(f.a);
 const plateMat=keep(new T.MeshBasicNodeMaterial({transparent:true,depthWrite:true,depthTest:true,side:T.DoubleSide}));
 const ps=shade(uv().add(off) as ReturnType<typeof uv>);plateMat.colorNode=ps.color;plateMat.opacityNode=ps.alpha;plateMat.alphaTest=.004;
 const plate=new T.Mesh(plateGeo,plateMat);plate.renderOrder=0;plate.frustumCulled=false;scene.add(plate);

 // malha 144x256 + cópias dos quadrados rasgados, numa só geometria
 const {cols,rows,shaped,indices,copies}=prep,nMain=(cols+1)*(rows+1),n=nMain+copies.count;
 const pos=new Float32Array(n*3),tuv=new Float32Array(n*2),dep=new Float32Array(n),side=new Float32Array(n),cut=new Float32Array(n);
 for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){const i=r*(cols+1)+c,u=c/cols,v=r/rows;pos[3*i]=2*u-1;pos[3*i+1]=1-2*v;tuv[2*i]=u;tuv[2*i+1]=v;dep[i]=shaped[i]}
 for(let j=0;j<copies.count;j++){const i=nMain+j,u=copies.u[j],v=copies.v[j];pos[3*i]=2*u-1;pos[3*i+1]=1-2*v;tuv[2*i]=u;tuv[2*i+1]=v;dep[i]=copies.d[j];side[i]=copies.side[j];cut[i]=copies.cut[j]}
 const idx=new Uint32Array(indices.length+copies.indices.length);idx.set(indices);for(let j=0;j<copies.indices.length;j++)idx[indices.length+j]=copies.indices[j]+nMain;
 const geo=keep(new T.BufferGeometry());geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('uv',new T.BufferAttribute(tuv,2));
 geo.setAttribute('aDepth',new T.BufferAttribute(dep,1));geo.setAttribute('aSide',new T.BufferAttribute(side,1));geo.setAttribute('aCut',new T.BufferAttribute(cut,1));geo.setIndex(new T.BufferAttribute(idx,1));
 const aDepth=attribute('aDepth','float'),aSide=attribute('aSide','float'),aCut=attribute('aCut','float');
 const z=clamp(aDepth.mul(uAdv),0,.65),q=float(1).div(float(1).sub(z));
 const meshMat=keep(new T.MeshBasicNodeMaterial({transparent:true,depthWrite:true,depthTest:true,side:T.DoubleSide}));
 meshMat.positionNode=vec3(positionLocal.xy.mul(1.035).add(uShift.mul(aDepth)).mul(q),aDepth.mul(.5));
 const front=smoothstep(aCut.sub(.06),aCut.add(.06),texture(depthTex,uv()).r),sideKeep=select(aSide.greaterThan(.5),front,select(aSide.lessThan(-.5),front.oneMinus(),float(1)));
 const ms=shade(uv());meshMat.colorNode=ms.color;meshMat.opacityNode=ms.alpha.mul(sideKeep);meshMat.alphaTest=.004;
 const mesh=new T.Mesh(geo,meshMat);mesh.renderOrder=1;mesh.frustumCulled=false;scene.add(mesh);

 // poeira com as cores da foto (quadradinhos com grão redondo), só durante a dissolução
 if(prep.dust){const p=prep.dust,N=p.count,dp=new Float32Array(N*12),cen=new Float32Array(N*12),del=new Float32Array(N*4),col=new Float32Array(N*12),duv=new Float32Array(N*8),di=new Uint32Array(N*6);
  const corners=[[-1,1,0,0],[-1,-1,0,1],[1,1,1,0],[1,-1,1,1]];
  for(let k2=0;k2<N;k2++){const rgb=[srgbToLinear(p.rgb[3*k2]),srgbToLinear(p.rgb[3*k2+1]),srgbToLinear(p.rgb[3*k2+2])];
   corners.forEach(([cx,cy,gu,gv],j)=>{const i=4*k2+j;dp.set([cx,cy,0],3*i);cen.set([p.u[k2],p.v[k2],p.d[k2]],3*i);del[i]=p.delay[k2];col.set(rgb,3*i);duv.set([gu,gv],2*i)});
   di.set([4*k2,4*k2+1,4*k2+2,4*k2+1,4*k2+3,4*k2+2],6*k2)}
  const dg=keep(new T.BufferGeometry());dg.setAttribute('position',new T.BufferAttribute(dp,3));dg.setAttribute('aCenter',new T.BufferAttribute(cen,3));dg.setAttribute('aDelay',new T.BufferAttribute(del,1));dg.setAttribute('aColor',new T.BufferAttribute(col,3));dg.setAttribute('uv',new T.BufferAttribute(duv,2));dg.setIndex(new T.BufferAttribute(di,1));
  const c=attribute('aCenter','vec3'),delay=attribute('aDelay','float'),d=c.z,t=clamp(uDis.sub(delay).div(.3),0,1),zz=clamp(d.mul(uAdv),0,.65),qq=float(1).div(float(1).sub(zz));
  const cx=c.x.mul(2).sub(1).mul(1.035).add(uShift.x.mul(d)).mul(qq).add(sin(c.x.mul(23).add(t.mul(5))).mul(.05).mul(t));
  const cy=float(1).sub(c.y.mul(2)).mul(1.035).add(uShift.y.mul(d)).mul(qq).add(t.mul(.32)).add(t.mul(t).mul(.12));
  const half=float(1.4).add(d.mul(2.6)).mul(float(1).sub(t.mul(.5))).div(uLW);
  const band=smoothstep(delay.sub(.03),delay.add(.02),uDis).mul(smoothstep(delay.add(.04),delay.add(.3),uDis).oneMinus());
  const grain=keep(dataTexture(grainTexture(16),16,16));
  const dm=keep(new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,depthTest:false,side:T.DoubleSide}));
  dm.positionNode=vec3(cx.add(positionLocal.x.mul(half)),cy.add(positionLocal.y.mul(half).mul(uAspect)),.9);
  dm.colorNode=vec4(attribute('aColor','vec3'),1);dm.opacityNode=texture(grain,uv()).a.mul(band).mul(uDis.oneMinus()).mul(.95).mul(uDust);
  const dust=new T.Mesh(dg,dm);dust.renderOrder=2;dust.frustumCulled=false;scene.add(dust)}

 let lastMask=0,lastReduced=false;
 return {scene,camera,
  /** Atualiza o quadro: movimento, progresso da dissolução (0..1) e movimento reduzido. */
  setFrame({motion,dissolve,reduced}:FrameInput){
   const m=reduced?{advance:0,x:0,y:0}:motion;uAdv.value=m.advance;uShift.value.set(m.x,m.y);uDis.value=dissolve;uTail.value=smokeTail(dissolve);uAlive.value=dissolve>=1?0:1;uDust.value=reduced||dissolve<=0||dissolve>=1?0:1;
   if(dissolve!==lastMask||reduced!==lastReduced){smokeMask(MASK_W,MASK_H,dissolve,reduced,maskData);maskTex.needsUpdate=true;lastMask=dissolve;lastReduced=reduced}
  },
  dispose(){for(const x of disposables)x.dispose()}};
}
