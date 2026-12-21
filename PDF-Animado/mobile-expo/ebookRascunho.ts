// Salvamento automático do e-book no aparelho, sem botão.
// Duas vagas que se alternam: se o app fechar no meio de uma gravação, a outra vaga
// continua inteira e o livro reabre na última versão boa. O arquivo antigo de rascunho
// (uma vaga só) ainda é lido, para não perder livros já começados.
import {validateBook,type Draft} from './bookModel.ts';

export type GuardaRascunho = {
  ler: (vaga: 0 | 1 | 'antigo') => string | null;
  gravar: (vaga: 0 | 1, texto: string) => void;
};
export type Registro = {formato: 'pdfanimado-ebook-rascunho'; versao: 1; seq: number; salvoEm: string; capitulo: number; livro: Draft};
export type Aberto = {livro: Draft; capitulo: number; seq: number; vaga: 0 | 1 | null; aviso: string};

function lerVaga(guarda: GuardaRascunho, vaga: 0 | 1): Registro | null {
  let texto: string | null;
  try { texto = guarda.ler(vaga); } catch { return null; }
  if (!texto) return null;
  try {
    const r = JSON.parse(texto) as Registro;
    if (r?.formato !== 'pdfanimado-ebook-rascunho' || r.versao !== 1 || !Number.isSafeInteger(r.seq) || r.seq < 1) return null;
    validateBook(r.livro);
    const capitulo = Number.isSafeInteger(r.capitulo) && r.capitulo >= 0 && r.capitulo < r.livro.chapters.length ? r.capitulo : 0;
    return {...r, capitulo};
  } catch { return null; }
}

// Abre o rascunho mais novo que esteja íntegro. null = nada salvo ainda (livro novo).
// Lança erro só quando existe algo gravado e nenhuma versão pode ser lida: a tela então
// não grava por cima, para não apagar o que a pessoa escreveu.
export function abrirRascunho(guarda: GuardaRascunho): Aberto | null {
  const a = lerVaga(guarda, 0), b = lerVaga(guarda, 1);
  const melhor = a && b ? (a.seq >= b.seq ? a : b) : a ?? b;
  if (melhor) {
    const vaga: 0 | 1 = melhor === a ? 0 : 1;
    const outraExiste = (() => { try { return !!guarda.ler(vaga === 0 ? 1 : 0); } catch { return false; } })();
    const outraBoa = vaga === 0 ? b : a;
    return {livro: melhor.livro, capitulo: melhor.capitulo, seq: melhor.seq, vaga, aviso: outraExiste && !outraBoa ? 'Uma cópia de segurança estava danificada; a última versão boa foi aberta.' : ''};
  }
  let antigo: string | null = null;
  try { antigo = guarda.ler('antigo'); } catch { antigo = null; }
  const algumaVaga = [0, 1].some(v => { try { return !!guarda.ler(v as 0 | 1); } catch { return false; } });
  if (antigo) {
    try { return {livro: validateBook(JSON.parse(antigo)), capitulo: 0, seq: 0, vaga: null, aviso: ''}; }
    catch { if (!algumaVaga) throw Error('O rascunho salvo não pôde ser lido. Ele foi preservado e não será apagado.'); }
  }
  if (algumaVaga) throw Error('O rascunho salvo não pôde ser lido. Ele foi preservado e não será apagado.');
  return null;
}

// Grava na vaga que não tem a versão atual e confere lendo de volta.
export function salvarRascunho(guarda: GuardaRascunho, atual: {seq: number; vaga: 0 | 1 | null}, livro: Draft, capitulo: number, agora = new Date()): {seq: number; vaga: 0 | 1} {
  validateBook(livro);
  const seq = atual.seq + 1, vaga: 0 | 1 = atual.vaga === 0 ? 1 : 0;
  const registro: Registro = {formato: 'pdfanimado-ebook-rascunho', versao: 1, seq, salvoEm: agora.toISOString(), capitulo: Math.max(0, Math.min(livro.chapters.length - 1, Math.trunc(capitulo) || 0)), livro};
  const texto = JSON.stringify(registro);
  guarda.gravar(vaga, texto);
  if (guarda.ler(vaga) !== texto) throw Error('Gravação não confirmada.');
  return {seq, vaga};
}
