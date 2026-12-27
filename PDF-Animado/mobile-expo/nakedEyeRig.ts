// Rig de movimento (piscar, expressão, respiração) do motor Naked Eye do ChatGPT/Floot
// (historico/floot/snapshot-2026-12-02/helpers/nakedEyeRig.tsx), trazido em TypeScript puro.
// O detector original baixava MediaPipe de um CDN (proibido offline); aqui fica só a matemática, que recebe
// pontos de rosto (468, índices FaceMesh) e de corpo (33, índices Pose) de qualquer detector local.
export type Point={x:number;y:number};
export type MotionRegion={center:Point;radius:Point;dx:number;dy:number;kind:'blink'|'expression'|'body'};
export type MotionRig={version:1;source:'landmarks';regions:MotionRegion[];faces:number;bodies:number};
const average=(a:Point,b:Point)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});

export function validateRig(r:MotionRig){
 if(r.version!==1||r.source!=='landmarks'||!Array.isArray(r.regions)||r.regions.length>64||!Number.isInteger(r.faces)||!Number.isInteger(r.bodies)||r.faces<0||r.bodies<0)throw Error('Rig inválido');
 for(const z of r.regions){if(!['blink','expression','body'].includes(z.kind)||![z.center.x,z.center.y,z.radius.x,z.radius.y,z.dx,z.dy].every(Number.isFinite)||z.radius.x<=0||z.radius.y<=0||z.radius.x>1||z.radius.y>1||Math.abs(z.dx)>.04||Math.abs(z.dy)>.04||z.center.x<0||z.center.x>1||z.center.y<0||z.center.y>1)throw Error('Região inválida')}
 return r;
}
/** Deformação no ponto (u,v): piscar, expressão e corpo, com peso gaussiano de cada região. */
export function fieldAt(r:MotionRig|undefined,u:number,v:number){
 let blink=0,ex=0,ey=0,bx=0,by=0;
 for(const z of r?.regions??[]){const d=((u-z.center.x)/z.radius.x)**2+((v-z.center.y)/z.radius.y)**2,w=Math.exp(-d*3);
  if(z.kind==='blink')blink+=w*(v-z.center.y);else if(z.kind==='expression'){ex+=w*z.dx;ey+=w*z.dy}else{bx+=w*z.dx;by+=w*z.dy}}
 return {blink,ex,ey,bx,by};
}
export function rigFromLandmarks(faces:Point[][],poses:Point[][]):MotionRig{
 const regions:MotionRegion[]=[];
 for(const a of faces.slice(0,3)){if(a.length<468)continue;const width=Math.abs(a[234].x-a[454].x),height=Math.abs(a[10].y-a[152].y);if(width<.045||height<.045)continue;
  for(const [i,j] of [[33,133],[362,263]]){const c=average(a[i],a[j]);regions.push({center:c,radius:{x:Math.max(.014,Math.abs(a[i].x-a[j].x)*.7),y:Math.max(.008,height*.12)},dx:0,dy:0,kind:'blink'})}
  const m=average(a[61],a[291]);regions.push({center:m,radius:{x:Math.max(.015,width*.22),y:Math.max(.012,height*.18)},dx:0,dy:Math.min(.008,height*.035),kind:'expression'});
  for(const i of [70,300])regions.push({center:a[i],radius:{x:Math.max(.015,width*.14),y:Math.max(.012,height*.1)},dx:0,dy:-Math.min(.005,height*.025),kind:'expression'})}
 for(const a of poses.slice(0,3)){if(a.length<25)continue;const l=a[11],r=a[12],hips=average(a[23],a[24]),c=average(l,r),w=Math.max(.045,Math.abs(l.x-r.x));
  regions.push({center:c,radius:{x:Math.min(.5,w*.9),y:Math.min(.4,Math.max(.06,Math.abs(hips.y-c.y)*.65))},dx:Math.min(.008,w*.025),dy:-Math.min(.013,w*.06),kind:'body'})}
 return validateRig({version:1,source:'landmarks',regions:regions.filter(z=>z.center.x>=0&&z.center.x<=1&&z.center.y>=0&&z.center.y<=1),faces:faces.length,bodies:poses.length});
}
