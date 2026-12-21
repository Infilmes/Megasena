// Compartilhar, Salvar em Arquivos e Salvar em Fotos para qualquer tela do app.
// expo-sharing 58.0.24 e expo-media-library 58.0.14 são as versões do Expo SDK 58.
import {Platform} from 'react-native';
import * as Sharing from 'expo-sharing';
import {Asset, requestPermissionsAsync} from 'expo-media-library';
import {Directory, File, FileMode, Paths} from 'expo-file-system';
import {blocosDeCopia, nomeLivre, nomeSeguro, podeSalvarEmFotos, tipoDoArquivo, extensaoDe, type AcaoArquivo} from './compartilharLogica';

export {acoesPara, rotuloDaAcao, podeSalvarEmFotos, type AcaoArquivo} from './compartilharLogica';

export type ArquivoParaSair = {uri: string; nome: string};

function arquivoLocal(uri: string) {
  if (typeof uri !== 'string' || !uri.startsWith('file://')) throw Error('Arquivo local indisponível.');
  const f = new File(uri);
  if (!f.exists || !Number.isSafeInteger(f.size) || f.size <= 0) throw Error('Arquivo local indisponível.');
  return f;
}

function nomeFinal(a: ArquivoParaSair, origem: File) {
  const ext = extensaoDe(a.nome) || extensaoDe(origem.name) || 'bin';
  return nomeSeguro(a.nome, ext);
}

/** Cópia com o nome visível (o app guarda os arquivos com nomes internos). */
function copiaComNome(a: ArquivoParaSair) {
  const origem = arquivoLocal(a.uri), nome = nomeFinal(a, origem);
  if (origem.name === nome) return origem;
  const pasta = new Directory(Paths.cache, 'pdfanimado-compartilhar');
  pasta.create({idempotent: true, intermediates: true});
  const destino = new File(pasta, nome);
  if (destino.exists) destino.delete();
  origem.copySync(destino);
  if (!destino.exists || destino.size !== origem.size) throw Error('Cópia para compartilhar incompleta.');
  return destino;
}

export async function compartilharArquivo(a: ArquivoParaSair) {
  if (!(await Sharing.isAvailableAsync())) throw Error('Compartilhar não está disponível neste aparelho.');
  const f = copiaComNome(a), tipo = tipoDoArquivo(f.name);
  await Sharing.shareAsync(f.uri, {mimeType: tipo.mime, UTI: tipo.uti, dialogTitle: 'Compartilhar ' + f.name});
  return f.name;
}

async function copiarEmBlocos(origem: File, destino: File) {
  const leitura = origem.open(FileMode.ReadOnly), escrita = destino.open(FileMode.ReadWrite);
  try {
    for (const b of blocosDeCopia(origem.size)) {
      leitura.offset = b.inicio;
      const bytes = await leitura.readBytes(b.tamanho);
      if (bytes.length !== b.tamanho) throw Error('Leitura incompleta.');
      await escrita.writeBytes(bytes);
    }
  } finally {
    leitura.close();
    escrita.close();
  }
}

/**
 * Abre o seletor de pastas do sistema (Arquivos no iPhone, gerenciador no Android)
 * e grava uma cópia lá. Se o seletor de pastas não funcionar no aparelho,
 * abre a folha de compartilhar, que tem "Salvar em Arquivos".
 */
export async function salvarEmArquivos(a: ArquivoParaSair): Promise<string> {
  const origem = arquivoLocal(a.uri), nome = nomeFinal(a, origem);
  let pasta: Directory;
  try {
    pasta = await Directory.pickDirectoryAsync();
  } catch (e) {
    if (/cancel/i.test(String(e))) return 'Nenhuma pasta escolhida.';
    await compartilharArquivo(a);
    return 'Escolha "Salvar em Arquivos" na lista que abriu.';
  }
  const livre = nomeLivre(nome, pasta.list().map(x => x.name));
  const destino = pasta.createFile(livre, tipoDoArquivo(livre).mime);
  try {
    await copiarEmBlocos(origem, destino);
  } catch (e) {
    try { if (destino.exists) destino.delete(); } catch { /* mantém o original */ }
    throw Error('Não foi possível salvar na pasta escolhida: ' + String(e));
  }
  if (destino.exists && Number.isSafeInteger(destino.size) && destino.size !== origem.size) throw Error('Cópia na pasta escolhida ficou incompleta.');
  return 'Salvo em ' + (pasta.name || 'pasta escolhida') + ': ' + livre;
}

/** Imagens e vídeos (PNG, JPEG, HEIC, GIF, MP4, M4V, MOV) vão para Fotos/Galeria. */
export async function salvarEmFotos(a: ArquivoParaSair): Promise<string> {
  const origem = arquivoLocal(a.uri), nome = nomeFinal(a, origem);
  if (!podeSalvarEmFotos(nome)) throw Error('Fotos aceita só imagens e vídeos.');
  const permissao = await requestPermissionsAsync(true);
  if (!permissao.granted) throw Error('Sem permissão para salvar em Fotos. Libere em Ajustes > PDF Animado > Fotos.');
  const f = copiaComNome(a);
  await Asset.create(f.uri);
  return Platform.OS === 'ios' ? 'Salvo em Fotos: ' + f.name : 'Salvo na Galeria: ' + f.name;
}

export async function executarAcao(acao: AcaoArquivo, a: ArquivoParaSair): Promise<string> {
  if (acao === 'compartilhar') return 'Compartilhado: ' + (await compartilharArquivo(a));
  if (acao === 'arquivos') return salvarEmArquivos(a);
  return salvarEmFotos(a);
}
