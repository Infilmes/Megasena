// Grava a capa embutida (extraída do MP3/M4A) ao lado da mídia, confirmando a gravação.
import {Directory,File} from 'expo-file-system';
import type {Capa} from './midiaFormatos';
export async function gravarCapa(pasta:Directory,id:string,capa:Capa):Promise<string|null>{
 const nome=id+'-capa.'+(capa.mime==='image/png'?'png':'jpg'),dest=new File(pasta,nome);
 if(dest.exists&&dest.size===capa.bytes.length)return nome;
 if(!dest.exists)dest.create();
 await dest.write(capa.bytes);
 return dest.size===capa.bytes.length?nome:null;
}
