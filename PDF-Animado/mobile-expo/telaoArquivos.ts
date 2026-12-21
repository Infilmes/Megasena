// Parte do aparelho do Telão 3D: grava o som (WAV) e exporta o vídeo MP4 (quadros da GPU → módulo de vídeo).
import {Directory, File, Paths} from 'expo-file-system';
import {encodePNG} from './cenaPng';
import {somDoTelao} from './telaoSom';
import {DURACAO_MS, type Personagem} from './telaoCena';
import {faixaSomTelao} from './telaoCamada';
import {montarMP4} from './videoNativo';
import {nomeDoVideo, temposDosQuadros, trabalhoVideo} from './videoExportPlano';
import {apagarPasta, pastaQuadros, pastaVideos, type VideoPronto} from './exportarVideo';
import type {TelaoController} from './Telao3D';

/** WAV do personagem em Documentos/telao-3d (feito uma vez; o Animar e o PDF Animado usam o mesmo arquivo). */
export function gravarSomTelao(p: Personagem): string {
  const pasta = new Directory(Paths.document, 'telao-3d');
  pasta.create({idempotent: true, intermediates: true});
  const f = new File(pasta, 'som-' + p + '-v1.wav');
  if (!f.exists || f.size < 1000) { if (f.exists) f.delete(); f.create(); f.writeSync(somDoTelao(p)); }
  return f.uri;
}

/** Vídeo MP4 vertical (9:16, 30 qps, com o som se `comSom`) renderizado quadro a quadro pela GPU. */
export async function exportarVideoTelao(c: TelaoController, p: Personagem, comSom: boolean, ladoCurto: 720 | 1080, aoProgredir: (texto: string) => void, cancelado: () => boolean): Promise<VideoPronto> {
  const largura = ladoCurto, altura = Math.round(ladoCurto * 16 / 9 / 16) * 16, fps = 30, duracao = DURACAO_MS[p];
  const pasta = pastaQuadros(), quadros: string[] = [];
  try {
    const tempos = temposDosQuadros(duracao, fps);
    for (let i = 0; i < tempos.length; i++) {
      if (cancelado()) throw Error('Exportação cancelada.');
      const px = await c.capture(largura, altura, tempos[i]);
      const f = new File(pasta, 'q-' + String(i + 1).padStart(5, '0') + '.png');
      f.create(); f.writeSync(encodePNG(largura, altura, px));
      quadros.push(f.uri);
      if (i % 10 === 0) aoProgredir('Desenhando os quadros: ' + (i + 1) + ' de ' + tempos.length);
    }
    const nome = nomeDoVideo('telao-3d-' + p), saida = new File(pastaVideos(), nome);
    const som = comSom ? faixaSomTelao('som', p, gravarSomTelao(p), 0, duracao) : null;
    const job = trabalhoVideo({quadros, fps, largura, altura, duracaoMs: duracao, saida: saida.uri, media: som ? [som] : []});
    const r = await montarMP4(job, q => aoProgredir('Montando o vídeo: ' + Math.round(q.feito * 100 / Math.max(1, q.total)) + '%'));
    return {uri: r.uri, nome, bytes: r.bytes};
  } finally {
    apagarPasta(pasta);
  }
}
