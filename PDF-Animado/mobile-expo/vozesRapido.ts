// As 42 vozes pt-BR do Rápido ligadas ao app: instala o modelo no aparelho (Documents/vozes/rapido),
// confere SHA-256, remonta o decodificador, abre as 4 sessões do ONNX Runtime e toca frase a frase
// com expo-audio enquanto gera a próxima (WAV 48 kHz). Substitui vozLocal.ts (Piper, reprovado) no
// fluxo ativo; vozLocal.ts fica guardado como histórico.
// A narração aprovada do livro continua tocando os arquivos prontos (nativeApprovedNarration), não passa por aqui.
import { InferenceSession, Tensor } from 'onnxruntime-react-native';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { criarMotor, type Config, type Ort, type Partes } from './rapidoMotor.ts';
import { frases } from './rapidoTexto.ts';
import { wav16 } from './vozTexto.ts';
import { SHA256SUMS, MODELOS, FRASE_AMOSTRA, lerSomas, planoInstalacao, urlArquivo, mesmaSoma, fiosParaAparelho,
  falanteDaVoz, vozGuardada, tocarEnquantoGera, origemDasVozes } from './vozesRapidoLogica.ts';

const VERSAO = 'rapido-v1';
const pasta = () => new Directory(Paths.document, 'vozes', 'rapido');
const marca = () => new File(pasta(), 'instalado.json');

/** Origem dos arquivos do modelo: EXPO_PUBLIC_VOZES_RAPIDO_URL, se definida; senão o endereço público padrão. */
export function origemConfigurada(): string {
  // Acesso literal: o Expo troca este trecho pelo valor na hora de montar o app.
  return origemDasVozes(process.env.EXPO_PUBLIC_VOZES_RAPIDO_URL);
}

export function estaInstalado(): boolean {
  try {
    if (!marca().exists) return false;
    const m = JSON.parse(marca().textSync());
    return m.versao === VERSAO && MODELOS.every(n => new File(pasta(), n + '.onnx').exists) && new File(pasta(), 'rapido.json').exists;
  } catch { return false; }
}

async function conferir(arq: File, esperado: string) {
  const obtido = await arq.digest('SHA-256');
  if (!mesmaSoma(obtido, esperado)) { arq.delete(); throw Error(`${arq.name} chegou diferente do esperado (SHA-256). Tente instalar de novo.`); }
}

/** Junta as partes num arquivo só, em blocos de 8 MB, sem carregar tudo na memória. */
async function juntar(destino: File, partes: File[]) {
  if (destino.exists) destino.delete();
  destino.create();
  const saida = destino.open(FileMode.WriteOnly);
  try {
    for (const p of partes) {
      const ent = p.open(FileMode.ReadOnly);
      try { for (;;) { const b = await ent.readBytes(8 * 1024 * 1024); if (!b.length) break; await saida.writeBytes(b); } }
      finally { ent.close(); }
    }
  } finally { saida.close(); }
}

/** Baixa, confere e monta o modelo. `aoProgresso(texto, 0..1)`. Pode ser chamada de novo: o que já está certo é aproveitado. */
export async function instalarRapido(origem: string = origemConfigurada(), aoProgresso?: (texto: string, fracao: number) => void) {
  if (!origem) throw Error('Origem das vozes não configurada (EXPO_PUBLIC_VOZES_RAPIDO_URL).');
  const dir = pasta(); if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const somas = lerSomas(SHA256SUMS), plano = planoInstalacao(somas);
  const emPartes = new Set(plano.montar.flatMap(m => m.partes));
  const total = plano.baixar.length + plano.montar.length + 1;
  let passo = 0;
  for (const nome of plano.baixar) {
    aoProgresso?.(`Baixando ${nome}…`, passo++ / total);
    const final = new File(dir, nome);
    const montado = plano.montar.find(m => m.partes.includes(nome));
    if (montado && new File(dir, montado.destino).exists) continue;               // já remontado antes
    if (!emPartes.has(nome) && final.exists) { try { await conferir(final, somas.get(nome)!); continue; } catch { /* baixa de novo */ } }
    const temp = new File(dir, nome + '.baixando'); if (temp.exists) temp.delete();
    await File.downloadFileAsync(urlArquivo(origem, nome), temp, { idempotent: true });
    if (final.exists) final.delete();
    temp.moveSync(final);
    if (!emPartes.has(nome)) await conferir(final, somas.get(nome)!);
  }
  for (const m of plano.montar) {
    aoProgresso?.(`Montando ${m.destino}…`, passo++ / total);
    const destino = new File(dir, m.destino);
    if (destino.exists) { try { await conferir(destino, somas.get(m.destino)!); continue; } catch { /* monta de novo */ } }
    const partes = m.partes.map(p => new File(dir, p));
    for (const p of partes) if (!p.exists) throw Error(`Falta ${p.name}; tente instalar de novo.`);
    await juntar(destino, partes);
    try { await conferir(destino, somas.get(m.destino)!); }
    catch (e) { for (const p of partes) p.delete(); throw e; }                     // partes ruins: baixa de novo na próxima
    for (const p of partes) p.delete();
  }
  aoProgresso?.('Conferindo…', passo / total);
  marca().writeSync(JSON.stringify({ versao: VERSAO, somas: Object.fromEntries(somas), em: new Date().toISOString() }));
  aoProgresso?.('Vozes instaladas.', 1);
}

