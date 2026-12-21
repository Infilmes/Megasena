// Pacote .zip da exportação OBJ: modelo (.obj), materiais (.mtl) e as imagens das texturas juntos.
// Puro (fflate): testável com node --test; o app passa a leitura real dos bytes de cada textura.
import {zipSync,unzipSync,strToU8,strFromU8} from 'fflate';
import {exportSceneOBJ} from './sceneGeometry.ts';
import type {SceneDraft} from './sceneModel.ts';
import {imageSize} from './cenaImagem.ts';
const embutidas:Record<string,string>={'bundle:capa':'capa.jpg','bundle:contracapa':'contracapa.jpg','bundle:logo':'logo.png'};
/** Nome estável da textura no pacote: recursos embutidos pelo nome; fotos do aparelho numeradas. */
export function nomesDeTextura(){const nomes=new Map<string,string>();let n=0;return (uri:string)=>{let nome=nomes.get(uri);if(!nome){nome=embutidas[uri]??('textura-'+(++n)+(/\.png$/i.test(uri)?'.png':'.jpg'));nomes.set(uri,nome)}return nome}}
/**
 * Monta o .zip: base.obj, base.mtl e as texturas usadas. Cada imagem é conferida (PNG/JPEG de verdade,
 * extensão igual ao conteúdo) antes de entrar. Devolve os bytes e a lista do que foi incluído.
 */
export async function pacoteOBJ(cena:SceneDraft,base:string,lerTextura:(uri:string)=>Promise<Uint8Array>){
 if(!/^[a-zA-Z0-9-]{1,80}$/.test(base))throw Error('Nome do pacote inválido.');
 const out=exportSceneOBJ(cena,base+'.mtl',{texturas:nomesDeTextura()});
 const arquivos:Record<string,Uint8Array>={[base+'.obj']:strToU8(out.obj),[base+'.mtl']:strToU8(out.mtl)};
 for(const t of out.textures){const bytes=await lerTextura(t.uri),info=imageSize(bytes);if((info.mime==='image/png')!==t.file.endsWith('.png'))throw Error('Textura com formato diferente da extensão: '+t.file);arquivos[t.file]=bytes}
 const zip=zipSync(arquivos,{level:6,mtime:new Date('2026-01-01T00:00:00Z')});
 return {zip,arquivos:Object.keys(arquivos),texturas:out.textures.length}}
/** Abre o pacote de volta (para conferir o que foi gravado). */
export function abrirPacoteOBJ(zip:Uint8Array){const f=unzipSync(zip);const obj=Object.keys(f).find(n=>n.endsWith('.obj')),mtl=Object.keys(f).find(n=>n.endsWith('.mtl'));if(!obj||!mtl)throw Error('Pacote OBJ incompleto.');const mtlText=strFromU8(f[mtl]);const mapas=[...mtlText.matchAll(/^map_(?:Kd|d) (\S+)$/gm)].map(m=>m[1]);for(const m of mapas)if(!f[m])throw Error('Textura ausente no pacote: '+m);return {obj:strFromU8(f[obj]),mtl:mtlText,arquivos:f,mapas:[...new Set(mapas)]}}
