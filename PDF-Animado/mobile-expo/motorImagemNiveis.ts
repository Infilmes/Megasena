// Camada adaptativa do novo motor de imagem (stable-diffusion.cpp + Z-Image-Turbo GGUF): escolhe arquivo, tamanho e
// passos pelo aparelho. Números de base medidos no GitHub Actions (CPU 4 núcleos, runs 51813623079 e 51824188028);
// tempos em GPU de celular ainda NÃO foram medidos. TypeScript puro (testável).

export type Plataforma = 'ios' | 'android' | 'windows' | 'macos' | 'linux';
export type Aparelho = {plataforma: Plataforma; memoriaBytes: number; gpu: 'metal' | 'vulkan' | 'nenhuma'; livreDiscoBytes?: number};
export type Nivel = {id: string; dit: 'Q2_K' | 'Q3_K' | 'Q4_0' | 'Q4_K'; ditBytes: number; textoBytes: number; largura: number; altura: number; passos: number; previa: {largura: number; altura: number; passos: number} | null; /** Primeira etapa pequena (prévia); a segunda refaz a mesma foto no dobro do tamanho. */ rascunho?: {largura: number; altura: number; ruido: number}; aviso?: string};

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
  // Imagem final sempre em 768 x 1344: em 384 x 672 dentes e olhos viram borrão (reprovado em 31/12/2026).
  const final = {largura: 768, altura: 1344, previa: null};
  if (a.gpu !== 'nenhuma' && gb >= 5.5) return {...base, ...final, id: 'direto'};
  // No processador, duas etapas: prévia pequena e a mesma foto refeita no dobro (16 min contra 22 no direto, ARM 4 núcleos, run 52949228644).
  // Acabamento em um passo só, começando no ruído 0,55: rosto igual ao de dois passos e ~6 min a menos (run 52992600519).
  if (gb >= 1.6) return {...base, ...final, id: 'duas-etapas', rascunho: {largura: 384, altura: 672, ruido: 0.55}};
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
/** Tamanhos das etapas: com rascunho, a final é exatamente o dobro dele (mesma proporção, sem esticar). */
export function etapasPara(n: Nivel, proporcao: string) {
  if (!n.rascunho) return {final: tamanhoPara(n, proporcao), rascunho: null};
  const r = tamanhoPara({...n, ...n.rascunho}, proporcao);
  return {final: {largura: r.largura * 2, altura: r.altura * 2}, rascunho: r};
}
