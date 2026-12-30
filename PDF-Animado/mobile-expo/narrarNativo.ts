// Parte da tela Narrar que usa o aparelho: tira o texto das páginas do PDF (texto guardado no PDF Animado
// ou extração nativa PDFKit/Pdfium do react-native-pdf-jsi), gera a narração com as 42 vozes do Rápido
// (vozesRapido), toca cada frase enquanto gera a próxima e grava o WAV final em Documentos/narracoes
// em pedaços (narrarLogica.gravadorWav), sem guardar a narração inteira na memória.
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { PDFText } from 'react-native-pdf-jsi';
import { abrirVozes } from './vozesApp';
import { falanteDaVoz } from './vozesAppLogica';
import { tocarEnquantoGera } from './vozesRapidoLogica';
import { frases } from './rapidoTexto';
import { wav16 } from './vozTexto';
import { gravadorWav, nomeNarracao, textoDasPaginas } from './narrarLogica';
import { localPDFPath } from './nativeReaderIdentity';
import { openLocalPublication } from './nativePublication';

export const pastaNarracoes = () => { const d = new Directory(Paths.document, 'narracoes'); if (!d.exists) d.create({ intermediates: true, idempotent: true }); return d; };

/** Número de páginas e texto das páginas escolhidas. */
export async function paginasDoPdf(uri: string): Promise<{ total: number; deManifesto: Record<string, string> | null }> {
  const pub = await openLocalPublication(uri).catch(() => null);
  if (pub?.manifest.pageTexts && Object.values(pub.manifest.pageTexts).some(t => typeof t === 'string' && t.trim()))
    return { total: pub.manifest.pageCount, deManifesto: pub.manifest.pageTexts };
  if (!PDFText.isAvailable()) throw Error('Ler o texto do PDF precisa da versão nova do app (módulo de PDF nativo).');
  const total = Number(await PDFText.getPageCount(localPDFPath(uri)));
  if (!Number.isSafeInteger(total) || total < 1) throw Error('Não foi possível contar as páginas deste PDF.');
  return { total, deManifesto: null };
}

export async function textoDoPdf(uri: string, indices: readonly number[], deManifesto: Record<string, string> | null) {
  const porPagina: Map<number, string> | Record<string, string> = deManifesto ?? await PDFText.extractTextFromPages(localPDFPath(uri), [...indices]) as Map<number, string>;
  const r = textoDasPaginas(porPagina, indices);
  if (!r.texto) throw Error('Estas páginas não têm texto que dê para ler (podem ser só imagem). Cole o texto na caixa.');
  return r;
}

function tocarAteOFim(player: AudioPlayer, uri: string, ativo: () => boolean): Promise<void> {
  return new Promise(resolve => {
    let fim = false;
    const acabar = () => { if (fim) return; fim = true; clearInterval(vigia); sub.remove(); resolve(); };
    const sub = player.addListener('playbackStatusUpdate', s => { if (s.didJustFinish) acabar(); });
    const vigia = setInterval(() => { if (!ativo()) { player.pause(); acabar(); } }, 150);
    player.replace({ uri }); player.play();
  });
}

export type ResultadoNarracao = { uri: string; nome: string; bytes: number; duracaoMs: number; completa: boolean; frases: number };
export type Narracao = { parar: () => void; fim: Promise<ResultadoNarracao | null> };

/** Gera a narração do texto; com `ouvir`, toca enquanto gera. Grava sempre o WAV (parcial se parar no meio). */
export function narrar(texto: string, voz: number, opc: { velocidade?: number; ouvir?: boolean; titulo?: string; aoEstado?: (msg: string, fracao: number) => void } = {}): Narracao {
  const falante = falanteDaVoz(voz);
  let ativo = true;
  const fim = (async (): Promise<ResultadoNarracao | null> => {
    const lista = frases(texto);
    if (!lista.length) throw Error('Escreva, cole, dite ou escolha páginas com texto para narrar.');
    opc.aoEstado?.('Abrindo a voz…', 0);
    const motor = await abrirVozes();
    if (opc.ouvir) await setAudioModeAsync({ playsInSilentMode: true });
    const nome = nomeNarracao(voz, new Date(), opc.titulo), arquivo = new File(pastaNarracoes(), nome);
    if (arquivo.exists) arquivo.delete();
    arquivo.create();
    const h = arquivo.open(FileMode.ReadWrite);
    const gravador = gravadorWav(motor.taxa, async (b, pos) => { h.offset = pos; await h.writeBytes(b); });
    const temp = new Directory(Paths.cache, 'narrar'); if (!temp.exists) temp.create({ idempotent: true });
    const player = opc.ouvir ? createAudioPlayer(null) : null, feitos: File[] = [], marca = Date.now();
    let geradas = 0, fechado = false;
    try {
      await tocarEnquantoGera(lista.length, async i => {
        opc.aoEstado?.(`Gerando frase ${i + 1} de ${lista.length}…`, i / lista.length);
        const audio = await motor.frase(lista[i], falante, { velocidade: opc.velocidade, semente: i });
        if (!ativo || !audio.length) return null;
        await gravador.acrescentar(audio); geradas++;
        if (!player) return null;
        const f = new File(temp, `frase-${marca}-${i}.wav`); f.create({ overwrite: true }); f.writeSync(wav16(audio, motor.taxa)); feitos.push(f);
        return f;
      }, async (f, i) => {
        if (!player) return;
        opc.aoEstado?.(`Tocando frase ${i + 1} de ${lista.length}`, (i + 1) / lista.length);
        await tocarAteOFim(player, f.uri, () => ativo);
        try { f.delete(); } catch { /* já apagado */ }
      }, () => ativo);
      if (!geradas) { h.close(); fechado = true; arquivo.delete(); return null; }
      const r = await gravador.terminar();
      h.close(); fechado = true;
      opc.aoEstado?.(ativo ? 'Narração pronta.' : 'Narração interrompida; o trecho gerado foi guardado.', 1);
      return { uri: arquivo.uri, nome, bytes: r.bytes, duracaoMs: r.duracaoMs, completa: ativo && geradas === lista.length, frases: geradas };
    } catch (e) {
      if (!fechado) { try { h.close(); } catch { /* fechado */ } }
      try { arquivo.delete(); } catch { /* não criado */ }
      throw e;
    } finally {
      player?.remove();
      for (const f of feitos) { try { if (f.exists) f.delete(); } catch { /* já apagado */ } }
    }
  })();
  return { parar: () => { ativo = false; }, fim };
}

/** Narrações guardadas no aparelho, mais recentes primeiro. */
export function narracoesGuardadas(): { uri: string; nome: string; bytes: number }[] {
  try {
    return pastaNarracoes().list().filter((x): x is File => x instanceof File && x.name.endsWith('.wav'))
      .map(f => ({ uri: f.uri, nome: f.name, bytes: f.size ?? 0, em: f.modificationTime ?? 0 }))
      .sort((a, b) => b.em - a.em).slice(0, 30).map(({ em: _em, ...r }) => r);
  } catch { return []; }
}
