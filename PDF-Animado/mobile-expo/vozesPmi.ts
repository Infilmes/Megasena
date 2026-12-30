// Vozes da PMI no aparelho: baixa o motor uma vez (0,86 GB), confere, e lê frase a frase com o módulo nativo PdfAnimadoVoz.
import { requireOptionalNativeModule } from 'expo';
import * as Device from 'expo-device';
import { Directory, File, Paths } from 'expo-file-system';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { CODIGOS_VOZES } from './vozesPmiCodigos.ts';
import { ARQUIVOS_MOTOR, bytesDoMotor, frasesParaFalar, motivoSemVoz, ritmoDaVelocidade, type LetraVoz } from './vozesPmiLogica.ts';
import { mesmaSoma, tocarEnquantoGera } from './vozesRapidoLogica.ts';

type Nativo = {
  abrir(motor: string, som: string, threads: number): Promise<void>;
  falar(texto: string, voz: string, semente: number, ritmo: number, saida: string): Promise<{ segundosDeFala: number; segundosGerando: number }>;
  cancelar(): void; fechar(): Promise<void>;
};
const nativo = requireOptionalNativeModule<Nativo>('PdfAnimadoVoz');
const pasta = () => new Directory(Paths.document, 'vozes', 'pmi');
export const caminho = (f: File) => decodeURIComponent(f.uri.replace(/^file:\/\//, ''));
const marca = (nome: string) => new File(pasta(), nome + '.ok');

const pronto = (a: (typeof ARQUIVOS_MOTOR)[number]) => {
  try { const f = new File(pasta(), a.nome), m = marca(a.nome); return f.exists && f.size === a.bytes && m.exists && mesmaSoma(m.textSync(), a.sha256); } catch { return false; }
};
export const vozesPmiInstaladas = () => Boolean(nativo) && ARQUIVOS_MOTOR.every(pronto);

/** Baixa o que faltar e confere cada arquivo. O que já está certo não é baixado de novo. */
export async function instalarVozesPmi(aoProgresso?: (texto: string, fracao: number) => void) {
  if (!nativo) throw Error('Estas vozes precisam da versão nova do app instalada.');
  const faltam = ARQUIVOS_MOTOR.filter(a => !pronto(a));
  const motivo = motivoSemVoz(Device.totalMemory, Paths.availableDiskSpace, bytesDoMotor(faltam));
  if (motivo) throw Error(motivo);
  const dir = pasta(); if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const total = bytesDoMotor(); let feitos = total - bytesDoMotor(faltam);
  for (const a of faltam) {
    aoProgresso?.('Baixando as vozes…', feitos / total);
    const final = new File(dir, a.nome), temp = new File(dir, a.nome + '.baixando');
    if (temp.exists) temp.delete();
    const vigia = setInterval(() => { try { if (temp.exists) aoProgresso?.('Baixando as vozes…', (feitos + (temp.size ?? 0)) / total); } catch { /* ainda sendo criado */ } }, 1000);
    try { await File.downloadFileAsync(a.url, temp, { idempotent: true }); } finally { clearInterval(vigia); }
    aoProgresso?.('Conferindo as vozes…', (feitos + a.bytes) / total);
    if (temp.size !== a.bytes || !mesmaSoma(await temp.digest('SHA-256'), a.sha256)) { temp.delete(); throw Error('O arquivo das vozes chegou incompleto. Tente instalar de novo.'); }
    if (final.exists) final.delete();
    temp.moveSync(final); marca(a.nome).writeSync(a.sha256); feitos += a.bytes;
  }
  aoProgresso?.('Vozes instaladas.', 1);
}

export function arquivoDaVoz(id: LetraVoz): File {
  const f = new File(pasta(), `voz-${id}.npy`), bytes = Uint8Array.from(atob(CODIGOS_VOZES[id]), c => c.charCodeAt(0));
  if (!f.exists || f.size !== bytes.length) { f.create({ overwrite: true, intermediates: true }); f.writeSync(bytes); }
  return f;
}
export async function abrirPmi() {
  if (!nativo || !vozesPmiInstaladas()) throw Error('As vozes ainda não foram instaladas neste aparelho.');
  await nativo.abrir(caminho(new File(pasta(), ARQUIVOS_MOTOR[0].nome)), caminho(new File(pasta(), ARQUIVOS_MOTOR[1].nome)), 0);
  return nativo;
}
/** Devolve a memória (quase 1 GB) ao aparelho: chamar ao sair da tela de vozes. */
export const fecharVozesPmi = () => nativo?.fechar() ?? Promise.resolve();

export function tocarAteOFim(player: AudioPlayer, uri: string, ativo: () => boolean): Promise<void> {
  return new Promise(resolve => {
    let fim = false;
    const acabar = () => { if (fim) return; fim = true; clearInterval(vigia); sub.remove(); resolve(); };
    const sub = player.addListener('playbackStatusUpdate', s => { if (s.didJustFinish) acabar(); });
    const vigia = setInterval(() => { if (!ativo()) { player.pause(); acabar(); } }, 150);
    player.replace({ uri }); player.play();
  });
}

export type LeituraPmi = { parar: () => void; fim: Promise<number> };
/** Lê em voz alta: toca uma frase enquanto gera a seguinte. */
export function lerComVozPmi(texto: string, id: LetraVoz, opc: { velocidade?: number; aoEstado?: (msg: string) => void } = {}): LeituraPmi {
  let ativo = true;
  const fim = (async () => {
    const lista = frasesParaFalar(texto);
    if (!lista.length) throw Error('Não há texto para ler.');
    opc.aoEstado?.('Preparando a voz…');
    const motor = await abrirPmi(), voz = caminho(arquivoDaVoz(id));
    await setAudioModeAsync({ playsInSilentMode: true });
    const saida = new Directory(Paths.cache, 'voz-pmi'); if (!saida.exists) saida.create({ idempotent: true });
    const player = createAudioPlayer(null), feitos: File[] = [], agora = Date.now();
    try {
      return await tocarEnquantoGera(lista.length, async i => {
        if (!ativo) return null;
        const f = new File(saida, `fala-${agora}-${i}.wav`); feitos.push(f);
        // Mesma semente na leitura toda: a voz não muda de jeito entre as frases.
        await motor.falar(lista[i], voz, 7, ritmoDaVelocidade(opc.velocidade), caminho(f));
        return f;
      }, async (f, i) => { opc.aoEstado?.(`Lendo frase ${i + 1} de ${lista.length}`); await tocarAteOFim(player, f.uri, () => ativo); }, () => ativo);
    } catch (e) {
      if (!ativo) return 0;
      throw e;
    } finally { player.remove(); for (const f of feitos) { try { if (f.exists) f.delete(); } catch { /* já apagado */ } } }
  })();
  return { parar: () => { ativo = false; try { nativo?.cancelar(); } catch { /* já parou */ } }, fim };
}
