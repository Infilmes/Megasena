// Lista dos arquivos do motor de imagens (Z-Image Turbo LiteRT 4 bits) e regras de baixa/conferência.
// Lógica pura (testável no Node); a parte que mexe em arquivos do aparelho fica em zimageNativo.ts.
import {MANIFESTO_ZIMAGE} from './zimageManifesto.ts';
export {MANIFESTO_ZIMAGE};

export type ArquivoModelo = {nome: string; bytes: number; sha256: string};
export type Manifesto = {
  versao: number;
  origem: string;           // repositório público (Apache-2.0) de onde os arquivos vêm
  revisao: string;          // commit fixo do repositório
  espelhos: string[];       // endereços-base, na ordem de tentativa, terminados em "/"
  licenca: string;
  arquivos: ArquivoModelo[];
};

/** Margem para o app, as imagens e o sistema enquanto baixa (600 MB). */
export const MARGEM_DISCO = 600 * 1024 * 1024;

export function planoDeBaixa(m: Manifesto, prontos: Set<string>) {
  return m.arquivos.filter(a => !prontos.has(a.nome));
}
export function espacoNecessario(m: Manifesto, prontos: Set<string>) {
  return planoDeBaixa(m, prontos).reduce((s, a) => s + a.bytes, 0) + MARGEM_DISCO;
}
export function totalBytes(m: Manifesto) { return m.arquivos.reduce((s, a) => s + a.bytes, 0); }
export function enderecos(m: Manifesto, nome: string) {
  if (!m.arquivos.some(a => a.nome === nome)) throw Error('Arquivo fora da lista: ' + nome);
  return m.espelhos.map(b => b + encodeURIComponent(nome));
}
export function gb(bytes: number) { return (bytes / 1e9).toLocaleString('pt-BR', {maximumFractionDigits: 1}) + ' GB'; }

/**
 * Proteção contra o aparelho fechar o app por falta de memória durante a geração
 * (o iOS encerra o app sem aviso; o app não consegue capturar esse erro).
 * Antes de gerar grava-se uma marca; ao terminar, apaga-se. Se a marca ainda existir
 * ao abrir de novo, a geração anterior foi interrompida.
 */
export type RegistroFalhas = {falhas: number; ultimaParte?: string; em?: string} | null;
export function estadoDeFalhas(r: RegistroFalhas) {
  const falhas = r?.falhas ?? 0;
  return {
    falhas,
    bloqueado: falhas >= 2,
    aviso: falhas === 0 ? '' : falhas === 1
      ? 'Na última vez o aparelho fechou o app durante a geração' + (r?.ultimaParte ? ' (na parte ' + r.ultimaParte + ')' : '') + ', provavelmente por falta de memória. Feche os outros apps e tente de novo.'
      : 'Este aparelho fechou o app ' + falhas + ' vezes durante a geração. Ele não tem memória livre suficiente para o motor de imagens. Você ainda pode tentar de novo, ou importar uma imagem pronta.',
  };
}

/** Memória mínima do aparelho para tentar (iPhone 14 tem 6 GB). Abaixo disso, avisa antes. */
export const MEMORIA_MINIMA = 3.5e9;
export function avisoDeMemoria(totalMemoria: number | null | undefined) {
  if (!totalMemoria) return '';
  return totalMemoria < MEMORIA_MINIMA ? 'Este aparelho tem ' + gb(totalMemoria) + ' de memória. O motor de imagens precisa de cerca de 1,5 GB livres e pode não funcionar aqui.' : '';
}
