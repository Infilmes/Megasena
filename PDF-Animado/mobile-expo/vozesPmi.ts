// Vozes da PMI no aparelho: baixa o motor uma vez (0,86 GB), confere, e lê frase a frase com o módulo nativo PdfAnimadoVoz.
import { requireOptionalNativeModule } from 'expo';
import * as Device from 'expo-device';
import { Directory, File, Paths } from 'expo-file-system';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { tocarAteOFim } from './tocarSom.ts';
import { CODIGOS_VOZES } from './vozesPmiCodigos.ts';
import { ARQUIVOS_MOTOR, bytesDoMotor, frasesParaFalar, motivoSemVoz, precisaEconomia, ritmoDaVelocidade, type LetraVoz } from './vozesPmiLogica.ts';
import { arquivoPronto, baixarArquivos, caminhoNativo } from './baixarMotor.ts';
import { tocarEnquantoGera } from './vozesRapidoLogica.ts';

type Nativo = {
  abrir(motor: string, som: string, threads: number, economia: boolean): Promise<void>;
  falar(texto: string, voz: string, semente: number, ritmo: number, saida: string): Promise<{ segundosDeFala: number; segundosGerando: number }>;
  cancelar(): void; fechar(): Promise<void>;
};
const nativo = requireOptionalNativeModule<Nativo>('PdfAnimadoVoz');
const pasta = () => new Directory(Paths.document, 'vozes', 'pmi');
export const caminho = caminhoNativo;

const pronto = (a: (typeof ARQUIVOS_MOTOR)[number]) => arquivoPronto(pasta(), a);
export const vozesPmiInstaladas = () => Boolean(nativo) && ARQUIVOS_MOTOR.every(pronto);

/** Baixa o que faltar e confere cada arquivo. O que já está certo não é baixado de novo. */
export async function instalarVozesPmi(aoProgresso?: (texto: string, fracao: number) => void) {
  if (!nativo) throw Error('Estas vozes precisam da versão nova do app instalada.');
  const faltam = ARQUIVOS_MOTOR.filter(a => !pronto(a));
  const motivo = motivoSemVoz(Device.totalMemory, Paths.availableDiskSpace, bytesDoMotor(faltam));
  if (motivo) throw Error(motivo);
  await baixarArquivos(pasta(), ARQUIVOS_MOTOR, { baixando: 'Baixando as vozes…', conferindo: 'Conferindo as vozes…', falhou: 'O arquivo das vozes chegou incompleto. Tente instalar de novo.' }, aoProgresso);
  aoProgresso?.('Vozes instaladas.', 1);
}

export function arquivoDaVoz(id: LetraVoz): File {
  const f = new File(pasta(), `voz-${id}.npy`), bytes = Uint8Array.from(atob(CODIGOS_VOZES[id]), c => c.charCodeAt(0));
  if (!f.exists || f.size !== bytes.length) { f.create({ overwrite: true, intermediates: true }); f.writeSync(bytes); }
  return f;
}
export async function abrirPmi() {
  if (!nativo || !vozesPmiInstaladas()) throw Error('As vozes ainda não foram instaladas neste aparelho.');
  await nativo.abrir(caminho(new File(pasta(), ARQUIVOS_MOTOR[0].nome)), caminho(new File(pasta(), ARQUIVOS_MOTOR[1].nome)), 0, precisaEconomia(Device.totalMemory));
  return nativo;
}
/** Devolve a memória (quase 1 GB) ao aparelho: chamar ao sair da tela de vozes. */
export const fecharVozesPmi = () => nativo?.fechar() ?? Promise.resolve();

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
