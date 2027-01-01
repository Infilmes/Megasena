// Baixa uma vez os arquivos de um motor (vozes, legenda), confere tamanho e soma, e não baixa de novo o que já está certo.
import { Directory, File, FileMode } from 'expo-file-system';
import { baixarEmPedacos } from './baixarPedacos.ts';
import type { ArquivoMotor } from './vozesPmiLogica.ts';
import { mesmaSoma } from './vozesRapidoLogica.ts';

export function arquivoPronto(dir: Directory, a: ArquivoMotor): boolean {
  try { const f = new File(dir, a.nome), m = new File(dir, a.nome + '.ok'); return f.exists && f.size === a.bytes && m.exists && mesmaSoma(m.textSync(), a.sha256); } catch { return false; }
}
export const caminhoNativo = (f: File) => decodeURIComponent(f.uri.replace(/^file:\/\//, ''));

/** Baixa um endereço para `temp`, em pedaços, continuando do que já tem. Não usa a tarefa de fundo do iOS, que no iPhone simulado
 *  falhou com "unknown error" no tradutor (run 53056096632). Serve para todo motor do app. */
export async function baixarParaArquivo(url: string, temp: File, bytes: number, andar: (feito: number) => void, cancelado: () => boolean = () => false, aoInsistir?: (feito: number) => void) {
  const pedaco = new File(temp.uri + '.pedaco');
  if (!temp.exists) temp.create();
  await baixarEmPedacos(bytes, temp.size ?? 0, {
    cancelado, aoAndar: andar, aoInsistir, esperar: s => new Promise(r => setTimeout(r, s * 1000)),
    baixar: async (ini, fim) => {
      const corte = new AbortController(), vigia = setInterval(() => { if (cancelado()) corte.abort(); }, 500);
      try {
        await File.downloadFileAsync(url, pedaco, { idempotent: true, signal: corte.signal, headers: { Range: `bytes=${ini}-${fim - 1}` } });
        if (pedaco.size !== fim - ini) throw Error('pedaço incompleto');
        const h = temp.open(FileMode.ReadWrite);
        try { h.offset = ini; await h.writeBytes(await pedaco.bytes()); } finally { h.close(); }
      } finally { clearInterval(vigia); try { if (pedaco.exists) pedaco.delete(); } catch { /* o próximo pedaço sobrescreve */ } }
    },
  });
}

type Textos = { baixando: string; conferindo: string; falhou: string };
export async function baixarArquivos(dir: Directory, arquivos: readonly ArquivoMotor[], t: Textos, aoProgresso?: (texto: string, fracao: number) => void, cancelado: () => boolean = () => false) {
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const total = arquivos.reduce((s, a) => s + a.bytes, 0), faltam = arquivos.filter(a => !arquivoPronto(dir, a));
  let feitos = total - faltam.reduce((s, a) => s + a.bytes, 0);
  for (const a of faltam) {
    const final = new File(dir, a.nome), temp = new File(dir, a.nome + '.baixando');
    // O nome do arquivo guarda a soma: se a versão do motor mudar, não aproveita pedaços da versão antiga.
    const dono = new File(dir, a.nome + '.dono');
    if (temp.exists && (temp.size > a.bytes || !dono.exists || dono.textSync() !== a.sha256)) temp.delete();
    if (!temp.exists) temp.create();
    dono.writeSync(a.sha256);
    const jaTem = temp.size ?? 0, andar = (n: number) => aoProgresso?.(t.baixando, (feitos + n) / total);
    andar(jaTem);
    await baixarParaArquivo(a.url, temp, a.bytes, andar, cancelado, n => aoProgresso?.('A internet está instável. Tentando de novo…', (feitos + n) / total));
    aoProgresso?.(t.conferindo, (feitos + a.bytes) / total);
    if (temp.size !== a.bytes || !mesmaSoma(await temp.digest('SHA-256'), a.sha256)) { temp.delete(); throw Error(t.falhou); }
    if (final.exists) final.delete();
    temp.moveSync(final); new File(dir, a.nome + '.ok').writeSync(a.sha256); dono.delete(); feitos += a.bytes;
  }
}