export type MotorRapido = ReturnType<typeof criarMotor>;
let aberto: Promise<MotorRapido> | null = null;

/** Abre as 4 sessões uma vez e reaproveita. */
export function abrirRapido(nucleos?: number): Promise<MotorRapido> {
  if (aberto) return aberto;
  aberto = (async () => {
    if (!estaInstalado()) throw Error('As vozes ainda não foram instaladas neste aparelho.');
    const opcoes = { executionProviders: ['cpu'], intraOpNumThreads: fiosParaAparelho(nucleos), graphOptimizationLevel: 'all' as const };
    const abrir = (n: string) => InferenceSession.create(new File(pasta(), n + '.onnx').uri, opcoes);
    const [texto, condicao, velocidade, decodificador] = await Promise.all(MODELOS.map(abrir));
    const cfg: Config = JSON.parse(await new File(pasta(), 'rapido.json').text());
    return criarMotor({ Tensor } as unknown as Ort, { texto, condicao, velocidade, decodificador } as unknown as Partes, cfg);
  })();
  aberto.catch(() => { aberto = null; });
  return aberto;
}

/** Voz escolhida pela pessoa (1..42), guardada no aparelho; padrão Voz 1 (a aprovada). */
export function lerVozEscolhida(): number {
  try { const f = new File(pasta(), 'escolha.json'); return vozGuardada(f.exists ? f.textSync() : null); } catch { return 1; }
}
export function guardarVozEscolhida(voz: number) {
  falanteDaVoz(voz);
  const dir = pasta(); if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  new File(dir, 'escolha.json').writeSync(JSON.stringify({ voz }));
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

export type Leitura = { parar: () => void; fim: Promise<number> };

/** Lê um texto em voz alta com a voz 1..42: toca uma frase enquanto gera a seguinte. */
export function lerEmVozAlta(texto: string, voz: number, opc: { velocidade?: number; aoEstado?: (msg: string) => void } = {}): Leitura {
  const falante = falanteDaVoz(voz);
  let ativo = true;
  const parar = () => { ativo = false; };
  const fim = (async () => {
    const motor = await abrirRapido();
    await setAudioModeAsync({ playsInSilentMode: true });
    const lista = frases(texto);
    const saida = new Directory(Paths.cache, 'voz-rapido'); if (!saida.exists) saida.create({ idempotent: true });
    const player = createAudioPlayer(null), feitos: File[] = [], marca = Date.now();
    try {
      return await tocarEnquantoGera(lista.length, async i => {
        opc.aoEstado?.(`Gerando frase ${i + 1} de ${lista.length}…`);
        const audio = await motor.frase(lista[i], falante, { velocidade: opc.velocidade, semente: i });
        if (!audio.length) return null;
        const f = new File(saida, `fala-${marca}-${i}.wav`); f.create({ overwrite: true }); f.writeSync(wav16(audio, motor.taxa)); feitos.push(f);
        return f;
      }, async (f, i) => { opc.aoEstado?.(`Lendo frase ${i + 1} de ${lista.length}`); await tocarAteOFim(player, f.uri, () => ativo); }, () => ativo);
    } finally {
      player.remove();
      for (const f of feitos) { try { f.delete(); } catch { /* já apagado */ } }
    }
  })();
  return { parar, fim };
}

/** Amostra curta da voz (guardada depois da primeira vez, para tocar na hora). */
export function ouvirAmostra(voz: number, aoEstado?: (msg: string) => void): Leitura {
  const falante = falanteDaVoz(voz);
  let ativo = true;
  const fim = (async () => {
    const dir = new Directory(pasta(), 'amostras'); if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    const arq = new File(dir, `voz-${voz}.wav`);
    if (!arq.exists) {
      aoEstado?.('Gerando amostra…');
      const motor = await abrirRapido(), pedacos: Float32Array[] = [];
      for (const [i, f] of frases(FRASE_AMOSTRA).entries()) { if (!ativo) return 0; pedacos.push(await motor.frase(f, falante, { semente: i })); }
      const junto = new Float32Array(pedacos.reduce((s, p) => s + p.length, 0)); let o = 0;
      for (const p of pedacos) { junto.set(p, o); o += p.length; }
      arq.create({ overwrite: true }); arq.writeSync(wav16(junto, motor.taxa));
    }
    if (!ativo) return 0;
    await setAudioModeAsync({ playsInSilentMode: true });
    const player = createAudioPlayer(null);
    try { aoEstado?.('Tocando amostra'); await tocarAteOFim(player, arq.uri, () => ativo); return 1; } finally { player.remove(); }
  })();
  return { parar: () => { ativo = false; }, fim };
}
