// Camada adaptativa do novo motor de imagem (stable-diffusion.cpp + Z-Image-Turbo GGUF): escolhe arquivo, tamanho e
// passos pelo aparelho. Números de base medidos no GitHub Actions (CPU 4 núcleos, runs 51813623079 e 51824188028);
// tempos em GPU de celular ainda NÃO foram medidos. TypeScript puro (testável).

export type Plataforma = 'ios' | 'android' | 'windows' | 'macos' | 'linux';
export type Aparelho = {plataforma: Plataforma; memoriaBytes: number; gpu: 'metal' | 'vulkan' | 'nenhuma'; livreDiscoBytes?: number};
export type Nivel = {id: string; dit: 'Q2_K' | 'Q3_K' | 'Q4_0' | 'Q4_K'; ditBytes: number; textoBytes: number; largura: number; altura: number; passos: number; previa: {largura: number; altura: number; passos: number} | null; aviso?: string};

/** Tamanhos dos arquivos (Hugging Face leejet/Z-Image-Turbo-GGUF e unsloth/Qwen3-4B-Instruct-2507-GGUF). */
export const ARQUIVOS = {Q2_K: 2.59e9, Q3_K: 3.14e9, Q4_0: 3.68e9, Q4_K: 3.86e9, texto: 2.08e9, vae: 0.17e9};

/**
 * Teste de cortes (run 52181080078, mesmo pedido e semente): DiT Q3_K + texto Q3_K_M/Q4_K_M a 4 passos ficou igual a
 * 6 passos no rosto; DiT Q2_K estragou dentes e olhos; texto Q2_K perdeu os sapatos. Depois o Q4_0 ficou mais rápido e mais limpo (run 52919966222). Por isso: sempre Q4_0, 4 passos;
 * o tamanho muda com a memória. Com --mmap a memória própria medida foi 0,69-0,73 GB (Linux).
 */
export function escolherNivel(a: Aparelho): Nivel | null {
  const gb = a.memoriaBytes / 1e9;
  const base = {dit: 'Q4_0' as const, ditBytes: ARQUIVOS.Q4_0, textoBytes: ARQUIVOS.texto, passos: 4};
  // Sem placa gráfica o tempo cresce com a área: o processador faz 384 x 672 (Aprimorar amplia depois).
  if (a.gpu !== 'nenhuma' && gb >= 7.5) return {...base, id: 'alto', largura: 640, altura: 1120, previa: null};
  if (a.gpu !== 'nenhuma' && gb >= 5.5) return {...base, id: 'medio', largura: 512, altura: 896, previa: null};
  // Medido em ARM com o processo preso a 2 GB, 1,2 GB e 0,8 GB: mesma imagem e mesmo tempo (run ver ledger imagem-memoria-20261231).
  if (gb >= 1.6) return {...base, id: 'leve', largura: 384, altura: 672, previa: null, aviso: 'Imagem de 384 x 672 neste aparelho; use Aprimorar para ampliar.'};
  return null;
}
export const ABAIXO_DO_MINIMO = 'Este aparelho tem menos de 1,6 GB de memória: o motor de imagem não roda nele. Use o modo rápido antigo (imagem pequena) ou outro aparelho.';

/** Proporção pedida -> tamanho do nível (múltiplo de 64, mesma área). */
export function tamanhoPara(n: Nivel, proporcao: string) {
  const [a, b] = proporcao.split(':').map(Number), area = n.largura * n.altura;
  if (!(a > 0 && b > 0)) throw Error('Proporção inválida.');
  const w = Math.max(256, Math.round(Math.sqrt(area * a / b) / 64) * 64), h = Math.max(256, Math.round(area / w / 64) * 64);
  return {largura: w, altura: h};
}
