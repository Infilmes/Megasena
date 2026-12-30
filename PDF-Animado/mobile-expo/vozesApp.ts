// Entrada única das vozes para todas as telas: motor da PMI (vozesPmi) quando há vozes aprovadas, senão o anterior (vozesRapido).
import { Directory, File, Paths } from 'expo-file-system';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as antigo from './vozesRapido';
import { abrirPmi, arquivoDaVoz, caminho, fecharVozesPmi, instalarVozesPmi, lerComVozPmi, vozesPmiInstaladas } from './vozesPmi';
import { tocarAteOFim } from './tocarSom.ts';
import { ritmoDaVelocidade } from './vozesPmiLogica';
import { falado } from './rapidoTexto';
import { FRASE_AMOSTRA } from './vozesRapidoLogica';
import { falanteDaVoz, fichaPmi, usaPmi, vozGuardada } from './vozesAppLogica';

export type Leitura = antigo.Leitura;
export type MotorVoz = { taxa: number; frase(texto: string, falante: number, opc?: { velocidade?: number; semente?: number }): Promise<Float32Array> };
const escolha = () => new File(Paths.document, 'vozes', 'escolha-pmi.json');

export const estaInstalado = () => usaPmi() ? vozesPmiInstaladas() : antigo.estaInstalado();
export const instalarVozes = (aoProgresso?: (texto: string, fracao: number) => void) => usaPmi() ? instalarVozesPmi(aoProgresso) : antigo.instalarRapido(antigo.origemConfigurada(), aoProgresso);
export function lerVozEscolhida(): number {
  if (!usaPmi()) return antigo.lerVozEscolhida();
  try { const f = escolha(); return vozGuardada(f.exists ? f.textSync() : null); } catch { return vozGuardada(null); }
}
export function guardarVozEscolhida(voz: number) {
  if (!fichaPmi(voz)) { antigo.guardarVozEscolhida(voz); return; }
  falanteDaVoz(voz);
  const f = escolha(); f.create({ overwrite: true, intermediates: true }); f.writeSync(JSON.stringify({ voz }));
}

// O motor ocupa quase 1 GB: depois de um minuto sem falar, devolve a memória. Abrir de novo leva menos de um segundo.
let ociosa: ReturnType<typeof setTimeout> | null = null, falando = 0;
function usar() { falando++; if (ociosa) { clearTimeout(ociosa); ociosa = null; } }
function largar() { falando--; if (!falando) ociosa = setTimeout(() => { ociosa = null; void fecharVozesPmi().catch(() => {}); }, 60000); }

let contador = 0;
const motorPmi: MotorVoz = {
  taxa: 44100,
  async frase(texto, voz, opc = {}) {
    const t = falado(texto).replace(/\s+/g, ' ').trim();
    if (!/[\p{L}\p{N}]/u.test(t)) return new Float32Array(0);
    const ficha = fichaPmi(voz); if (!ficha) throw Error('Escolha uma voz da lista.');
    const dir = new Directory(Paths.cache, 'voz-pmi'); if (!dir.exists) dir.create({ idempotent: true });
    const f = new File(dir, `frase-${Date.now()}-${contador++}.wav`);
    usar();
    try {
      const motor = await abrirPmi();
      await motor.falar(t, caminho(arquivoDaVoz(ficha.id)), 7, ritmoDaVelocidade(opc.velocidade), caminho(f));
      const b = await f.bytes(), v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = (b.byteLength - 44) >> 1, som = new Float32Array(n);
      for (let i = 0; i < n; i++) som[i] = v.getInt16(44 + 2 * i, true) / 32768;
      return som;
    } finally { largar(); try { if (f.exists) f.delete(); } catch { /* o sistema limpa o cache */ } }
  },
};
export async function abrirVozes(): Promise<MotorVoz> {
  if (!usaPmi()) return await antigo.abrirRapido() as unknown as MotorVoz;
  await abrirPmi(); return motorPmi;
}

const contando = (l: Leitura): Leitura => { usar(); void l.fim.catch(() => {}).finally(largar); return l; };
export function lerEmVozAlta(texto: string, voz: number, opc: { velocidade?: number; aoEstado?: (msg: string) => void } = {}): Leitura {
  const ficha = usaPmi() ? fichaPmi(voz) : null;
  return ficha ? contando(lerComVozPmi(texto, ficha.id, opc)) : antigo.lerEmVozAlta(texto, voz, opc);
}
/** Amostra curta, guardada depois da primeira vez para tocar na hora. */
export function ouvirAmostra(voz: number, aoEstado?: (msg: string) => void): Leitura {
  const ficha = usaPmi() ? fichaPmi(voz) : null;
  if (!ficha) return antigo.ouvirAmostra(voz, aoEstado);
  let ativo = true;
  const fim = (async () => {
    const dir = new Directory(Paths.document, 'vozes', 'pmi', 'amostras'); if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    const pronta = new File(dir, `${ficha.id}.wav`), temp = new File(dir, `${ficha.id}.gerando.wav`);
    if (!pronta.exists) { aoEstado?.('Gerando amostra…'); const motor = await abrirPmi(); await motor.falar(FRASE_AMOSTRA, caminho(arquivoDaVoz(ficha.id)), 7, 0, caminho(temp)); temp.moveSync(pronta); }
    if (!ativo) return 0;
    await setAudioModeAsync({ playsInSilentMode: true });
    const player = createAudioPlayer(null);
    try { aoEstado?.('Tocando amostra'); await tocarAteOFim(player, pronta.uri, () => ativo); return 1; } finally { player.remove(); }
  })();
  return contando({ parar: () => { ativo = false; }, fim });
}
