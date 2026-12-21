// Gravações da própria voz guardadas no aparelho: Documentos/minhas-gravacoes, com indice.json
// (nome, formato, duração medida no arquivo, tamanho e data). Lógica pura em gravadorVoz.ts.
import {Directory,File,Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import {acrescentarGravacao,arquivoDaGravacao,conferirGravacao,escreverIndice,lerIndice,limparNome,removerGravacao,renomearGravacao,type Gravacao} from './gravadorVoz';

const pasta=()=>{const d=new Directory(Paths.document,'minhas-gravacoes');if(!d.exists)d.create({intermediates:true,idempotent:true});return d};
const indice=()=>new File(pasta(),'indice.json');

function gravarIndice(lista:readonly Gravacao[]){
 // Escreve num temporário e troca, para um corte no meio não apagar a lista.
 const tmp=new File(pasta(),'indice.tmp.json');if(tmp.exists)tmp.delete();tmp.create();tmp.writeSync(escreverIndice(lista));
 const atual=indice();if(atual.exists)atual.delete();tmp.moveSync(atual);
}

/** Gravações salvas que ainda têm o arquivo no aparelho, mais recentes primeiro. */
export function listarGravacoes():Gravacao[]{
 try{const f=indice();if(!f.exists)return [];return lerIndice(f.textSync()).filter(g=>new File(pasta(),g.arquivo).exists)}catch{return []}
}
export const arquivoDe=(g:Gravacao)=>new File(pasta(),g.arquivo);
export const uriDe=(g:Gravacao)=>arquivoDe(g).uri;
export async function bytesDe(g:Gravacao){const f=arquivoDe(g);if(!f.exists)throw Error('O arquivo da gravação não está mais no aparelho.');return f.bytes()}

/** Copia a gravação recém-feita (cache do gravador) para Documentos e registra no índice. */
export async function salvarGravacao(uriTemporaria:string,nome:string,sugerido:string):Promise<Gravacao>{
 if(!uriTemporaria||!uriTemporaria.startsWith('file://'))throw Error('Não encontrei o arquivo gravado.');
 const origem=new File(uriTemporaria);if(!origem.exists)throw Error('Não encontrei o arquivo gravado.');
 const info=conferirGravacao(await origem.bytes());
 const id=Crypto.randomUUID(),nomeFinal=limparNome(nome,sugerido),arquivo=arquivoDaGravacao(nomeFinal,id,info.formato),destino=new File(pasta(),arquivo);
 if(destino.exists)throw Error('Já existe um arquivo com esse nome.');
 origem.copySync(destino);if(destino.size!==info.bytes){try{destino.delete()}catch{}throw Error('Cópia da gravação incompleta.')}
 const g:Gravacao={id,nome:nomeFinal,arquivo,formato:info.formato,duracaoMs:info.duracaoMs,bytes:info.bytes,criadoEm:Date.now()};
 try{gravarIndice(acrescentarGravacao(listarGravacoes(),g))}catch(e){try{destino.delete()}catch{}throw e}
 try{origem.delete()}catch{/* o cache se limpa sozinho */}
 return g;
}
export function apagarGravacao(g:Gravacao){gravarIndice(removerGravacao(listarGravacoes(),g.id));try{const f=arquivoDe(g);if(f.exists)f.delete()}catch{/* já apagado */}}
export function renomear(g:Gravacao,nome:string){const l=renomearGravacao(listarGravacoes(),g.id,nome);gravarIndice(l);return l.find(x=>x.id===g.id)??g}
/** Apaga uma tomada não salva (regravar ou sair sem salvar). */
export function descartarTemporario(uri:string|null|undefined){if(!uri)return;try{const f=new File(uri);if(f.exists)f.delete()}catch{/* nada a apagar */}}
