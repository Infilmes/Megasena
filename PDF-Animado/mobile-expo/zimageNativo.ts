// Parte do aparelho do motor de imagens: baixa os arquivos sob demanda (com progresso e cancelamento),
// confere o SHA-256 de cada um, e roda as partes .tflite com react-native-fast-tflite (LiteRT 2.17 no CPU).
// Depois de baixado, nada usa a internet: a geração é toda no celular.
import {Directory, File, FileMode, Paths} from 'expo-file-system';
import {createDownloadResumable, type DownloadResumable} from 'expo-file-system/legacy';
import * as Device from 'expo-device';
import {loadTensorflowModel} from 'react-native-fast-tflite';
import {Sha256} from './zimageArquivos';
import {TokenizadorQwen} from './zimageTokenizer';
import {LARGURA_TEXTO, type Motor, type Parte} from './zimagePipeline';
import {prepararGrade, FICHAS, type ArquivosRope} from './zimageGrade';
import {prepararModo, tamanhoRemendado, REMENDO_ZIMAGE} from './zimageRemendo';
import {MANIFESTO_ZIMAGE, enderecos, espacoNecessario, gb, planoDeBaixa, proximoPedaco, respostaDoPedaco, retomarDe, type ArquivoModelo, type RegistroFalhas} from './zimageModelo';

const pasta = () => { const d = new Directory(Paths.document, 'zimage-turbo-int4-v1'); d.create({idempotent: true, intermediates: true}); return d; };
const arquivo = (nome: string) => new File(pasta(), nome);
const BLOCO = 8 * 1024 * 1024;

type Conferidos = Record<string, string>;
function lerConferidos(): Conferidos { const f = arquivo('conferidos.json'); try { return f.exists ? JSON.parse(f.textSync()) : {}; } catch { return {}; } }
function gravarConferidos(c: Conferidos) { const f = arquivo('conferidos.json'); if (!f.exists) f.create(); f.writeSync(JSON.stringify(c)); }

/** Arquivos já baixados e conferidos (pelo tamanho e pelo SHA-256 registrado quando foram conferidos). */
export function arquivosProntos() {
  const c = lerConferidos(), prontos = new Set<string>();
  for (const a of MANIFESTO_ZIMAGE.arquivos) {
    const f = arquivo(a.nome);
    const parte = a.nome.replace(/\.tflite$/, ''), remendado = REMENDO_ZIMAGE[parte] ? tamanhoRemendado(parte) : -1;
    // O modo nítido acrescenta as tabelas de posição no fim do arquivo; o começo continua sendo o baixado.
    if (f.exists && (f.size === a.bytes || f.size === remendado) && c[a.nome] === a.sha256) prontos.add(a.nome);
  }
  return prontos;
}
export function modeloPronto() { return arquivosProntos().size === MANIFESTO_ZIMAGE.arquivos.length; }
export function memoriaDoAparelho() { return Device.totalMemory ?? null; }

export async function conferirSha(f: File, bytes: number, avisar: (feito: number) => void, cancelado: () => boolean) {
  const h = new Sha256(), leitura = f.open(FileMode.ReadOnly);
  try {
    let feito = 0;
    while (feito < bytes) {
      if (cancelado()) throw Error('Cancelado.');
      const parte = await leitura.readBytes(Math.min(BLOCO, bytes - feito));
      if (!parte.length) throw Error('Leitura incompleta de ' + f.name);
      h.atualizar(parte); feito += parte.length; avisar(feito);
    }
  } finally { leitura.close(); }
  return h.hex();
}

export type Progresso = {arquivo: string; indice: number; total: number; bytesFeitos: number; bytesTotal: number; fase: 'baixando' | 'conferindo'};
let atual: DownloadResumable | null = null;
let cancelar = false;
export function cancelarBaixa() { cancelar = true; void atual?.pauseAsync().catch(() => {}); }

