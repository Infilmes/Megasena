// Imagem gerada no Ilustrar a caminho de outra tela (Animar ou Criar meu PDF Animado).
import type {Timeline} from './timelineModel.ts';
let pendente: {uri: string; nome: string; em: number} | null = null;
const VALIDADE_MS = 10 * 60 * 1000;
export function entregarImagem(uri: string, nome: string, agora = Date.now()) {
  if (!uri.startsWith('file:///')) throw Error('Imagem precisa ser um arquivo do aparelho.');
  pendente = {uri, nome, em: agora};
}
/** Devolve a imagem uma única vez (e só se tiver menos de 10 minutos). */
export function retirarImagem(agora = Date.now()) {
  const p = pendente; pendente = null;
  return p && agora - p.em <= VALIDADE_MS ? p : null;
}
/** Linha do tempo de 10 s com a imagem inteira na tela, para Criar meu PDF Animado. */
export function linhaDoTempoComImagem(uri: string, nome = 'Ilustração', proporcao = '9:16'): Timeline {
  if (!uri.startsWith('file:///')) throw Error('Imagem precisa ser um arquivo do aparelho.');
  const aspect = (['9:16', '16:9', '1:1', '4:5'] as const).find(a => a === proporcao) ?? '9:16';
  return {duration: 10000, layers: [{id: 'ilustracao-1', name: nome, text: '', image: uri, kind: 'image', visible: true, start: 0, end: 10000, tracks: {}}], settings: {fps: 30, background: '#ffffff', aspect}};
}
