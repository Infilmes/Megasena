// Ponte para o módulo nativo local modules/pdfanimado-video
// (Swift + AVAssetWriter no iPhone/iPad, Kotlin + MediaCodec no Android).
// No Expo Go o módulo não existe: as funções avisam em vez de travar.
import {requireOptionalNativeModule} from 'expo';
import {validarTrabalho, type TrabalhoVideo} from './videoExportPlano';

type Progresso = {etapa: 'video' | 'audio'; feito: number; total: number};
type Nativo = {
  snapshotView(viewTag: number, saida: string, qualidade: number): Promise<{largura: number; altura: number}>;
  encode(job: TrabalhoVideo): Promise<{uri: string; bytes: number; duracaoMs: number}>;
  cancel(): void;
  addListener(evento: 'onProgress', f: (p: Progresso) => void): {remove(): void};
};

const nativo = requireOptionalNativeModule<Nativo>('PdfAnimadoVideo');

export const videoNativoDisponivel = () => nativo != null;

function exigir(): Nativo {
  if (!nativo) throw Error('Exportar vídeo precisa do app instalado (montagem iOS/Android). No Expo Go esse recurso não existe.');
  return nativo;
}

/** Fotografa a área da animação (pela tag da View) e grava um JPEG em `saida` (file:///...). */
export function fotografarView(viewTag: number, saida: string, qualidade = 0.92) {
  if (!Number.isSafeInteger(viewTag) || viewTag <= 0) throw Error('Área da animação não encontrada.');
  return exigir().snapshotView(viewTag, saida, qualidade);
}

/** Junta os quadros e o áudio num MP4 H.264/AAC. */
export async function montarMP4(job: TrabalhoVideo, aoProgredir?: (p: Progresso) => void) {
  const m = exigir();
  const sub = aoProgredir ? m.addListener('onProgress', aoProgredir) : null;
  try {
    return await m.encode(validarTrabalho(job));
  } finally {
    sub?.remove();
  }
}

export function cancelarMP4() {
  nativo?.cancel();
}