/** Baixa o que falta. Cada arquivo vai para ".parte", é conferido pelo SHA-256 e só então recebe o nome final. */
export async function baixarModelo(avisar: (p: Progresso) => void) {
  cancelar = false;
  const prontos = arquivosProntos(), falta = planoDeBaixa(MANIFESTO_ZIMAGE, prontos);
  const precisa = espacoNecessario(MANIFESTO_ZIMAGE, prontos), livre = Paths.availableDiskSpace;
  if (falta.length && Number.isFinite(livre) && livre < precisa) throw Error('Espaço livre insuficiente: precisa de ' + gb(precisa) + ', há ' + gb(livre) + '. Libere espaço em Ajustes > Geral > Armazenamento.');
  const bytesTotal = falta.reduce((s, a) => s + a.bytes, 0);
  let antes = 0;
  for (let i = 0; i < falta.length; i++) {
    const a = falta[i];
    await baixarUm(a, (feito, fase) => avisar({arquivo: a.nome, indice: i + 1, total: falta.length, bytesFeitos: antes + (fase === 'baixando' ? feito : a.bytes), bytesTotal, fase}));
    antes += a.bytes;
  }
}

const CANCELADA = 'Baixa cancelada. O que já foi baixado fica guardado e a próxima baixa continua de onde parou.';

/** Soma o pedaço baixado ao fim do ".parte" (em blocos de 8 MB, sem carregar o pedaço inteiro na memória). */
async function somar(parte: File, pedaco: File, bytes: number) {
  if (!parte.exists) parte.create();
  const destino = parte.open(FileMode.Append), origem = pedaco.open(FileMode.ReadOnly);
  try {
    let feito = 0;
    while (feito < bytes) {
      const b = await origem.readBytes(Math.min(BLOCO, bytes - feito));
      if (!b.length) throw Error('Leitura incompleta do pedaço.');
      await destino.writeBytes(b); feito += b.length;
    }
  } finally { origem.close(); destino.close(); }
}

/**
 * Baixa um arquivo em pedaços de 64 MB (Range), somando cada pedaço completo ao ".parte".
 * Queda de internet, app fechado ou cancelamento: a próxima vez continua do tamanho do ".parte".
 * No fim confere tamanho e SHA-256; só então o arquivo recebe o nome final.
 */
async function baixarUm(a: ArquivoModelo, avisar: (feito: number, fase: Progresso['fase']) => void) {
  const parte = arquivo(a.nome + '.parte'), pedaco = arquivo(a.nome + '.pedaco'), final = arquivo(a.nome);
  let erro: unknown = null;
  for (const url of enderecos(MANIFESTO_ZIMAGE, a.nome)) {
    if (cancelar) throw Error(CANCELADA);
    try {
      let feito = retomarDe(parte.exists ? parte.size : 0, a.bytes);
      if (!feito && parte.exists) parte.delete();
      for (let p = proximoPedaco(feito, a.bytes); p; p = proximoPedaco(feito, a.bytes)) {
        if (pedaco.exists) pedaco.delete();
        const inicio = feito;
        atual = createDownloadResumable(url, pedaco.uri, {headers: {Range: p.cabecalho}}, x => avisar(inicio + x.totalBytesWritten, 'baixando'));
        const r = await atual.downloadAsync();
        atual = null;
        if (cancelar) throw Error(CANCELADA);
        if (!r) throw Error('Servidor sem resposta.');
        const recebido = new File(pedaco.uri);
        const o = respostaDoPedaco(r.status, recebido.exists ? recebido.size : 0, p, a.bytes);
        if (o === 'inteiro') { if (parte.exists) parte.delete(); recebido.moveSync(parte); feito = a.bytes; }
        else { await somar(parte, recebido, p.bytes); recebido.delete(); feito += p.bytes; }
        const tamanho = new File(parte.uri).size;
        if (tamanho !== feito) throw Error(a.nome + ': parte com tamanho errado (' + tamanho + ' de ' + feito + ').');
      }
      const baixado = new File(parte.uri);
      if (baixado.size !== a.bytes) throw Error(a.nome + ' veio com tamanho errado (' + baixado.size + ' de ' + a.bytes + ').');
      const sha = await conferirSha(baixado, a.bytes, f => avisar(f, 'conferindo'), () => cancelar);
      if (sha !== a.sha256) { baixado.delete(); throw Error(a.nome + ' não confere (SHA-256 diferente). Arquivo descartado.'); }
      if (final.exists) final.delete();
      baixado.moveSync(final);
      const c = lerConferidos(); c[a.nome] = sha; gravarConferidos(c);
      return;
    } catch (e) {
      atual = null; erro = e;
      try { if (pedaco.exists) pedaco.delete(); } catch { /* segue */ }
      if (cancelar || /cancelad/i.test(String(e))) throw Error(CANCELADA);
    }
  }
  throw Error('Não foi possível baixar ' + a.nome + ': ' + String(erro) + ' Toque em Baixar de novo: continua de onde parou.');
}

