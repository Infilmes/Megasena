// Qualidade da imagem do Criar em 3D (Baixa / Média / Alta), somada ao modo de Renderização (Rápida / Realista).
// Lógica pura: o SceneCanvas lê este perfil para resolução de desenho, antisserrilhado (MSAA),
// sombras e tamanho e filtragem das texturas. A malha segue `detail` (comQualidade liga Baixa à malha rápida).
import type {SceneDraft} from './sceneModel.ts';

export type Qualidade='baixa'|'media'|'alta';
export const QUALIDADES:readonly (readonly [string,Qualidade])[]=[['Baixa','baixa'],['Média','media'],['Alta','alta']];
export const nomeQualidade=(q:Qualidade)=>QUALIDADES.find(x=>x[1]===q)![0];

export type PerfilRender={
 /** Pixels desenhados por ponto da tela (resolução real da imagem). */
 pixelRatio:number;
 /** Amostras de antisserrilhado (WebGPU: 1 ou 4; 0 = desligado). */
 msaa:0|4;
 /** Sombras suaves (só na Renderização Realista): lado do mapa de sombra e raio do borrão. */
 sombra:{ativa:boolean;mapa:number;raio:number};
 /** Lado máximo das texturas em pixels (imagens maiores são reduzidas antes de ir para a GPU). */
 texturaMax:number;
 anisotropia:number;
 tonsCinema:boolean;
};

/** Qualidade gravada na cena; cenas antigas (sem o campo) seguem a malha: detalhada = Alta, rápida = Baixa. */
export function qualidadeDa(s:Pick<SceneDraft,'detail'|'quality'>):Qualidade{return s.quality??(s.detail==='detailed'?'alta':'baixa')}

/** Troca a qualidade e mantém a malha coerente (Baixa = malha rápida). */
export function comQualidade<T extends SceneDraft>(s:T,q:Qualidade):T{return {...s,quality:q,detail:q==='baixa'?'fast':'detailed'}}

/**
 * Perfil para o aparelho: `dpr` = densidade da tela (PixelRatio), `anisoMax` = limite da GPU.
 * Alta + Realista reproduz exatamente o que a Realista fazia antes (até 3×, sombra 2048, raio 6, MSAA 4).
 */
export function perfilRender(q:Qualidade,render:'fast'|'realistic'|undefined,dpr:number,anisoMax=16):PerfilRender{
 const realista=render==='realistic',d=Number.isFinite(dpr)&&dpr>0?dpr:1,a=Math.max(1,Math.floor(anisoMax));
 if(q==='baixa')return {pixelRatio:Math.min(1,d),msaa:0,sombra:{ativa:realista,mapa:512,raio:2},texturaMax:512,anisotropia:1,tonsCinema:realista};
 if(q==='media')return {pixelRatio:Math.min(realista?2:1.5,d),msaa:4,sombra:{ativa:realista,mapa:1024,raio:4},texturaMax:1024,anisotropia:Math.min(4,a),tonsCinema:realista};
 return {pixelRatio:Math.min(realista?3:2,d),msaa:4,sombra:{ativa:realista,mapa:2048,raio:6},texturaMax:realista?4096:2048,anisotropia:Math.min(16,a),tonsCinema:realista};
}

/** Tamanho em que uma textura de w × h vai para a GPU com o limite `max` (proporção mantida). */
export function ladoTextura(w:number,h:number,max:number){if(!(w>0&&h>0))throw Error('Textura sem tamanho.');const f=Math.min(1,max/Math.max(w,h));return {largura:Math.max(1,Math.round(w*f)),altura:Math.max(1,Math.round(h*f)),reduzida:f<1}}

/** Texto curto para o aviso da tela. */
export function textoQualidade(q:Qualidade,render:'fast'|'realistic'|undefined,dpr:number){
 const p=perfilRender(q,render,dpr);
 return 'Qualidade '+nomeQualidade(q)+': imagem em '+p.pixelRatio.toFixed(1).replace('.',',')+'×, '+(p.msaa?'bordas suavizadas':'sem suavizar bordas')+', texturas até '+p.texturaMax+' px'+(p.sombra.ativa?', sombra '+p.sombra.mapa:'')+'.';
}
