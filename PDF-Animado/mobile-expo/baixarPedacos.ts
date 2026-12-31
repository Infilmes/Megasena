// Download em pedaços: internet ruim perde no máximo um pedaço, e a próxima tentativa continua de onde parou.
export const PEDACO = 8 * 1024 * 1024;
export const CANCELADO = 'Download cancelado.';
const ESPERAS = [2, 4, 8, 15, 30];

type Passos = {
  /** Baixa e guarda os bytes de ini até antes de fim. Lança erro se a internet falhar. */
  baixar: (ini: number, fim: number) => Promise<void>;
  esperar: (segundos: number) => Promise<void>;
  cancelado: () => boolean;
  aoAndar?: (feito: number) => void;
  aoInsistir?: (feito: number) => void;
};
export async function baixarEmPedacos(total: number, jaTem: number, p: Passos, tamanho = PEDACO): Promise<void> {
  let feito = jaTem, falhas = 0;
  while (feito < total) {
    if (p.cancelado()) throw Error(CANCELADO);
    const fim = Math.min(total, feito + tamanho);
    try { await p.baixar(feito, fim); feito = fim; falhas = 0; p.aoAndar?.(feito); }
    catch {
      if (p.cancelado()) throw Error(CANCELADO);
      if (falhas >= ESPERAS.length) throw Error('A internet caiu. O que já baixou ficou guardado: toque de novo para continuar.');
      p.aoInsistir?.(feito); await p.esperar(ESPERAS[falhas++]);
    }
  }
}