/** Confere de novo todos os arquivos já baixados (SHA-256 completo). Apaga os que não conferem. */
export async function conferirTudo(avisar: (nome: string, feito: number, total: number) => void) {
  // As tabelas de posição podem estar na grade de outra proporção: volta ao original exato antes de conferir.
  try { if (modeloPronto()) { await prepararModo(arquivosRope, FICHAS, 20); await prepararGrade(arquivosRope, 20); } } catch { /* o SHA-256 decide abaixo */ }
  const c: Conferidos = {};
  for (const a of MANIFESTO_ZIMAGE.arquivos) {
    const f = arquivo(a.nome);
    if (!f.exists) continue;
    const sha = await conferirSha(f, a.bytes, x => avisar(a.nome, x, a.bytes), () => false).catch(() => '');
    if (sha === a.sha256 && f.size === a.bytes) c[a.nome] = sha; else f.delete();
  }
  gravarConferidos(c);
  return Object.keys(c).length;
}
export function apagarModelo() { const d = pasta(); if (d.exists) d.delete(); }

// ---------- marca de geração em andamento (falta de memória fecha o app sem aviso) ----------
const marca = () => arquivo('gerando.json'), falhas = () => arquivo('falhas.json');
export function lerFalhas(): RegistroFalhas {
  try {
    const f = falhas(), r: RegistroFalhas = f.exists ? JSON.parse(f.textSync()) : {falhas: 0};
    const m = marca();
    if (m.exists) { const g = JSON.parse(m.textSync()); m.delete(); const n = {falhas: (r?.falhas ?? 0) + 1, ultimaParte: g.parte, em: g.em}; if (!f.exists) f.create(); f.writeSync(JSON.stringify(n)); return n; }
    return r;
  } catch { return {falhas: 0}; }
}
export function marcarParte(parte: string) { const m = marca(); if (!m.exists) m.create(); m.writeSync(JSON.stringify({parte, em: new Date().toISOString()})); }
export function terminouGeracao(ok: boolean) {
  const m = marca(); if (m.exists) m.delete();
  if (ok) { const f = falhas(); if (f.exists) f.delete(); }
}

// ---------- posições da grade (proporção de verdade; ver zimageGrade.ts) ----------
// As tabelas de posição de x0 e s0..s5 são trocadas no próprio arquivo (poucos KB, no mesmo lugar), e a cópia
// original exata fica guardada ao lado, para voltar ao arquivo baixado (mesmo SHA-256).
export const arquivosRope: ArquivosRope = {
  async ler(parte, deslocamento, bytes) {
    const h = arquivo(parte + '.tflite').open(FileMode.ReadOnly);
    try { h.offset = deslocamento; const b = await h.readBytes(bytes); if (b.length !== bytes) throw Error('Leitura incompleta de ' + parte + '.tflite.'); return b; } finally { h.close(); }
  },
  async gravar(parte, deslocamento, dados) {
    const h = arquivo(parte + '.tflite').open(FileMode.ReadWrite);
    try { h.offset = deslocamento; await h.writeBytes(dados); } finally { h.close(); }
  },
  async lerCopia(parte) { const f = arquivo('rope-original-' + parte + '.bin'); return f.exists ? await f.bytes() : null; },
  async gravarCopia(parte, dados) { const f = arquivo('rope-original-' + parte + '.bin'); if (!f.exists) f.create(); f.writeSync(dados); },
};

