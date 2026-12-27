// Testes do Naked Eye v2: os casos do motor Floot (nakedEyeMath.spec, nakedEyeRig) adaptados para node:test,
// mais a malha rasgada, o refinamento da profundidade, o fundo revelado, a fumaça, a poeira e a nitidez
// (quadros desenhados pelo rasterizador de software com as mesmas funções do aparelho).
import test from 'node:test';
import assert from 'node:assert/strict';
import {coverRect,depthAt,motionAt,projectedScale,validateDepth,type DepthField} from '../packages/visual-engine/src/nakedEyeMath.ts';
import {PresentationClock,PRESENTATION_MS,TAP_DISSOLVE_MS} from '../packages/visual-engine/src/presentation.ts';
import * as V from './nakedEyeV2.ts';
import {validateRig,fieldAt,rigFromLandmarks,type MotionRig} from './nakedEyeRig.ts';
import {cenaFicticia} from './nakedEyeCenaTeste.ts';
import {renderV2,renderLegacy,renderIdeal,mae,regions} from './nakedEyeRaster.ts';

const d2:DepthField={width:2,height:2,data:new Uint8Array([0,255,255,0]),origin:'provided'};
test('Floot: rejeita mapa plano e dimensões incompatíveis',()=>{assert.throws(()=>validateDepth({...d2,data:new Uint8Array(4)}));assert.throws(()=>validateDepth({...d2,width:3}))});
test('Floot: imagem vertical sem deformação',()=>{const r=coverRect(1648,928,9/16);assert.ok(Math.abs(r.width/r.height-9/16)<1e-9);assert.equal(r.height,928)});
test('Floot: interpola a profundidade',()=>assert.ok(Math.abs(depthAt(d2,.5,.5)-.5)<1e-9));
test('Floot: primeiro plano avança mais que o fundo; animação volta sem salto; movimento reduzido',()=>{const a=motionAt(3.5,1).advance;assert.ok(projectedScale(1,a)>projectedScale(.15,a));assert.deepEqual(motionAt(0,1),motionAt(7,1));assert.equal(motionAt(3,0).advance,0)});

test('projeção por vértice: fundo parado, frente avança e se desloca mais',()=>{
 const m={advance:.3,x:.04,y:.02},o=[0,0,0],f=[0,0,0];
 V.vertexClip(.8,.2,0,m,o);assert.ok(Math.abs(o[0]-.6*1.035)<1e-12&&Math.abs(o[1]-.6*1.035)<1e-12);
 V.vertexClip(.8,.2,1,m,f);assert.ok(f[0]>o[0]+.04&&f[1]>o[1]&&f[2]>o[2]);
 assert.equal(V.shapeDepth(.05),0);assert.equal(V.shapeDepth(.97),1);assert.ok(Math.abs(V.shapeDepth(.53)-.5)<.01);
});

test('exp por tabela e mínimo móvel O(n) iguais à conta direta',()=>{
 for(const t of [0,.013,.5,1.7,4.2,9.9,19.9])assert.ok(Math.abs(V.expNeg(t)-Math.exp(-t))<2e-5,String(t));
 const w=37,h=11,src=Float32Array.from({length:w*h},(_,i)=>Math.abs(Math.sin(i*1.7))),dst=new Float32Array(w*h),R=4;V.minFilter1D(src,dst,w,h,1,w,R);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let m=1;for(let i=Math.max(0,x-R);i<=Math.min(w-1,x+R);i++)m=Math.min(m,src[y*w+i]);assert.equal(dst[y*w+x],m)}
});

const cena=cenaFicticia(360,640);
test('profundidade refinada pela foto acompanha a borda real melhor que a bilinear',()=>{
 const g=V.downsampleGuide(cena.photo,180,320),W=360,H=640,err=(v:Float32Array)=>{let s=0,n=0;for(let r=0;r<=256;r++)for(let c=0;c<=144;c++){const x=Math.min(W-1,Math.round(c/144*(W-1))),y=Math.min(H-1,Math.round(r/256*(H-1)));s+=Math.abs(v[r*145+c]-cena.fullDepth[y*W+x]);n++}return s/n};
 const guided=err(V.vertexDepths(cena.depth,g)),plain=err(V.vertexDepths(cena.depth,null));
 assert.ok(guided<plain*.8,`refinada ${guided.toFixed(4)} x bilinear ${plain.toFixed(4)}`);
});

