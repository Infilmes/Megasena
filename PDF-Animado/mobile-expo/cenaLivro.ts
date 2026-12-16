import {validateScene,type SceneDraft,type SceneObject} from './sceneModel.ts';
/** Proporção da capa original (capa.png 660×992, página 1 do PDF do livro). */
export const COVER_ASPECT=660/992;
const H=2,W=H*COVER_ASPECT,THICK=.4,BOX=1.5;
const o=(id:string,name:string,shape:SceneObject['shape'],extra:Partial<SceneObject>):SceneObject=>({id,name,shape,visible:true,position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],color:'#ffffff',metalness:0,roughness:.6,...extra});
/**
 * Cena padrão do livro, como itens editáveis da hierarquia: Livro 3D (capa, contracapa, páginas,
 * lombada), Logo (P), Pedestal, Luz Principal, Luz de Contorno e Câmera 1. A capa e a contracapa
 * usam as imagens originais do livro já existentes no projeto (cena-capa.jpg / cena-contracapa.jpg).
 */
export function bookScene(prefix='livro'):SceneDraft{
 const id=(s:string)=>prefix+'-'+s,book=id('grupo');
 const cover=(s:string,name:string,z:number,face:'front'|'back',uri:string)=>o(id(s),name,'cube',{parent:book,position:[0,0,z],scale:[W/BOX,H/BOX,.05/BOX],color:'#0d3b44',roughness:.45,texture:{uri,face}});
 return validateScene({version:1,detail:'detailed',
  camera:{azimuth:-22,elevation:12,distance:6.5,target:[0,-.1,0]},
  lighting:{ambient:.55,directional:2.2,rim:1.2,mainVisible:true,rimVisible:true,cameraName:'Câmera 1'},
  objects:[
   o(book,'Livro 3D','group',{position:[0,-.08,0],rotation:[0,15,0]}),
   cover('capa','Capa',THICK/2-.025,'front','bundle:capa'),
   cover('contracapa','Contracapa',-(THICK/2-.025),'back','bundle:contracapa'),
   o(id('paginas'),'Páginas','cube',{parent:book,position:[.03,0,0],scale:[(W-.07)/BOX,(H-.06)/BOX,(THICK-.1)/BOX],color:'#f3ead8',roughness:.9}),
   o(id('lombada'),'Lombada','cube',{parent:book,position:[-W/2+.02,0,0],scale:[.05/BOX,H/BOX,THICK/BOX],color:'#0d3b44',metalness:.25,roughness:.4}),
   o(id('logo'),'Logo (P)','image',{position:[1.25,.75,.35],scale:[.4,.4,.4],imageAspect:1,texture:{uri:'bundle:logo',face:'all'},transparent:true,roughness:.3}),
   o(id('pedestal'),'Pedestal','cylinder',{position:[0,-1.2,0],scale:[2,.15,2],color:'#bfe9f0',metalness:.8,roughness:.2}),
  ]});
}
