import { NakedEyeScene } from './NakedEyeScene.ts';
import { validateDepth, type DepthField } from './nakedEyeMath.ts';
type Publication={manifest:{illustrations?:unknown[];reviewOnly?:boolean;releaseApproved?:boolean};readResource(reference:string):Promise<Blob>};
type Ill={pageIndex:number;approvalStatus:string;localImagePath:string;depthMapPath:string};
const reference=/^pdfanimado-resource:[a-f0-9]{64}$/;
const modelHash='fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d';
const seen=new Set<number>();let pub:Publication|null=null,revision=0,scene:NakedEyeScene|null=null,url:string|null=null;
const host=document.createElement('div');host.id='embedded-neural-illustration';host.hidden=true;
Object.assign(host.style,{position:'fixed',zIndex:'1000',inset:'0',margin:'auto',width:'min(100vw, 56.25dvh)',height:'min(100dvh, 177.7778vw)',overflow:'hidden',cursor:'pointer',background:'transparent'});
host.setAttribute('role','button');host.setAttribute('aria-label','Toque para revelar o texto');host.tabIndex=0;document.body.append(host);
const status=document.createElement('span');status.id='embedded-depth-status';status.setAttribute('role','status');document.getElementById('page-media')?.after(status);
const review=document.createElement('button');review.id='review-pending-illustration';review.type='button';review.hidden=true;review.textContent='Visualizar ilustração pendente (somente revisão)';status.after(review);
let currentIndex=-1;
const isReview=(p:Publication)=>p.manifest.reviewOnly===true&&p.manifest.releaseApproved===false;
function pending(p:Publication,index:number){return (p.manifest.illustrations??[]).some(x=>!!x&&typeof x==='object'&&(x as Ill).pageIndex===index&&(x as Ill).approvalStatus==='PENDING')}
review.addEventListener('click',()=>{if(pub&&isReview(pub)&&pending(pub,currentIndex)){review.hidden=true;void show(pub,currentIndex,true)}});
function clear(){++revision;scene?.dispose();scene=null;host.replaceChildren();host.hidden=true;if(url){URL.revokeObjectURL(url);url=null}}
function reveal(){scene?.reveal()}
host.addEventListener('click',reveal);host.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();reveal()}});
async function show(current:Publication,index:number,reviewPending=false){
 const token=revision;
 const choices=(current.manifest.illustrations??[]).filter((x):x is Ill=>!!x&&typeof x==='object'&&(x as Ill).pageIndex===index&&((x as Ill).approvalStatus==='APPROVED'||(reviewPending&&isReview(current)&&(x as Ill).approvalStatus==='PENDING'))&&reference.test((x as Ill).localImagePath)&&reference.test((x as Ill).depthMapPath));
 if(choices.length!==1||seen.has(index))return;
 const item=choices[0];let temporary:string|null=null;
 try{
  const [photo,raw]=await Promise.all([current.readResource(item.localImagePath),current.readResource(item.depthMapPath)]);
  if(token!==revision)return;
  if(!photo.type.startsWith('image/')||raw.type!=='application/vnd.pdfanimado.depth+json'||raw.size>65536)throw Error('Recursos 3D incompatíveis');
  const d=JSON.parse(await raw.text());if(d.origin!=='neural'||d.modelSha256!==modelHash||d.imageSha256!==item.localImagePath.slice('pdfanimado-resource:'.length))throw Error('Profundidade não corresponde à ilustração');
  if(d.columns!==72||d.rows!==128||typeof d.samples!=='string')throw Error('Mapa incompatível');
  const bytes=Uint8Array.from(atob(d.samples),c=>c.charCodeAt(0));const depth:DepthField=validateDepth({width:d.columns,height:d.rows,data:bytes,origin:'neural'});
  temporary=URL.createObjectURL(photo);const image=new Image();image.src=temporary;await image.decode();
  if(token!==revision)return;
  if(Math.abs(image.naturalWidth/image.naturalHeight-9/16)>.01)throw Error('Imagem fora da proporção 9:16');
  url=temporary;temporary=null;host.hidden=false;
  scene=new NakedEyeScene(host,{image,depth,reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,onClosed:()=>{if(token===revision){scene=null;clear();status.textContent='Texto revelado.'}}});
  seen.add(index);status.textContent='';
 }catch(e){if(token===revision){clear();status.textContent='Ilustração 3D indisponível: '+(e instanceof Error?e.message:String(e))}}
 finally{if(temporary)URL.revokeObjectURL(temporary)}
}
window.addEventListener('pdfanimado:reader-state',event=>{
 const detail=(event as CustomEvent<{publication:Publication|null;pageIndex:number}>).detail;
 clear();if(pub!==detail.publication){seen.clear();pub=detail.publication}
 currentIndex=detail.pageIndex;review.hidden=true;status.textContent='';if(pub){review.hidden=!(isReview(pub)&&pending(pub,currentIndex)&&!seen.has(currentIndex));void show(pub,currentIndex);}
});
window.addEventListener('pagehide',clear);
