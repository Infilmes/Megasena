// Gravar um vídeo da própria pessoa falando (aula, curso, explicação) — lógica pura,
// conferida por node --test em gravadorVideo.test.ts. A tela fica em GravadorVideo.tsx.
//
// Formato: a câmera nativa do expo-camera grava H.264 + AAC.
//  - Android (CameraX/MediaMuxer): arquivo MP4 (.mp4).
//  - iPhone/iPad (AVCaptureMovieFileOutput): o expo-camera 58 sempre escreve QuickTime (.mov),
//    que é a mesma estrutura de caixas do MP4 (ftyp/moov/mdat). Pedimos o codec 'avc1' (H.264),
//    não o HEVC; o som sai em AAC. O leitor do PDF Animado reconhece o arquivo pelo conteúdo
//    (caixa ftyp -> video/mp4, nativePageMedia.localMediaMime) e não pela extensão.
// Limite: cada mídia de página aceita até 64 MB (nativePageMedia.buildPageMediaBatch) e o PDF
// inteiro até 128 MB de mídias. O gravador para sozinho em 60 MB (margem) ou no tempo máximo.
import {mp4Duration} from './timedVideo.ts';
import type {TimedAudio} from './timedAudio.ts';
import type {StagedMedia} from './nativePageMedia.ts';

export const LIMITE_MIDIA_PAGINA_BYTES=64*1024*1024;
export const LIMITE_MIDIAS_PDF_BYTES=128*1024*1024;
/** O gravador para sozinho aqui (margem de 4 MB abaixo do limite de mídia por página). */
export const LIMITE_VIDEO_BYTES=60*1024*1024;
export const LIMITE_VIDEO_MS=20*60*1000;
export const MAX_VIDEOS=100;
export const ROTULO_MEU_VIDEO='Meu vídeo';
/** Som AAC estimado com folga para o cálculo do tempo máximo. */
const AUDIO_BPS=160_000;

export type Camera='front'|'back';
export type QualidadeVideo={id:'normal'|'economica';rotulo:string;videoQuality:'720p'|'480p';bitrate:number};
export const QUALIDADES:readonly QualidadeVideo[]=[
 {id:'normal',rotulo:'Normal (720p)',videoQuality:'720p',bitrate:2_500_000},
 {id:'economica',rotulo:'Aula longa (480p)',videoQuality:'480p',bitrate:700_000},
];
export const qualidade=(id:string)=>QUALIDADES.find(q=>q.id===id)??QUALIDADES[0];
/** Tempo máximo em segundos que cabe no limite de tamanho (com 10% de folga), até 20 minutos. */
export function duracaoMaximaSeg(q:QualidadeVideo){
 const bps=q.bitrate+AUDIO_BPS;return Math.max(10,Math.min(LIMITE_VIDEO_MS/1000,Math.floor(LIMITE_VIDEO_BYTES*8*.9/bps)));
}
/** Opções para CameraView.recordAsync: limites e H.264 no iPhone (sem codec o iOS ignora o bitrate). */
export function opcoesGravacao(q:QualidadeVideo,plataforma:string){
 const o:{maxDuration:number;maxFileSize:number;progressUpdateInterval:number;codec?:'avc1'}={maxDuration:duracaoMaximaSeg(q),maxFileSize:LIMITE_VIDEO_BYTES,progressUpdateInterval:.25};
 if(plataforma==='ios')o.codec='avc1';
 return o;
}

