// Reconhecedor de fala da PMI (Parakeet, da NVIDIA) no próprio aparelho: baixa uma vez, depois funciona sem internet.
// Reconhece sozinho o idioma falado, inclusive português do Brasil e inglês.
import { requireOptionalNativeModule, type EventSubscription } from 'expo';
import * as Device from 'expo-device';
import { Directory, File, Paths } from 'expo-file-system';
import { Alert } from 'react-native';
import { arquivoPronto, baixarArquivos, caminhoNativo } from './baixarMotor.ts';
import { ARQUIVO_FALA, MEMORIA_LEGENDA, palavrasDaLegenda } from './legendaPropriaLogica.ts';
import { t } from './idiomaTela';
import type { SpeechSegment } from './mediaSubtitleGen';

type Nativo = {
  transcrever(modelo: string, wav: string, threads: number): Promise<string>;
  cancelar(): void;
  addListener(evento: 'progresso', f: (e: { fracao: number }) => void): EventSubscription;
};
const nativo = requireOptionalNativeModule<Nativo>('PdfAnimadoLegenda');
const pasta = () => new Directory(Paths.document, 'legenda');

export const legendaPropriaServe = () => Boolean(nativo) && !(Device.totalMemory && Device.totalMemory < MEMORIA_LEGENDA);
export const falaInstalada = () => Boolean(nativo) && arquivoPronto(pasta(), ARQUIVO_FALA);

/** Pergunta antes de gastar a internet da pessoa. */
export const perguntarDownload = () => new Promise<boolean>(r => Alert.alert('Baixar o reconhecedor de fala?', 'São 356 MB, uma vez só. De preferência use o Wi-Fi. Depois, a legenda funciona sem internet.', [
  { text: 'Agora não', style: 'cancel', onPress: () => r(false) }, { text: 'Baixar', onPress: () => r(true) }], { cancelable: true, onDismiss: () => r(false) }));

const porcento = (f: number) => ' ' + Math.min(100, Math.round(f * 100)) + '%';
export async function instalarFala(aoEstado: (msg: string) => void, cancelado: () => boolean) {
  const livre = Paths.availableDiskSpace;
  if (livre !== null && livre !== undefined && livre < ARQUIVO_FALA.bytes * 1.1) throw Error('Libere espaço no aparelho: o reconhecedor de fala ocupa 356 MB.');
  await baixarArquivos(pasta(), [ARQUIVO_FALA], { baixando: 'Baixando o reconhecedor de fala…', conferindo: 'Conferindo o arquivo…', falhou: 'O arquivo chegou incompleto. Tente de novo.' }, (texto, f) => aoEstado(t(texto) + porcento(f)), cancelado);
}

export async function reconhecerWav(wav: File, aoEstado: (msg: string) => void): Promise<{ segments: SpeechSegment[]; text: string }> {
  if (!nativo) throw Error('Gerar legenda precisa da versão nova do app instalada.');
  const sub = nativo.addListener('progresso', e => aoEstado('Reconhecendo a fala no próprio aparelho…' + porcento(e.fracao)));
  try { return palavrasDaLegenda(await nativo.transcrever(caminhoNativo(new File(pasta(), ARQUIVO_FALA.nome)), caminhoNativo(wav), 0)); }
  finally { sub.remove(); }
}
export const cancelarFala = () => { try { nativo?.cancelar(); } catch { /* já terminou */ } };
