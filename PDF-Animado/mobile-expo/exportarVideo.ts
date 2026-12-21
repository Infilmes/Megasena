// Parte do aparelho da exportação de vídeo: pastas, órbita 3D → MP4.
import {Directory, File, Paths} from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import {imageSize} from './cenaImagem';
import {frameName} from './cenaPng';
import {montarMP4} from './videoNativo';
import {nomeDoVideo, repetirVolta, tamanhoDaCaptura, trabalhoVideo} from './videoExportPlano';

/** Vídeos prontos ficam em Documentos/videos (aparecem em Arquivos no iPhone). */
export function pastaVideos() {
  const d = new Directory(Paths.document, 'videos');
  d.create({idempotent: true, intermediates: true});
  return d;
}

/** Pasta temporária para os quadros de uma exportação (apagada no fim). */
export function pastaQuadros() {
  const d = new Directory(Paths.cache, 'pdfanimado-quadros-' + Crypto.randomUUID());
  d.create({idempotent: true, intermediates: true});
  return d;
}

export function apagarPasta(d: Directory) {
  try { if (d.exists) d.delete(); } catch { /* temporário: o sistema limpa o cache depois */ }
}

export type VideoPronto = {uri: string; nome: string; bytes: number};

/**
 * Junta os quadros PNG de uma órbita 360° (pasta criada em Criar em 3D) num MP4 de 30 qps.
 * A volta se repete até o vídeo durar pelo menos 6 segundos.
 */
export async function videoDaOrbita(pasta: Directory, quadros: number, aoProgredir?: (texto: string) => void): Promise<VideoPronto> {
  const primeiro = new File(pasta, frameName(0));
  if (!primeiro.exists) throw Error('Quadros da órbita não encontrados.');
  const {width, height} = imageSize(await primeiro.bytes());
  const {largura, altura} = tamanhoDaCaptura(width, height);
  const fps = 30, ordem = repetirVolta(quadros, fps);
  const nome = nomeDoVideo('orbita-3d'), saida = new File(pastaVideos(), nome);
  const job = trabalhoVideo({quadros: ordem.map(i => new File(pasta, frameName(i)).uri), fps, largura, altura, duracaoMs: Math.round(ordem.length * 1000 / fps), saida: saida.uri});
  const r = await montarMP4(job, p => aoProgredir?.('Montando o vídeo: ' + Math.round(p.feito * 100 / Math.max(1, p.total)) + '%'));
  return {uri: r.uri, nome, bytes: r.bytes};
}