// ---- Estados do gravador ----
export type FaseVideo='pronto'|'gravando'|'pausado'|'parando'|'gravado'|'assistindo';
export type AcaoVideo='gravar'|'pausar'|'continuar'|'parar'|'terminou'|'falhou'|'assistir'|'pararAssistir'|'regravar'|'salvar';
const transicoes:Record<FaseVideo,Partial<Record<AcaoVideo,FaseVideo>>>={
 pronto:{gravar:'gravando'},
 gravando:{pausar:'pausado',parar:'parando',terminou:'gravado',falhou:'pronto'},
 pausado:{continuar:'gravando',parar:'parando',terminou:'gravado',falhou:'pronto'},
 parando:{terminou:'gravado',falhou:'pronto'},
 gravado:{assistir:'assistindo',regravar:'pronto',salvar:'pronto'},
 assistindo:{pararAssistir:'gravado',regravar:'pronto',salvar:'pronto'},
};
export function podeFazerVideo(fase:FaseVideo,acao:AcaoVideo,pausaSuportada=true){
 if((acao==='pausar'||acao==='continuar')&&!pausaSuportada)return false;
 return transicoes[fase][acao]!==undefined;
}
export function proximaFaseVideo(fase:FaseVideo,acao:AcaoVideo):FaseVideo{
 const n=transicoes[fase]?.[acao];if(!n)throw Error('Ação "'+acao+'" não vale agora.');return n;
}
/** A câmera (frente/trás) e a qualidade só mudam antes de gravar: virar a câmera no meio para a gravação. */
export const podeTrocarCamera=(fase:FaseVideo)=>fase==='pronto';
export function dicaDaFaseVideo(f:FaseVideo,pausaSuportada=true){
 switch(f){
  case 'pronto':return 'Escolha a câmera e toque em Gravar. Fale olhando para a lente.';
  case 'gravando':return pausaSuportada?'Gravando. Pause quando quiser ou toque em Parar.':'Gravando. Toque em Parar quando terminar.';
  case 'pausado':return 'Pausado. Toque em Continuar para seguir no mesmo vídeo.';
  case 'parando':return 'Terminando o arquivo do vídeo…';
  case 'gravado':return 'Assista ao vídeo. Se gostou, dê um nome e salve. Se não, regrave.';
  case 'assistindo':return 'Tocando o vídeo gravado.';
 }
}
/** Texto quando o aparelho não pausa a gravação (iPhone com iOS abaixo de 18). */
export const AVISO_SEM_PAUSA='Este aparelho não pausa a gravação de vídeo (no iPhone, pausar precisa do iOS 18 ou mais novo). Grave de uma vez e use Regravar se errar.';

