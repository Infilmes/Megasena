// Parte do aparelho do "Criar meu Telão 3D": liga o fluxo puro (telaoCriado.ts) ao Ilustrar no aparelho
// (Z-Image + tradutor local), à profundidade no aparelho (Depth Anything V2), à galeria, guarda a cena e a
// folha de imagens em Documentos/telao-3d, grava o som e exporta o vídeo MP4 (quadros da GPU → módulo de vídeo).
import {Directory, File, Paths} from 'expo-file-system';
import {encodePNG} from './cenaPng';
import {decodificarImagem, caber, type Imagem} from './profundidadeImagem';
import {calcularProfundidade} from './profundidadeModelo';
import {gerar} from './zimagePipeline';
import {lerTokenizador, modeloPronto, motorDoAparelho, terminouGeracao} from './zimageNativo';
import {pedidoParaOMotor, tradutorPronto} from './traducaoNativo';
import {validarCenaCriada, type CenaCriada, type Ferramentas} from './telaoCriado';
import {somDaCenaCriada} from './telaoCriadoSom';
import {faixaSomCriado} from './telaoCamada';
import {montarMP4} from './videoNativo';
import {nomeDoVideo, temposDosQuadros, trabalhoVideo} from './videoExportPlano';
import {apagarPasta, pastaQuadros, pastaVideos, type VideoPronto} from './exportarVideo';
import type {TelaoController} from './Telao3D';

const pastaTelao = () => { const d = new Directory(Paths.document, 'telao-3d'); d.create({idempotent: true, intermediates: true}); return d; };
const temporaria = () => { const d = new Directory(Paths.cache, 'telao-criar'); d.create({idempotent: true, intermediates: true}); return d; };

/** O motor de imagens e o tradutor precisam estar baixados (mesma instalação do Ilustrar). */
export function ilustrarPronto() { return modeloPronto() && tradutorPronto(); }

/** Ferramentas reais do aparelho para montarCenaCriada. */
export function ferramentasDoAparelho(avisar: (t: string) => void, cancelado: () => boolean): Ferramentas {
  return {
    async ilustrar(pedido, semente) {
      if (!ilustrarPronto()) throw Error('Instale o motor de imagens no Ilustrar primeiro (uma vez só; depois funciona sem internet).');
      // pedido já em inglês (palavras conhecidas) ou em português: o tradutor local do Ilustrar cuida do resto
      const texto = /^A studio product photo/.test(pedido) ? pedido : (await pedidoParaOMotor(pedido)).pedidoIngles;
      try {
        const r = await gerar(motorDoAparelho(), lerTokenizador(), {texto, passos: 4, semente}, e => { if (e.fase === 'passo') avisar('Ilustrando: passo ' + (e.passo ?? 0) + ' de ' + (e.passos ?? 4)); }, cancelado);
        terminouGeracao(true);
        const n = 320 * 320, px = new Uint8Array(n * 4);
        for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) px[i * 4 + c] = Math.round(Math.min(1, Math.max(0, r.rgb[i * 3 + c])) * 255); px[i * 4 + 3] = 255; }
        return {width: 320, height: 320, data: px};
      } catch (e) { terminouGeracao(false); throw e; }
    },
    async profundidade(img: Imagem) {
      const f = new File(temporaria(), 'elemento-' + Date.now().toString(36) + '.png');
      f.create(); f.writeSync(encodePNG(img.width, img.height, img.data));
      try { const r = await calcularProfundidade(f.uri, (_, t) => avisar(t)); return {width: r.profundidade.width, height: r.profundidade.height, normal: r.profundidade.normal}; }
      finally { try { f.delete(); } catch { /* cache */ } }
    },
    avisar, cancelado,
  };
}

/** Foto escolhida da galeria, de pé e reduzida (lado maior 640) para o recorte e a profundidade. */
export async function lerFotoDaGaleria(uri: string): Promise<Imagem> { return caber(decodificarImagem(await new File(uri).bytes()), 640); }

/** Guarda a cena e a folha (PNG com transparência) em Documentos/telao-3d; devolve o endereço da folha. */
export function salvarCenaCriada(cena: CenaCriada, folha: Imagem): {folha: string; cena: string} {
  validarCenaCriada(cena);
  const id = 'criado-' + new Date().toISOString().replace(/[:.]/g, '-');
  const fp = new File(pastaTelao(), id + '.png'); fp.create(); fp.writeSync(encodePNG(folha.width, folha.height, folha.data, {opaque: false}));
  const fc = new File(pastaTelao(), id + '.json'); fc.create(); fc.writeSync(JSON.stringify(cena));
  return {folha: fp.uri, cena: fc.uri};
}
/** Lê a folha de imagens de uma camada (Animar, PDF) e confere com a cena. */
export async function lerFolha(uri: string, cena: CenaCriada): Promise<Imagem> {
  const img = decodificarImagem(await new File(uri).bytes());
  if (img.width !== cena.atlas.largura || img.height !== cena.atlas.altura) throw Error('A folha de imagens não confere com a cena.');
  return img;
}

/** WAV da cena (um laço), em Documentos/telao-3d. */
export function gravarSomCriado(cena: CenaCriada, nomeBase: string): string {
  const f = new File(pastaTelao(), nomeBase.replace(/\.png$/, '') + '-som.wav');
  if (!f.exists) { f.create(); f.writeSync(somDaCenaCriada(cena)); }
  return f.uri;
}

/** Vídeo MP4 vertical (9:16, 30 qps, com o som se `somUri`) renderizado quadro a quadro pela GPU. */
export async function exportarVideoCriado(c: TelaoController, cena: CenaCriada, somUri: string | null, ladoCurto: 720 | 1080, aoProgredir: (texto: string) => void, cancelado: () => boolean): Promise<VideoPronto> {
  const largura = ladoCurto, altura = Math.round(ladoCurto * 16 / 9 / 16) * 16, fps = 30, duracao = cena.duracaoMs;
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
    const nome = nomeDoVideo('meu-telao-3d'), saida = new File(pastaVideos(), nome);
    const som = somUri ? faixaSomCriado('som', cena, somUri, 0, duracao) : null;
    const job = trabalhoVideo({quadros, fps, largura, altura, duracaoMs: duracao, saida: saida.uri, media: som ? [som] : []});
    const r = await montarMP4(job, q => aoProgredir('Montando o vídeo: ' + Math.round(q.feito * 100 / Math.max(1, q.total)) + '%'));
    return {uri: r.uri, nome, bytes: r.bytes};
  } finally {
    apagarPasta(pasta);
  }
}
