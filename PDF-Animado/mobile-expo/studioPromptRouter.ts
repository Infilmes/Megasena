// Roteador do campo de texto do Estúdio: regras simples em português.
// 1) Prefixo explícito com dois-pontos ("Animar: …", "E-book: …", "3D: …").
// 2) Sem prefixo, a intenção pelo começo da frase ("anime…", "narre…", "toque…") ou por termo claro
//    ("pdf animado", "e-book", "3D"). "Ilustrar:" continua com a regra aprovada de approvedStudioModel.
import type {StudioRoute} from './studioNavigation.ts';
export type DestinoPrompt='illustrate'|'animation'|'ebook'|'animatedPDF'|'spatial'|'voices'|'media';
export type PedidoRoteado={destino:DestinoPrompt;texto:string;nome:string};
export const NOMES:Record<DestinoPrompt,string>={illustrate:'Ilustrar',animation:'Animar',ebook:'Criar meu e-book',animatedPDF:'Criar meu PDF Animado',spatial:'Criar em 3D',voices:'Narrar (Vozes)',media:'Reprodutor de áudio e vídeo'};
export const MAX_PEDIDO=12000;
export function semAcento(s:string){return s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase()}
// Prefixos aceitos antes de ":" (comparados sem acento e sem diferença de maiúsculas).
const PREFIXOS:[RegExp,DestinoPrompt][]=[
 [/^(ilustrar|ilustre|criar imagem|gerar imagem|imagem|illustrate|create (an )?image|image|draw)$/,'illustrate'],
 [/^(criar (meu )?pdf animado|pdf animado|(create (my )?|make )?animated pdf)$/,'animatedPDF'],
 [/^(animar|anime|animacao|criar animacao|animate|animation)$/,'animation'],
 [/^(criar (meu )?e-?book|e-?book|livro digital|livro|create (my )?e-?book|book)$/,'ebook'],
 [/^(criar em 3d|3d|modelo 3d|criar 3d|create in 3d|3d model)$/,'spatial'],
 [/^(narrar|narre|narracao|vozes|voz|ler em voz alta|leia em voz alta|falar|narrate|narration|voice|voices|read aloud)$/,'voices'],
 [/^(reprodutor|reproduzir|tocar|toque|player|audio|video|musica|play|music)$/,'media'],
];
// Intenção sem prefixo: ordem importa ("criar pdf animado" não pode cair em Animar).
const INTENCOES:[RegExp,DestinoPrompt][]=[
 [/\bpdf animado\b|\banimated pdf\b/,'animatedPDF'],
 [/^(ilustr(e|ar|a)|desenh(e|ar|a)|(cri(e|ar|a)|ger(e|ar|a)|fac(a|o)) (uma |um )?(imagem|ilustracao|desenho))\b|^(illustrate|draw|paint|(create|make|generate) (an? |me an? )?(image|picture|illustration|drawing))\b/,'illustrate'],
 [/^(anim(e|ar|a)|(cri(e|ar|a)|fac(a|o)) (uma )?animacao)\b|^(animate|(create|make) (an )?animation)\b/,'animation'],
 [/\be-?book\b|\blivro digital\b|^(write|create|make) (a |my )?book\b/,'ebook'],
 [/\b3d\b|\btridimensional\b/,'spatial'],
 [/^(narr(e|ar|a)|(leia|ler|le) (isto |isso |este texto |o texto )?em voz alta|fal(e|ar|a) (o texto|isto|isso)|dubl(e|ar))\b|^(narrate|read (this |it |the text )?(aloud|out loud)|say (this|it))\b/,'voices'],
 [/^(toc(ar|a)|toque|reproduz(ir|a)|ouvir|ouca|assistir|assista|abr(a|ir) o reprodutor)\b|\breprodutor\b|^(play|listen|watch)\b|\bplayer\b/,'media'],
];
export function rotearPrompt(bruto:string,ilustracaoAprovada:(s:string)=>string|null=()=>null):PedidoRoteado|null{
 if(typeof bruto!=='string')return null;
 const texto=bruto.trim();if(!texto||texto.length>MAX_PEDIDO)return null;
 const aprovado=ilustracaoAprovada(texto);if(aprovado)return {destino:'illustrate',texto:aprovado,nome:NOMES.illustrate};
 const m=/^([^:\n]{1,40}):\s*([\s\S]*)$/.exec(texto);
 if(m){const chave=semAcento(m[1]).replace(/\s+/g,' ').trim(),resto=m[2].trim();for(const [r,d] of PREFIXOS)if(r.test(chave))return resto?{destino:d,texto:resto,nome:NOMES[d]}:null}
 const norm=semAcento(texto);
 for(const [r,d] of INTENCOES)if(r.test(norm))return {destino:d,texto,nome:NOMES[d]};
 return null;
}
export function rotaDoDestino(d:DestinoPrompt):StudioRoute{return d}
export const AJUDA_PROMPT='Comece com o que quer fazer, por exemplo: "Ilustrar: …", "Animar: …", "E-book: …", "PDF Animado: …", "3D: …", "Narrar: …" ou "Reprodutor: …".';
