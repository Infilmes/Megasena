// Camada adaptativa do novo motor de imagem (stable-diffusion.cpp + Z-Image-Turbo GGUF): escolhe arquivo, tamanho e
// passos pelo aparelho. Números de base medidos no GitHub Actions (CPU 4 núcleos, runs 51813623079 e 51824188028);
// tempos em GPU de celular ainda NÃO foram medidos. TypeScript puro (testável).

export type Plataforma = 'ios' | 'android' | 'windows' | 'macos' | 'linux';
export type Aparelho = {plataforma: Plataforma; memoriaBytes: number; gpu: 'metal' | 'vulkan' | 'nenhuma'; livreDiscoBytes?: number};
export type Nivel = {id: string; dit: 'Q2_K' | 'Q3_K' | 'Q4_K'; ditBytes: number; textoBytes: number; largura: number; altura: number; passos: number; previa: {largura: number; altura: number; passos: number} | null; aviso?: string};

/** Tamanhos dos arquivos (Hugging Face leejet/Z-Image-Turbo-GGUF e unsloth/Qwen3-4B-Instruct-2507-GGUF). */
export const ARQUIVOS = {Q2_K: 2.6e9, Q3_K: 3.1e9, Q4_K: 3.9e9, texto: 2.5e9, vae: 0.17e9};

/**
 * Regra: o pico de memória própria precisa caber no que o sistema deixa o app usar (cerca de metade da RAM no
 * iPhone com o limite ampliado, menos no Android barato). Com execução por etapas (texto -> libera -> imagem com
 * pesos mapeados -> libera -> VAE em ladrilhos), o pico é a maior etapa, não a soma.
 */
export function escolherNivel(a: Aparelho): Nivel | null {
  const gb = a.memoriaBytes / 1e9;
  const base = {textoBytes: ARQUIVOS.texto};
  if (gb >= 7.5) return {...base, id: 'alto', dit: 'Q4_K', ditBytes: ARQUIVOS.Q4_K, largura: 768, altura: 1344, passos: 8, previa: {largura: 384, altura: 672, passos: 4}};
  if (gb >= 5.5) return {...base, id: 'medio', dit: 'Q3_K', ditBytes: ARQUIVOS.Q3_K, largura: 768, altura: 1344, passos: 8, previa: {largura: 384, altura: 672, passos: 4}};
  if (gb >= 3.5) return {...base, id: 'leve', dit: 'Q2_K', ditBytes: ARQUIVOS.Q2_K, largura: 512, altura: 896, passos: 6, previa: null,
    aviso: 'Aparelho com pouca memória: imagem menor (512 x 896) e um pouco mais simples.'};
  return null;
}
export const ABAIXO_DO_MINIMO = 'Este aparelho tem menos de 3,5 GB de memória: o motor de imagem não roda nele. Use o modo rápido antigo (imagem pequena) ou outro aparelho.';

/** Proporção pedida -> tamanho do nível (múltiplo de 64, mesma área). */
export function tamanhoPara(n: Nivel, proporcao: string) {
  const [a, b] = proporcao.split(':').map(Number), area = n.largura * n.altura;
  if (!(a > 0 && b > 0)) throw Error('Proporção inválida.');
  const w = Math.max(256, Math.round(Math.sqrt(area * a / b) / 64) * 64), h = Math.max(256, Math.round(area / w / 64) * 64);
  return {largura: w, altura: h};
}