const prep=V.prepareV2(cena.photo,cena.depth);
test('malha 144x256 rasgada só nas descontinuidades, com cópia da frente e do fundo',()=>{
 assert.equal(prep.shaped.length,145*257);const torn=prep.torn.reduce((a,b)=>a+b,0);
 assert.ok(torn>50&&torn<prep.torn.length*.1,'rasgos '+torn);assert.equal(prep.copies.count,torn*8);assert.equal(prep.indices.length+torn*6,144*256*6);
 for(let q=0;q<prep.torn.length;q++)if(prep.torn[q]){const r=Math.floor(q/144),c=q%144,v=[prep.shaped[r*145+c],prep.shaped[(r+1)*145+c],prep.shaped[r*145+c+1],prep.shaped[(r+1)*145+c+1]];assert.ok(Math.max(...v)-Math.min(...v)>V.TEAR)}
 assert.equal(V.tornKeep(0,.5,.1),1);assert.equal(V.tornKeep(1,.5,.9),1);assert.equal(V.tornKeep(1,.5,.1),0);assert.equal(V.tornKeep(-1,.5,.1),1);assert.equal(V.tornKeep(-1,.5,.9),0);
 const p0=V.prepareV2(null,cena.depth);assert.equal(p0.copies.count,0);assert.equal(p0.dust,null);assert.equal(p0.fill,null);
});

test('fundo revelado: só dentro do objeto da frente perto da borda, apontando para o fundo de verdade',()=>{
 const f=prep.fill!;let hidden=0,ok=0;
 for(let y=0;y<f.height;y++)for(let x=0;x<f.width;x++){const i=y*f.width+x;if(f.data[4*i+3]!==255)continue;hidden++;
  const u=x/(f.width-1),v=y/(f.height-1),du=V.fillOffset(f.data[4*i]),dv=V.fillOffset(f.data[4*i+1]),at=V.gridSampler(prep.pixel.data,prep.pixel.width-1,prep.pixel.height-1);
  if(at(u+du,v+dv)<at(u,v)-V.TEAR)ok++}
 assert.ok(hidden>100,'pixels ocultos '+hidden);assert.ok(ok/hidden>.9,`espelho cai no fundo em ${(100*ok/hidden).toFixed(1)}%`);
});

test('fumaça: começa inteira, sobe de cima para baixo com névoa e termina sem nada',()=>{
 assert.deepEqual(V.smokeAt(.5,.5,0,false),{keep:1,mist:0});assert.deepEqual(V.smokeAt(.5,.5,1,false),{keep:0,mist:0});
 const avg=(v:number,d:number)=>{let s=0;for(let i=0;i<50;i++)s+=V.smokeAt(i/49,v,d,false).keep;return s/50};
 assert.ok(avg(.1,.45)<avg(.9,.45),'o alto some antes');
 let mist=0;for(let i=0;i<400;i++)mist=Math.max(mist,V.smokeAt((i%20)/19,Math.floor(i/20)/19,.5,false).mist);assert.ok(mist>.5,'névoa visível');
 for(let i=0;i<100;i++)assert.equal(V.smokeAlpha(V.smokeAt(i/99,(i*7%100)/99,1,false),1),0);
 const r=V.smokeAt(.3,.7,.4,true);assert.equal(r.mist,0);assert.ok(Math.abs(r.keep-(1-V.smoothstep(0,1,.4)))<1e-12);
 const m=V.smokeMask(16,28,.5,false);assert.equal(m.length,16*28*4);
});

test('poeira com as cores da própria foto, só durante a dissolução e nunca no fim',()=>{
 const p=prep.dust!,o={x:0,y:0,alpha:0,size:0},m=motionAt(3,1),c=[0,0,0];assert.equal(p.count,V.DUST_COLS*V.DUST_ROWS);
 const g=V.downsampleGuide(cena.photo,V.GUIDE_W,V.GUIDE_H);for(const k of [0,500,4000,9000]){V.sampleRGB(g,p.u[k],p.v[k],c);assert.ok(Math.abs(p.rgb[3*k]-Math.round(c[0]*255))<=1)}
 const vivos=(d:number,red=false)=>{let n=0;for(let k=0;k<p.count;k++)if(V.dustAt(p,k,d,m,red,o).alpha>0)n++;return n};
 assert.equal(vivos(0),0);assert.equal(vivos(1),0);assert.equal(vivos(.5,true),0);assert.ok(vivos(.5)>200,'partículas no meio');
 const k=p.delay.findIndex(x=>x>.3&&x<.5);V.dustAt(p,k,p.delay[k]+.1,m,false,o);const y1=o.y;V.dustAt(p,k,p.delay[k]+.2,m,false,o);assert.ok(o.y>y1,'sobe como fumaça');
 const g16=V.grainTexture(16);assert.equal(g16[4*(8*16+8)+3],255);assert.equal(g16[3],0);
});

