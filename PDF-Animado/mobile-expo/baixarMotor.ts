// Baixa uma vez os arquivos de um motor (vozes, legenda), confere tamanho e soma, e não baixa de novo o que já está certo.
import { Directory, File } from 'expo-file-system';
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
    aoProgresso?.(t.baixando, feitos / total);
    const final = new File(dir, a.nome), temp = new File(dir, a.nome + '.baixando'), corte = new AbortController();
    if (temp.exists) temp.delete();
    const vigia = setInterval(() => {
      if (cancelado()) { corte.abort(); return; }
      try { if (temp.exists) aoProgresso?.(t.baixando, (feitos + (temp.size ?? 0)) / total); } catch { /* ainda sendo criado */ }
    }, 1000);
    try { await File.downloadFileAsync(a.url, temp, { idempotent: true, signal: corte.signal }); }
    catch (e) { try { if (temp.exists) temp.delete(); } catch { /* o sistema limpa depois */ } throw e; }
    finally { clearInterval(vigia); }
    aoProgresso?.(t.conferindo, (feitos + a.bytes) / total);
    if (temp.size !== a.bytes || !mesmaSoma(await temp.digest('SHA-256'), a.sha256)) { temp.delete(); throw Error(t.falhou); }
    if (final.exists) final.delete();
    temp.moveSync(final); new File(dir, a.nome + '.ok').writeSync(a.sha256); feitos += a.bytes;
  }
}
