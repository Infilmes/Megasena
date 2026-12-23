// Parte do aparelho do Telão 3D REALISTA: liga telaoRealista.ts ao Ilustrar no aparelho (tradutor local + Z-Image),
// ao Aprimorar (Real-ESRGAN, se já baixado: textura 4x mais nítida), à profundidade no aparelho (Depth Anything V2),
// guarda a cena e a foto recortada em Documentos/telao-3d e exporta o MP4 (quadros da GPU → módulo de vídeo).
import {Directory, File, Paths} from 'expo-file-system';
import {encodePNG} from './cenaPng';
import {gerar} from './zimagePipeline';
import {lerTokenizador, motorDoAparelho, terminouGeracao} from './zimageNativo';
import {pedidoParaOMotor} from './traducaoNativo';
import {ampliar} from './realce';
import {ampliadorPronto, ampliadorDoAparelho} from './realceNativo';
import {ilustrarPronto, ferramentasDoAparelho} from './telaoCriadoArquivos';
import {montarCenaRealista, pedidoRealista, sujeitoDaDescricao, validarCenaRealista, type CenaRealista, type FundoRealista, type AnimacaoRealista} from './telaoRealista';
import {montarMP4} from './videoNativo';
import {nomeDoVideo, temposDosQuadros, trabalhoVideo} from './videoExportPlano';
import {apagarPasta, pastaQuadros, pastaVideos, type VideoPronto} from './exportarVideo';
import type {Imagem} from './profundidadeImagem';
import type {TelaoController} from './Telao3D';

export {ilustrarPronto};
export type RealistaPronto = {cena: CenaRealista; foto: Imagem};

/**
 * Descrição em português → foto realista (Z-Image, 4 passos, 320 px; ampliada 4x pelo Aprimorar se estiver baixado)
 * → profundidade → recorte e malha. A moldura (tela, celular, rede social) é desenhada pelo app, não pelo motor.
 */
export async function criarRealista(descricao: string, semente: number, avisar: (t: string) => void, cancelado: () => boolean, ajuste: {fundo?: FundoRealista; animacao?: AnimacaoRealista} = {}): Promise<RealistaPronto> {
  if (!ilustrarPronto()) throw Error('Instale o motor de imagens no Ilustrar primeiro (uma vez só; depois funciona sem internet).');
  avisar('Entendendo o pedido…');
  const ingles = (await pedidoParaOMotor(sujeitoDaDescricao(descricao) || descricao)).pedidoIngles, texto = pedidoRealista(ingles);
  let r;
  try { r = await gerar(motorDoAparelho(), lerTokenizador(), {texto, passos: 4, semente}, e => { if (e.fase === 'passo') avisar('Fazendo a foto: passo ' + (e.passo ?? 0) + ' de ' + (e.passos ?? 4)); }, cancelado); terminouGeracao(true); }
  catch (e) { terminouGeracao(false); throw e; }
  const L = 320, n = L * L, px = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) px[i * 4 + c] = Math.round(Math.min(1, Math.max(0, r.rgb[i * 3 + c])) * 255); px[i * 4 + 3] = 255; }
  const img: Imagem = {width: L, height: L, data: px};
  let ampliada: Imagem | undefined;
  if (ampliadorPronto()) {
    const a = await ampliadorDoAparelho();
    try {
      const rgb = (await ampliar(r.rgb, L, L, a, (f, t) => avisar('Deixando a foto nítida: ' + f + ' de ' + t), cancelado)).rgb, W = L * 4, q = new Uint8Array(W * W * 4);
      for (let i = 0; i < W * W; i++) { q[i * 4] = rgb[i * 3]; q[i * 4 + 1] = rgb[i * 3 + 1]; q[i * 4 + 2] = rgb[i * 3 + 2]; q[i * 4 + 3] = 255; }
      ampliada = {width: W, height: W, data: q};
    } finally { a.liberar(); }
  }
  if (cancelado()) throw Error('Criação cancelada.');
  const mapa = await ferramentasDoAparelho(avisar, cancelado).profundidade(img);
  avisar('Recortando e dando volume…');
  return montarCenaRealista(descricao, img, mapa, {ampliada, ...ajuste});
}

const pastaTelao = () => { const d = new Directory(Paths.document, 'telao-3d'); d.create({idempotent: true, intermediates: true}); return d; };
/** Guarda a cena e a foto recortada (PNG com transparência) em Documentos/telao-3d. */
export function salvarRealista(p: RealistaPronto): {foto: string; cena: string} {
  validarCenaRealista(p.cena);
  const id = 'realista-' + new Date().toISOString().replace(/[:.]/g, '-');
  const fp = new File(pastaTelao(), id + '.png'); fp.create(); fp.writeSync(encodePNG(p.foto.width, p.foto.height, p.foto.data, {opaque: false}));
  const fc = new File(pastaTelao(), id + '.json'); fc.create(); fc.writeSync(JSON.stringify(p.cena));
  return {foto: fp.uri, cena: fc.uri};
}

/** Exporta o MP4 vertical: cada quadro desenhado pela GPU do aparelho no tempo exato (mesmo quadro que a tela mostra). */
export async function exportarVideoRealista(c: TelaoController, cena: CenaRealista, ladoCurto: 720 | 1080, aoProgredir: (texto: string) => void, cancelado: () => boolean): Promise<VideoPronto> {
  const largura = ladoCurto, altura = Math.round(ladoCurto * 16 / 9 / 16) * 16, fps = 30, duracao = cena.duracaoMs, pasta = pastaQuadros(), quadros: string[] = [];
  try {
    const tempos = temposDosQuadros(duracao, fps);
    for (let i = 0; i < tempos.length; i++) {
      if (cancelado()) throw Error('Exportação cancelada.');
      const px = await c.capture(largura, altura, tempos[i]);
      const f = new File(pasta, 'q-' + String(i + 1).padStart(5, '0') + '.png'); f.create(); f.writeSync(encodePNG(largura, altura, px)); quadros.push(f.uri);
      if (i % 10 === 0) aoProgredir('Desenhando os quadros: ' + (i + 1) + ' de ' + tempos.length);
    }
    const nome = nomeDoVideo('meu-telao-realista'), saida = new File(pastaVideos(), nome);
    const r = await montarMP4(trabalhoVideo({quadros, fps, largura, altura, duracaoMs: duracao, saida: saida.uri, media: []}), q => aoProgredir('Montando o vídeo: ' + Math.round(q.feito * 100 / Math.max(1, q.total)) + '%'));
    return {uri: r.uri, nome, bytes: r.bytes};
  } finally { apagarPasta(pasta); }
}
