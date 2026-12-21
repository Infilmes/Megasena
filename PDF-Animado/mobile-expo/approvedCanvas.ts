// Escolhe, para cada tela, a versão expandida do layout aprovado que cobre a tela inteira
// e calcula onde o layout original (e seus botões) fica, sempre inteiro na área livre.
export type CanvasVariant={source:number;width:number;height:number;offsetX:number;offsetY:number};
export type Placement={variant:CanvasVariant;scale:number;left:number;top:number};
export function placeApproved(variants:readonly CanvasVariant[],design:{width:number;height:number},screen:{width:number;height:number},safe:{top:number;bottom:number;left:number;right:number}):Placement{
 const ratio=screen.width/screen.height;
 const ordered=[...variants].sort((a,b)=>Math.abs(Math.log(a.width/a.height/ratio))-Math.abs(Math.log(b.width/b.height/ratio)));
 const freeW=screen.width-safe.left-safe.right,freeH=screen.height-safe.top-safe.bottom;
 const fit=Math.min(freeW/design.width,freeH/design.height);
 const place=(v:CanvasVariant,scale:number)=>({variant:v,scale,left:safe.left+(freeW-design.width*scale)/2-v.offsetX*scale,top:safe.top+(freeH-design.height*scale)/2-v.offsetY*scale});
 const covers=(p:Placement)=>p.left<=0.5&&p.top<=0.5&&p.left+p.variant.width*p.scale>=screen.width-0.5&&p.top+p.variant.height*p.scale>=screen.height-0.5;
 // 1) maior tamanho possível do layout: cobre a tela com a versão de proporção mais próxima
 for(const v of ordered){const cover=Math.max(screen.width/v.width,screen.height/v.height);if(design.width*cover<=freeW+0.5&&design.height*cover<=freeH+0.5){const p=place(v,cover);if(covers(p))return p}}
 // 2) layout encaixado na área livre; usa a versão que ainda cobre a tela inteira
 for(const v of ordered){const p=place(v,fit);if(covers(p))return p}
 // 3) nenhuma cobre: a mais próxima, ampliada só o necessário para cobrir
 return place(ordered[0],fit);
}