// ---------- motor ----------
let tokenizador: TokenizadorQwen | null = null;
export function lerTokenizador() {
  if (!tokenizador) tokenizador = new TokenizadorQwen(arquivo('vocab.json').textSync(), arquivo('merges.txt').textSync());
  return tokenizador;
}

export function motorDoAparelho(): Motor {
  let escalas: Float32Array | null = null;
  return {
    async prepararGrade(colunas, fichas) { marcarParte('grade'); await prepararModo(arquivosRope, fichas, colunas); if (fichas === FICHAS) await prepararGrade(arquivosRope, colunas); },
    async carregar(nome) {
      marcarParte(nome);
      const f = arquivo(nome + '.tflite');
      if (!f.exists) throw Error('Falta o arquivo ' + nome + '.tflite. Baixe o motor de novo.');
      const m = await loadTensorflowModel({url: f.uri}, []);
      for (const t of [...m.inputs, ...m.outputs]) if (t.dataType !== 'float32') throw Error('Parte ' + nome + ' usa ' + t.dataType + ', esperado float32.');
      const parte: Parte = {
        entradas: m.inputs.map(t => ({nome: t.name, forma: t.shape})),
        saidas: m.outputs.map(t => ({nome: t.name, forma: t.shape})),
        async rodar(v) {
          const buffers = v.map(x => (x.byteOffset === 0 && x.byteLength === x.buffer.byteLength ? x.buffer : x.slice().buffer) as ArrayBuffer);
          const out = await m.run(buffers);
          return out.map(b => new Float32Array(b));
        },
        liberar() { try { (m as unknown as {dispose?: () => void}).dispose?.(); } catch { /* o coletor libera */ } },
      };
      return parte;
    },
    async lerPalavras(ids) {
      if (!escalas) { const b = await arquivo('embed_scale.bin').bytes(); escalas = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
      const linhas = new Int8Array(ids.length * LARGURA_TEXTO), esc = new Float32Array(ids.length), h = arquivo('embed_i8.bin').open(FileMode.ReadOnly);
      try {
        ids.forEach((id, i) => {
          if (id < 0 || id >= escalas!.length) throw Error('Ficha fora da tabela: ' + id);
          h.offset = id * LARGURA_TEXTO;
          const b = h.readBytesSync(LARGURA_TEXTO);
          if (b.length !== LARGURA_TEXTO) throw Error('Tabela de palavras incompleta.');
          linhas.set(new Int8Array(b.buffer, b.byteOffset, LARGURA_TEXTO), i * LARGURA_TEXTO);
          esc[i] = escalas![id];
        });
      } finally { h.close(); }
      return {linhas, escalas: esc};
    },
  };
}

/** Avisos de licença (lidos dos arquivos baixados, funcionam sem internet). */
export function textoLicencas() {
  const ler = (n: string) => { try { const f = arquivo(n); return f.exists ? f.textSync() : ''; } catch { return ''; } };
  const notice = ler('NOTICE.txt'), apache = ler('LICENSE.txt'), taesd = ler('LICENSE-TAESD.txt');
  return 'Z-Image Turbo (Alibaba Tongyi Lab) e Qwen3 4B (Alibaba Cloud): Apache License 2.0. Versão em 4 bits para LiteRT por lightbyte (não oficial). Decodificador TAEF1: Copyright (c) 2024 Ollin Boer Bohan, licença MIT.\n\n'
    + (notice ? 'NOTICE:\n' + notice + '\n\n' : '') + (taesd ? taesd + '\n\n' : '') + (apache || 'Texto integral da Apache License 2.0: baixe o motor para ler aqui sem internet.');
}