test('relógio do leitor: some em 4000 ms e o toque revela em até 360 ms',()=>{const c=new PresentationClock(0);assert.equal(c.progress(PRESENTATION_MS),1);assert.ok(c.progress(2000)===0);const t=new PresentationClock(0);t.reveal(1000);assert.equal(t.progress(1000+TAP_DISSOLVE_MS),1);assert.ok(TAP_DISSOLVE_MS<=360)});

test('rig do Floot: valida regiões e cria piscar/expressão/corpo a partir de pontos',()=>{
 assert.throws(()=>validateRig({version:1,source:'landmarks',regions:[{center:{x:2,y:.5},radius:{x:.1,y:.1},dx:0,dy:0,kind:'blink'}],faces:1,bodies:0}));
 assert.throws(()=>validateRig({version:2,source:'landmarks',regions:[],faces:0,bodies:0} as unknown as MotionRig));
 const face=Array.from({length:468},(_,i)=>({x:.4+.2*((i*37)%100)/100,y:.2+.2*((i*53)%100)/100}));face[234]={x:.38,y:.3};face[454]={x:.62,y:.3};face[10]={x:.5,y:.18};face[152]={x:.5,y:.42};
 const pose=Array.from({length:33},()=>({x:.5,y:.6}));pose[11]={x:.35,y:.5};pose[12]={x:.65,y:.5};pose[23]={x:.4,y:.85};pose[24]={x:.6,y:.85};
 const r=rigFromLandmarks([face],[pose]);assert.equal(r.regions.filter(z=>z.kind==='blink').length,2);assert.equal(r.regions.filter(z=>z.kind==='expression').length,3);assert.equal(r.regions.filter(z=>z.kind==='body').length,1);
 assert.deepEqual(fieldAt(undefined,.5,.5),{blink:0,ex:0,ey:0,bx:0,by:0});const b=fieldAt(r,.5,.5);assert.ok(Number.isFinite(b.bx)&&b.bx>0);
 const a=V.rigAttributes(r,8,8);assert.equal(a.active,true);assert.equal(a.face.length,81*3);
});

test('nitidez: o v2 fica mais perto da cena ideal que o motor anterior, em repouso e em movimento',()=>{
 const W=360,H=640,big=cenaFicticia(),bp=V.prepareV2(big.photo,big.depth);
 for(const sec of [0,1.75,3.5]){const m=motionAt(sec,1),rr=V.robustRange(big.depth),i2=renderIdeal(big.layers,W,H,m,'v2',d=>V.robustValue(d,rr)),il=renderIdeal(big.layers,W,H,m,'legacy');
  const v2=renderV2(big.photo,bp,null,W,H,{motion:m,dissolve:0}),lg=renderLegacy(big.photo,big.depth,null,W,H,{motion:m,dissolve:0});
  const e2=mae(v2,i2.frame),el=mae(lg,il.frame),b2=mae(v2,i2.frame,regions(i2.id,W,H).edge),bl=mae(lg,il.frame,regions(il.id,W,H).edge);
  if(sec===0){assert.ok(e2<1.5&&el<2,`repouso: v2 ${e2.toFixed(2)} anterior ${el.toFixed(2)}`);continue}
  assert.ok(e2<el*.75,`${sec}s: v2 ${e2.toFixed(2)} x anterior ${el.toFixed(2)}`);assert.ok(b2<bl,`${sec}s borda: v2 ${b2.toFixed(2)} x anterior ${bl.toFixed(2)}`)}
});

test('dissolução no quadro: aos 4 s nada da ilustração fica sobre a página',()=>{
 const W=90,H=160,page={width:2,height:2,data:new Uint8Array(16).fill(200)},f=renderV2(cena.photo,prep,page,W,H,{motion:motionAt(4,1),dissolve:1});
 for(let i=0;i<W*H*3;i++)assert.ok(Math.abs(f.rgb[i]-200)<1e-6);
 const meio=renderV2(cena.photo,prep,page,W,H,{motion:motionAt(3.1,1),dissolve:.5});let diff=0;for(let i=0;i<W*H*3;i++)diff+=Math.abs(meio.rgb[i]-200);assert.ok(diff/(W*H*3)>5,'no meio ainda há fumaça e imagem');
});
