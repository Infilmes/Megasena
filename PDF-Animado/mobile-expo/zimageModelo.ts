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

/**
 * Baixa com retomada: cada arquivo vem em pedaços (pedido HTTP com Range). Cada pedaço completo é somado
 * ao ".parte"; se a internet cair, o app fechar ou a pessoa cancelar, a próxima baixa continua do
 * tamanho que o ".parte" já tem (perde no máximo um pedaço). Funciona igual no iPhone e no Android.
 */
export const PEDACO = 64 * 1024 * 1024;
export function proximoPedaco(feito: number, total: number, tamanho = PEDACO) {
  if (!(Number.isSafeInteger(feito) && Number.isSafeInteger(total) && feito >= 0 && total > 0 && tamanho > 0)) throw Error('Pedaço inválido.');
  if (feito >= total) return null;
  const fim = Math.min(total, feito + tamanho) - 1;
  return {inicio: feito, fim, bytes: fim - feito + 1, cabecalho: 'bytes=' + feito + '-' + fim};
}
/**
 * O que fazer com a resposta de um pedaço:
 * 206 com o tamanho pedido -> somar; 200 com o arquivo inteiro (servidor ignorou o Range) -> trocar o ".parte" por ele;
 * qualquer outra coisa -> erro (tenta o próximo espelho, o ".parte" fica guardado).
 */
export function respostaDoPedaco(status: number, recebido: number, pedido: {inicio: number; bytes: number}, total: number): 'somar' | 'inteiro' {
  if (status === 206 && recebido === pedido.bytes) return 'somar';
  if (status === 200 && recebido === total) return 'inteiro';
  if (status === 416) throw Error('Servidor recusou a continuação (416).');
  throw Error('Resposta inesperada do servidor (' + status + ', ' + recebido + ' de ' + pedido.bytes + ' bytes).');
}
/** Tamanho do ".parte" que pode ser continuado; acima do total (arquivo estranho) recomeça do zero. */
export function retomarDe(tamanhoParte: number, total: number) {
  return Number.isSafeInteger(tamanhoParte) && tamanhoParte > 0 && tamanhoParte < total ? tamanhoParte : 0;
}
