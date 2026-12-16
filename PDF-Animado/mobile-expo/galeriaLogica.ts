// Regras puras de "Escolher foto da galeria": transforma a resposta do expo-image-picker no mesmo
// formato do seletor de Arquivos (expo-document-picker), para as telas usarem as duas origens iguais.
export type ItemEscolhido={uri:string;name:string;mimeType?:string;size?:number};
export type Escolha={canceled:true;assets:null}|{canceled:false;assets:ItemEscolhido[]};
export type FotoDaGaleria={uri:string;fileName?:string|null;mimeType?:string;fileSize?:number;type?:string|null;width?:number;height?:number};
const porExtensao:Record<string,string>={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',heic:'image/heic',heif:'image/heif',webp:'image/webp',gif:'image/gif',avif:'image/avif',tiff:'image/tiff',bmp:'image/bmp'};
export function tipoDaFoto(f:FotoDaGaleria){const ext=/\.([a-z0-9]{2,5})$/i.exec(f.fileName||f.uri)?.[1]?.toLowerCase()??'';const m=(f.mimeType||'').toLowerCase();return m.startsWith('image/')?(m==='image/jpg'?'image/jpeg':m):porExtensao[ext]??''}
/** O tipo pedido pela tela aceita este? ('image/*' aceita qualquer imagem; listas aceitam só os tipos listados). */
export function tipoAceito(pedido:string|string[]|undefined,mime:string){const lista=pedido===undefined?['image/*']:Array.isArray(pedido)?pedido:[pedido];return lista.some(t=>t==='*/*'||t===mime||(t.endsWith('/*')&&mime.startsWith(t.slice(0,-1))))}
const nomesTipo:Record<string,string>={'image/png':'PNG','image/jpeg':'JPEG','image/webp':'WEBP','image/heic':'HEIC','image/heif':'HEIF','image/gif':'GIF'};
/** Nome visível do arquivo (a galeria do iPhone às vezes não informa): nunca vazio, com extensão do tipo real. */
export function nomeDaFoto(f:FotoDaGaleria,mime:string,agora=Date.now()){const ext=mime==='image/png'?'png':mime==='image/jpeg'?'jpg':(mime.split('/')[1]||'img');const base=(f.fileName||'').replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g,' ').trim().replace(/\.[a-z0-9]{2,5}$/i,'');return (base||'Foto '+new Date(agora).toISOString().slice(0,19).replace('T',' ').replace(/:/g,'-'))+'.'+ext}
/**
 * Converte a resposta da galeria. Recusa com mensagem clara quando a foto não é de um tipo que a tela aceita
 * (ex.: HEIC ou WEBP numa tela que só aceita PNG/JPEG) ou quando não é um arquivo local.
 */
export function deGaleria(r:{canceled:boolean;assets:FotoDaGaleria[]|null},pedido?:string|string[],limiteBytes=64*1024*1024):Escolha{
 if(r.canceled||!r.assets?.length)return {canceled:true,assets:null};
 return {canceled:false,assets:r.assets.map(f=>{
  if(typeof f.uri!=='string'||!f.uri.startsWith('file://'))throw Error('A foto escolhida não ficou disponível no aparelho.');
  if(f.type&&f.type!=='image')throw Error('Escolha uma foto (vídeos não servem aqui).');
  const mime=tipoDaFoto(f);if(!mime)throw Error('Não reconheci o tipo desta foto.');
  if(!tipoAceito(pedido,mime)){const quer=(Array.isArray(pedido)?pedido:[pedido??'image/*']).map(t=>nomesTipo[t]??t).join(' ou ');throw Error('Esta foto é '+(nomesTipo[mime]??mime)+'. Aqui só serve '+quer+'. No iPhone, em Ajustes > Câmera > Formatos, escolha "Mais Compatível", ou use outra foto.')}
  if(f.fileSize!==undefined&&(!Number.isSafeInteger(f.fileSize)||f.fileSize<=0||f.fileSize>limiteBytes))throw Error('A foto passa do limite de '+Math.round(limiteBytes/1048576)+' MB.');
  return {uri:f.uri.replace(/^file:\/\/(?!\/)/,'file:///'),name:nomeDaFoto(f,mime),mimeType:mime,...(f.fileSize!==undefined?{size:f.fileSize}:{})}})}}
