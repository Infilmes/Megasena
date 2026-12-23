// Regras puras da tela do Reprodutor (sem React): formato visível do item (MP4, MP3…),
// rótulos de tipo/duração e a leitura do pedido digitado no Estúdio ("Reprodutor: …").
import {semAcento} from './studioPromptRouter.ts';

const extensao=(nome:string)=>(/\.([a-z0-9]{1,5})$/i.exec(nome)?.[1]??'').toLowerCase();
/** Formato mostrado no item: extensão do arquivo guardado; se o app guardou como .bin, a do nome original. */
export function formatoDoItem(arquivo:string,nome:string):string{
 let e=extensao(arquivo);if(!e||e==='bin')e=extensao(nome);
 return e&&e!=='bin'?e.toUpperCase():'Arquivo';
}
export const tipoDoItem=(kind:'audio'|'video')=>kind==='audio'?'Áudio':'Vídeo';
/** Título sem a extensão (o nome completo continua no testID e na leitura de tela). */
export function tituloDoItem(nome:string){const t=nome.replace(/\.[a-z0-9]{1,5}$/i,'').trim();return t||nome}
/** Velocidade no padrão brasileiro: 1 → "1,0x", 1.25 → "1,25x". */
export function rotuloVelocidade(v:number){const t=Number.isInteger(v)?v.toFixed(1):String(v);return t.replace('.',',')+'x'}

const VAZIAS=new Set(['toque','tocar','toca','reproduza','reproduzir','reproduz','ouvir','ouca','ouça','assistir','assista','abra','abrir','reprodutor','player','o','a','os','as','meu','minha','meus','minhas','de','do','da','dos','das','no','na','em','um','uma','e','com','para','pra','por','video','videos','audio','audios','musica','musicas','arquivo','arquivos','legenda','legendas','gere','gerar','crie','criar','coloque','colocar','faca','fazer','pela','pelo','fala','agora','favor','me','mostre','mostrar','que','isso','esse','essa','este','esta']);
export type PedidoReprodutor={indice:number;legenda:boolean;mensagem:string};
/** Interpreta o texto do Estúdio: qual item da biblioteca abrir (pelas palavras do nome) e se pediu legenda pela fala. */
export function interpretarPedido(texto:string,itens:readonly {name:string;kind:'audio'|'video'}[]):PedidoReprodutor{
 const t=semAcento(String(texto??'')).slice(0,2000);
 const legenda=/\blegend/.test(t);
 const querAudio=/\b(audio|musica|ouvir|ouca|podcast|narracao)\b/.test(t),querVideo=/\b(video|assistir|assista|filme|clipe)\b/.test(t);
 const palavras=t.split(/[^a-z0-9]+/).filter(p=>p.length>=2&&!VAZIAS.has(p));
 let melhor=-1,nota=0;
 itens.forEach((it,i)=>{const nome=semAcento(tituloDoItem(it.name));let n=0;for(const p of palavras)if(nome.includes(p))n+=p.length;if(legenda&&it.kind==='video'&&(n>0||!palavras.length))n+=.5;if(n>nota){nota=n;melhor=i}});
 if(melhor<0&&nota===0&&!palavras.length&&(querAudio||querVideo||legenda)){const k=querAudio&&!querVideo&&!legenda?'audio':'video';melhor=itens.findIndex(i=>i.kind===k)}
 const cita='Pedido do Estúdio: "'+String(texto).trim().slice(0,120)+'". ';
 if(!itens.length)return {indice:-1,legenda,mensagem:cita+'A biblioteca está vazia: importe um arquivo ou grave um vídeo seu.'};
 if(melhor<0)return {indice:-1,legenda,mensagem:cita+'Nenhum item da biblioteca tem esse nome. Escolha um abaixo.'};
 return {indice:melhor,legenda:legenda&&itens[melhor].kind==='video',mensagem:cita+'Abrindo '+itens[melhor].name+(legenda&&itens[melhor].kind==='video'?' e gerando a legenda pela fala.':'.')};
}
