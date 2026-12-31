// Baixa uma vez os arquivos de um motor (vozes, legenda), confere tamanho e soma, e não baixa de novo o que já está certo.
import { Directory, File, FileMode } from 'expo-file-system';
import { baixarEmPedacos } from './baixarPedacos.ts';
import type { ArquivoMotor } from './vozesPmiLogica.ts';
import { mesmaSoma } from './vozesRapidoLogica.ts';

export function arquivoPronto(dir: Directory, a: ArquivoMotor): boolean {
  try { const f = new File(dir, a.nome), m = new File(dir, a.nome + '.ok'); return f.exists && f.size === a.bytes && m.exists && mesmaSoma(m.textSync(), a.sha256); } catch { return false; }
}
export const caminhoNativo = (f: File) => decodeURIComponent(f.uri.replace(/^file:\/\//, ''));

type Textos = { baixando: string; conferindo: string; falhou: string };
export async function baixarArquivos(dir: Directory, arquivos: readonly ArquivoMotor[], t: Textos, aoProgresso?: (texto: string, fracao: number) => void, cancelado: () => boolean = () => false) {
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const total = arquivos.reduce((s, a) => s + a.bytes, 0), faltam = arquivos.filter(a => !arquivoPronto(dir, a));
  let feitos = total - faltam.reduce((s, a) => s + a.bytes, 0);
  for (const a of faltam) {
    const final = new File(dir, a.nome), temp = new File(dir, a.nome + '.baixando'), pedaco = new File(dir, a.nome + '.pedaco');
    // O nome do arquivo guarda a soma: se a versão do motor mudar, não aproveita pedaços da versão antiga.
    const dono = new File(dir, a.nome + '.dono');
    if (temp.exists && (temp.size > a.bytes || !dono.exists || dono.textSync() !== a.sha256)) temp.delete();
    if (!temp.exists) temp.create();
    dono.writeSync(a.sha256);
    const jaTem = temp.size ?? 0, andar = (n: number) => aoProgresso?.(t.baixando, (feitos + n) / total);
    andar(jaTem);
    await baixarEmPedacos(a.bytes, jaTem, {
      cancelado, aoAndar: andar, esperar: s => new Promise(r => setTimeout(r, s * 1000)),
      aoInsistir: n => aoProgresso?.('A internet está instável. Tentando de novo…', (feitos + n) / total),
      baixar: async (ini, fim) => {
        const corte = new AbortController(), vigia = setInterval(() => { if (cancelado()) corte.abort(); }, 500);
        try {
          await File.downloadFileAsync(a.url, pedaco, { idempotent: true, signal: corte.signal, headers: { Range: `bytes=${ini}-${fim - 1}` } });
          if (pedaco.size !== fim - ini) throw Error('pedaço incompleto');
          const h = temp.open(FileMode.ReadWrite);
          try { h.offset = ini; await h.writeBytes(await pedaco.bytes()); } finally { h.close(); }
        } finally { clearInterval(vigia); try { if (pedaco.exists) pedaco.delete(); } catch { /* o próximo pedaço sobrescreve */ } }
      },
    });
    aoProgresso?.(t.conferindo, (feitos + a.bytes) / total);
    if (temp.size !== a.bytes || !mesmaSoma(await temp.digest('SHA-256'), a.sha256)) { temp.delete(); throw Error(t.falhou); }
    if (final.exists) final.delete();
    temp.moveSync(final); new File(dir, a.nome + '.ok').writeSync(a.sha256); dono.delete(); feitos += a.bytes;
  }
}
