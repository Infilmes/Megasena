// Motor de voz no aparelho: modelo Piper (modo letras) rodando com ONNX Runtime, sem internet,
// sem espeak (sem GPL) e sem serviço externo. Funciona em iPhone, iPad e Android (dev build).
// O modelo (leonardo.onnx + leonardo.onnx.json) fica em Documents/vozes/<id>/.
import { InferenceSession, Tensor } from 'onnxruntime-react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { frases, paraIds, wav16, type MapaFonemas } from './vozTexto';

type Config = { audio: { sample_rate: number }; phoneme_type?: string; phoneme_id_map: MapaFonemas;
  inference?: { noise_scale: number; length_scale: number; noise_w: number } };

export type Voz = { id: string; taxa: number; falar: (texto: string, aoFrase?: (arquivo: File, i: number, total: number) => void | Promise<void>) => Promise<File[]>; fechar: () => Promise<void> };

const pastaVozes = () => new Directory(Paths.document, 'vozes');

/** Fios de processamento conforme o aparelho: poucos núcleos → 2, demais → 4. */
export function fiosParaAparelho(nucleos: number | undefined): number {
  if (!nucleos || nucleos <= 4) return 2;
  return 4;
}

export async function abrirVoz(id: string, nucleos?: number): Promise<Voz> {
  const pasta = new Directory(pastaVozes(), id);
  const modelo = new File(pasta, `${id}.onnx`), cfgArq = new File(pasta, `${id}.onnx.json`);
  if (!modelo.exists || !cfgArq.exists) throw Error('Voz não instalada neste aparelho.');
  const cfg: Config = JSON.parse(await cfgArq.text());
  if (cfg.phoneme_type && cfg.phoneme_type !== 'text') throw Error('Esta voz precisa de fonemas; use uma voz treinada em modo letras.');
  const sessao = await InferenceSession.create(modelo.uri, {
    executionProviders: ['cpu'], intraOpNumThreads: fiosParaAparelho(nucleos), graphOptimizationLevel: 'all' });
  const taxa = cfg.audio.sample_rate, inf = cfg.inference ?? { noise_scale: 0.667, length_scale: 1, noise_w: 0.8 };
  const saida = new Directory(Paths.cache, 'voz-falas'); if (!saida.exists) saida.create();

  async function sintetizar(frase: string, velocidade = 1): Promise<Float32Array> {
    const ids = paraIds(frase, cfg.phoneme_id_map);
    const entrada = new Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]);
    const tam = new Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]);
    const escalas = new Tensor('float32', Float32Array.from([inf.noise_scale, inf.length_scale / velocidade, inf.noise_w]), [3]);
    const r = await sessao.run({ input: entrada, input_lengths: tam, scales: escalas });
    return r[sessao.outputNames[0]].data as Float32Array;
  }

  return {
    id, taxa,
    async falar(texto, aoFrase) {
      const lista = frases(texto), arquivos: File[] = [];
      for (let i = 0; i < lista.length; i++) {
        const f = new File(saida, `fala-${Date.now()}-${i}.wav`);
        f.create(); f.writeSync(wav16(await sintetizar(lista[i]), taxa));
        arquivos.push(f); await aoFrase?.(f, i, lista.length);   // toca a frase enquanto a próxima é gerada
      }
      return arquivos;
    },
    fechar: () => sessao.release(),
  };
}

/** Instala uma voz a partir de dois arquivos baixados (modelo e configuração). */
export async function instalarVoz(id: string, urlModelo: string, urlConfig: string) {
  const pasta = new Directory(pastaVozes(), id); if (!pasta.exists) pasta.create({ intermediates: true });
  await File.downloadFileAsync(urlModelo, new File(pasta, `${id}.onnx`), { idempotent: true });
  await File.downloadFileAsync(urlConfig, new File(pasta, `${id}.onnx.json`), { idempotent: true });
}