// ---- Nome e relógio ----
export function nomeVideo(agora:Date,titulo=''){
 const d=(n:number)=>String(n).padStart(2,'0'),t=titulo.replace(/\s+/g,' ').trim().slice(0,60);
 return (t||ROTULO_MEU_VIDEO)+' '+d(agora.getDate())+'-'+d(agora.getMonth()+1)+'-'+agora.getFullYear()+' '+d(agora.getHours())+'h'+d(agora.getMinutes());
}
export function limparNomeVideo(nome:string,sugerido:string){const n=nome.replace(/[\u0000-\u001f]/g,'').replace(/\s+/g,' ').trim().slice(0,80);return n||sugerido}
export type Recipiente='mp4'|'mov';
export function arquivoDoVideo(nome:string,id:string,recipiente:Recipiente){
 if(!/^[a-z0-9-]{6,64}$/i.test(id))throw Error('Identificador de vídeo inválido.');
 const base=nome.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9 ._-]+/g,'').replace(/\s+/g,' ').trim().slice(0,60)||'Video';
 return base+' '+id.slice(0,8)+'.'+recipiente;
}
export function relogioVideo(ms:number){const s=Math.max(0,Math.floor((Number.isFinite(ms)?ms:0)/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
export const megas=(bytes:number)=>(Math.max(0,bytes)/1048576).toFixed(1)+' MB';

// ---- Arquivo gravado ----
type Caixa={tipo:string;inicio:number;fim:number};
function caixas(b:Uint8Array,inicio:number,fim:number,orcamento:{n:number}):Caixa[]{
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),out:Caixa[]=[];
 for(let at=inicio;at<fim;){
  if(--orcamento.n<0||fim-at<8)throw Error('Estrutura de vídeo inválida.');
  let tam=v.getUint32(at),cab=8;const tipo=String.fromCharCode(...b.subarray(at+4,at+8));
  if(tam===1){if(fim-at<16)throw Error('Estrutura de vídeo truncada.');const n=v.getBigUint64(at+8);if(n>BigInt(fim-at))throw Error('Estrutura de vídeo truncada.');tam=Number(n);cab=16}else if(tam===0)tam=fim-at;
  if(tam<cab||tam>fim-at)throw Error('Estrutura de vídeo truncada.');out.push({tipo,inicio:at+cab,fim:at+tam});at+=tam;
 }
 return out;
}
export type InfoVideo={recipiente:Recipiente;duracaoMs:number;bytes:number;temImagem:boolean;temSom:boolean;codecImagem:string|null;codecSom:string|null};
/** Confere o vídeo gravado pelo conteúdo: caixas MP4/QuickTime, faixa de imagem, faixa de som e duração do cabeçalho. */
export function conferirVideo(bytes:Uint8Array):InfoVideo{
 if(!(bytes instanceof Uint8Array)||bytes.length<64)throw Error('O vídeo ficou vazio. Grave de novo.');
 if(bytes.length>LIMITE_MIDIA_PAGINA_BYTES)throw Error('Vídeo grande demais (máximo 64 MB por página). Grave mais curto ou use "Aula longa".');
 const tag=(i:number,s:string)=>Array.from(s).every((c,k)=>bytes[i+k]===c.charCodeAt(0));
 if(!tag(4,'ftyp'))throw Error('O arquivo gravado não é um vídeo MP4.');
 const recipiente:Recipiente=tag(8,'qt  ')?'mov':'mp4';
 let duracaoMs:number;try{duracaoMs=mp4Duration(bytes)}catch(e){throw Error('O vídeo gravado não pôde ser lido: '+(e instanceof Error?e.message:String(e)))}
 const orc={n:100000},topo=caixas(bytes,0,bytes.length,orc),moov=topo.find(c=>c.tipo==='moov')!;
 let temImagem=false,temSom=false,codecImagem:string|null=null,codecSom:string|null=null;
 for(const trak of caixas(bytes,moov.inicio,moov.fim,orc).filter(c=>c.tipo==='trak')){
  const mdia=caixas(bytes,trak.inicio,trak.fim,orc).find(c=>c.tipo==='mdia');if(!mdia)continue;
  const filhos=caixas(bytes,mdia.inicio,mdia.fim,orc),hdlr=filhos.find(c=>c.tipo==='hdlr');if(!hdlr||hdlr.fim-hdlr.inicio<12)continue;
  const tipo=String.fromCharCode(...bytes.subarray(hdlr.inicio+8,hdlr.inicio+12));
  // Codec: mdia > minf > stbl > stsd (caixa cheia: versão/flags + quantidade) > primeira entrada.
  let codec:string|null=null;
  try{const minf=filhos.find(c=>c.tipo==='minf'),stbl=minf&&caixas(bytes,minf.inicio,minf.fim,orc).find(c=>c.tipo==='stbl'),stsd=stbl&&caixas(bytes,stbl.inicio,stbl.fim,orc).find(c=>c.tipo==='stsd');
   if(stsd&&stsd.fim-stsd.inicio>=16)codec=String.fromCharCode(...bytes.subarray(stsd.inicio+12,stsd.inicio+16))}catch{codec=null}
  if(tipo==='vide'){temImagem=true;codecImagem??=codec}
  if(tipo==='soun'){temSom=true;codecSom??=codec}
 }
 if(!temImagem)throw Error('O arquivo gravado não tem imagem.');
 if(duracaoMs<1000)throw Error('Vídeo curto demais. Grave pelo menos 1 segundo.');
 if(duracaoMs>LIMITE_VIDEO_MS)throw Error('Vídeo longo demais (máximo 20 minutos).');
 return {recipiente,duracaoMs,bytes:bytes.length,temImagem,temSom,codecImagem,codecSom};
}
/** Aviso para a pessoa quando algo do vídeo merece atenção (sem som, codec fora do H.264/AAC). */
export function avisoDoVideo(i:Pick<InfoVideo,'temSom'|'codecImagem'|'codecSom'>){
 const avisos:string[]=[];
 if(!i.temSom)avisos.push('O vídeo ficou sem som: confira se o microfone foi liberado para o PDF Animado.');
 if(i.codecImagem&&i.codecImagem!=='avc1'&&i.codecImagem!=='avc3')avisos.push('A imagem foi gravada em '+i.codecImagem.trim()+' (não H.264); alguns aparelhos antigos podem não tocar.');
 if(i.temSom&&i.codecSom&&i.codecSom!=='mp4a')avisos.push('O som foi gravado em '+i.codecSom.trim()+' (não AAC).');
 return avisos.join(' ');
}

// ---- Teleprompter: o roteiro rola na tela enquanto a pessoa grava ----
export type Ritmo={id:'devagar'|'normal'|'rapido';rotulo:string;palavrasPorMinuto:number};
export const RITMOS:readonly Ritmo[]=[
 {id:'devagar',rotulo:'Devagar',palavrasPorMinuto:100},
 {id:'normal',rotulo:'Normal',palavrasPorMinuto:130},
 {id:'rapido',rotulo:'Rápido',palavrasPorMinuto:160},
];
export const ritmo=(id:string)=>RITMOS.find(r=>r.id===id)??RITMOS[1];
export const MAX_ROTEIRO=20000;
export function contarPalavras(texto:string){const t=texto.trim();return t?t.split(/\s+/u).length:0}
/** Tempo previsto para ler o roteiro em voz alta, em ms. */
export function tempoDeLeituraMs(texto:string,ppm:number){const p=contarPalavras(texto);if(!p||!(ppm>0))return 0;return Math.round(p*60000/ppm)}
/** Velocidade de rolagem (pixels por segundo) para o texto inteiro passar no tempo de leitura. */
export function velocidadeRolagem(alturaTexto:number,alturaJanela:number,leituraMs:number){
 const percurso=Math.max(0,alturaTexto-alturaJanela*.35);if(!(leituraMs>0)||!(percurso>0))return 0;return percurso/(leituraMs/1000);
}
/** Posição da rolagem depois de `decorridoMs` de gravação (só conta o tempo gravando, não o pausado). */
export function posicaoRolagem(decorridoMs:number,pxPorSeg:number,alturaTexto:number,alturaJanela:number,atrasoMs=1500){
 const max=Math.max(0,alturaTexto-alturaJanela*.35),t=Math.max(0,(Number.isFinite(decorridoMs)?decorridoMs:0)-atrasoMs);
 if(!(pxPorSeg>0))return 0;return Math.min(max,t/1000*pxPorSeg);
}
export const TAMANHOS_LETRA=[22,28,34] as const;

// ---- Lista de vídeos salvos (indice.json) ----
export type VideoGravado={id:string;nome:string;arquivo:string;recipiente:Recipiente;duracaoMs:number;bytes:number;temSom:boolean;criadoEm:number};
export function videoValido(x:unknown):x is VideoGravado{
 const g=x as VideoGravado;
 return !!g&&typeof g==='object'&&typeof g.id==='string'&&/^[a-z0-9-]{6,64}$/i.test(g.id)&&typeof g.nome==='string'&&g.nome.trim().length>0&&g.nome.length<=80
  &&typeof g.arquivo==='string'&&/^[A-Za-z0-9 ._-]{1,120}$/.test(g.arquivo)&&!g.arquivo.includes('..')&&(g.recipiente==='mp4'||g.recipiente==='mov')&&g.arquivo.endsWith('.'+g.recipiente)
  &&Number.isSafeInteger(g.duracaoMs)&&g.duracaoMs>0&&g.duracaoMs<=LIMITE_VIDEO_MS&&Number.isSafeInteger(g.bytes)&&g.bytes>=64&&g.bytes<=LIMITE_MIDIA_PAGINA_BYTES
  &&typeof g.temSom==='boolean'&&Number.isSafeInteger(g.criadoEm)&&g.criadoEm>=0;
}
export function lerIndiceVideos(texto:string|null|undefined):VideoGravado[]{
 if(!texto)return [];let bruto:unknown;try{bruto=JSON.parse(texto)}catch{return []}
 const lista=Array.isArray(bruto)?bruto:(bruto&&typeof bruto==='object'&&Array.isArray((bruto as {videos?:unknown}).videos)?(bruto as {videos:unknown[]}).videos:[]);
 const vistos=new Set<string>();
 return lista.filter(videoValido).filter(g=>!vistos.has(g.id)&&!!vistos.add(g.id)).sort((a,b)=>b.criadoEm-a.criadoEm).slice(0,MAX_VIDEOS);
}
export const escreverIndiceVideos=(lista:readonly VideoGravado[])=>JSON.stringify({versao:1,videos:lista});
export function acrescentarVideo(lista:readonly VideoGravado[],g:VideoGravado):VideoGravado[]{
 if(!videoValido(g))throw Error('Vídeo inválido.');
 if(lista.some(x=>x.id===g.id))throw Error('Vídeo repetido.');
 if(lista.length>=MAX_VIDEOS)throw Error('Limite de '+MAX_VIDEOS+' vídeos. Apague algum antes.');
 return [g,...lista];
}
export const removerVideo=(lista:readonly VideoGravado[],id:string)=>lista.filter(g=>g.id!==id);
export const descricaoVideo=(g:Pick<VideoGravado,'duracaoMs'|'bytes'|'recipiente'|'temSom'>)=>relogioVideo(g.duracaoMs)+' · '+g.recipiente.toUpperCase()+' · '+megas(g.bytes)+(g.temSom?'':' · sem som');

// ---- Uso nas telas ----
/** Mídia de página do Criar meu PDF Animado (kind 'video'), conferida depois por buildPageMediaBatch. */
export function midiaDaPagina(g:Pick<VideoGravado,'nome'>,pageIndex:number,bytes:Uint8Array):StagedMedia{
 if(!Number.isSafeInteger(pageIndex)||pageIndex<0)throw Error('Página inválida.');
 if(!(bytes instanceof Uint8Array)||bytes.length<64)throw Error('Vídeo vazio.');
 if(bytes.length>LIMITE_MIDIA_PAGINA_BYTES)throw Error('Vídeo grande demais para a página (máximo 64 MB).');
 return {kind:'video',pageIndex,title:(ROTULO_MEU_VIDEO+' · '+g.nome).slice(0,240),bytes};
}
/** Quanto ainda cabe de mídia no PDF (128 MB no total), para avisar antes de anexar. */
export function cabeNoPdf(jaUsados:readonly {bytes:Uint8Array}[],novo:number){
 const usado=jaUsados.reduce((n,m)=>n+m.bytes.length,0);return usado+novo<=LIMITE_MIDIAS_PDF_BYTES;
}
/** Faixa de vídeo da linha do tempo do Animar a partir do vídeo já copiado para o projeto. */
export function clipeVideoAnimar(g:Pick<VideoGravado,'nome'|'duracaoMs'>,id:string,localPath:string,inicioMs:number):TimedAudio{
 if(!localPath.startsWith('file:///'))throw Error('O vídeo precisa estar no aparelho.');
 if(!Number.isSafeInteger(g.duracaoMs)||g.duracaoMs<1)throw Error('Duração inválida.');
 const inicio=Math.max(0,Math.round(Number.isFinite(inicioMs)?inicioMs:0));
 return {id,title:(ROTULO_MEU_VIDEO+' · '+g.nome).slice(0,240),kind:'VIDEO',localPath,startMs:inicio,sourceDurationMs:g.duracaoMs,sourceInMs:0,sourceOutMs:g.duracaoMs,volume:1,muted:false};
}
/** Nome com extensão real para a biblioteca do Reprodutor (mediaLibrary.libraryItem decide pelo tipo). */
export const nomeNaBiblioteca=(g:Pick<VideoGravado,'nome'|'recipiente'>)=>g.nome.slice(0,230)+'.'+g.recipiente;
