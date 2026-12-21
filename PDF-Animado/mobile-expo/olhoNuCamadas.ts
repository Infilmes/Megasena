// Prepara as camadas do "3D a olho nu" no aparelho (uma vez por foto + mapa) e guarda em cache como PNG,
// para o visualizador, a camada do Animar e o leitor do PDF mostrarem com <Image> e transformações nativas.
import {Directory,File,Paths} from 'expo-file-system';
import {decodificarImagem} from './profundidadeImagem.ts';
import {recorteSeguro,recortar} from './profundidadeMotor.ts';
import {montarCena} from './olhoNu.ts';
import {encodePNG} from './cenaPng.ts';

export type CamadasProntas={width:number;height:number;camadas:{uri:string;z:number}[]};
const memoria=new Map<string,Promise<CamadasProntas>>();
const chave=(s:string)=>{let h=2166136261,g=5381;for(const c of s){h=Math.imul(h^c.charCodeAt(0),16777619);g=(Math.imul(g,33)+c.charCodeAt(0))|0}return (h>>>0).toString(16)+(g>>>0).toString(16)};

/** Lê o mapa de profundidade em PNG cinza (canal vermelho) gravado pelo cálculo no aparelho. */
export function lerMapaPng(bytes:Uint8Array){const m=decodificarImagem(bytes),d=new Uint8Array(m.width*m.height);for(let i=0;i<d.length;i++)d[i]=m.data[4*i];return {width:m.width,height:m.height,data:d}}

async function montar(fotoUri:string,mapaUri:string):Promise<CamadasProntas>{
 const f=new File(fotoUri),m=new File(mapaUri);if(!f.exists||!m.exists)throw Error('Foto ou mapa de profundidade ausente.');
 const dir=new Directory(Paths.cache,'olhonu-'+chave(fotoUri+'|'+f.size+'|'+mapaUri+'|'+m.size)),meta=new File(dir,'meta.json');
 if(meta.exists){try{const r=JSON.parse(meta.textSync()) as CamadasProntas;if(r.camadas.every(c=>new File(c.uri).exists))return r}catch{/* refaz */}}
 if(!dir.exists)dir.create({intermediates:true,idempotent:true});
 const inteira=decodificarImagem(await f.bytes()),foto=recortar(inteira,recorteSeguro(inteira));
 const cena=montarCena(foto,lerMapaPng(await m.bytes()),{camadas:6,lado:900}),camadas:{uri:string;z:number}[]=[];
 cena.camadas.forEach((c,k)=>{const arq=new File(dir,`camada-${k}.png`);if(arq.exists)arq.delete();arq.create();arq.writeSync(encodePNG(cena.width,cena.height,c.rgba,{opaque:k===0}));camadas.push({uri:arq.uri,z:c.z})});
 const r={width:cena.width,height:cena.height,camadas};if(meta.exists)meta.delete();meta.create();meta.writeSync(JSON.stringify(r));return r;
}
export function prepararCamadas(fotoUri:string,mapaUri:string){const k=fotoUri+'|'+mapaUri;let p=memoria.get(k);if(!p){p=montar(fotoUri,mapaUri);p.catch(()=>memoria.delete(k));memoria.set(k,p)}return p}
