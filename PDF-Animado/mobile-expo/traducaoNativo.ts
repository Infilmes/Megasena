// Parte do aparelho do tradutor português -> inglês do Ilustrar: baixa os 4 arquivos sob demanda (cerca de 120 MB,
// com progresso, cancelamento e SHA-256), abre as sessões no onnxruntime-react-native e libera antes de desenhar,
// para a memória ficar toda para o motor de imagens. Depois de baixado, funciona sem internet.
import {Directory, File, Paths} from 'expo-file-system';
import {createDownloadResumable, type DownloadResumable} from 'expo-file-system/legacy';
import {InferenceSession, Tensor} from 'onnxruntime-react-native';
import {conferirSha, type Progresso} from './zimageNativo';
import {MANIFESTO_TRADUTOR, enderecosTradutor} from './traducaoModelo';
import {TokenizadorMarian, prepararPedido, type Ort, type SessaoOrt, type Tradutor, type PedidoPreparado} from './traducaoPt';

const pasta = () => { const d = new Directory(Paths.document, 'tradutor-pt-en-v1'); d.create({idempotent: true, intermediates: true}); return d; };
const arquivo = (nome: string) => new File(pasta(), nome);
const conferidos = (): Record<string, string> => { try { const f = arquivo('conferidos.json'); return f.exists ? JSON.parse(f.textSync()) : {}; } catch { return {}; } };

export function tradutorPronto() {
  const c = conferidos();
  return MANIFESTO_TRADUTOR.arquivos.every(a => { const f = arquivo(a.nome); return f.exists && f.size === a.bytes && c[a.nome] === a.sha256; });
}
export const bytesTradutor = () => MANIFESTO_TRADUTOR.arquivos.reduce((s, a) => s + a.bytes, 0);

let atual: DownloadResumable | null = null, cancelar = false;
export function cancelarBaixaTradutor() { cancelar = true; void atual?.pauseAsync().catch(() => {}); }

/** Baixa o que falta do tradutor (mesmo aviso de progresso do motor de imagens). */
export async function baixarTradutor(avisar: (p: Progresso) => void) {
  cancelar = false;
  const c = conferidos(), falta = MANIFESTO_TRADUTOR.arquivos.filter(a => { const f = arquivo(a.nome); return !(f.exists && f.size === a.bytes && c[a.nome] === a.sha256); });
  const total = falta.reduce((s, a) => s + a.bytes, 0);
  let antes = 0;
  for (let i = 0; i < falta.length; i++) {
    const a = falta[i], parte = arquivo(a.nome + '.parte'), final = arquivo(a.nome);
    const aviso = (feito: number, fase: Progresso['fase']) => avisar({arquivo: 'tradutor/' + a.nome, indice: i + 1, total: falta.length, bytesFeitos: antes + (fase === 'baixando' ? feito : a.bytes), bytesTotal: total, fase});
    let erro: unknown = null, ok = false;
    for (const url of enderecosTradutor(a.nome)) {
      if (cancelar) break;
      try {
        if (parte.exists) parte.delete();
        atual = createDownloadResumable(url, parte.uri, {}, p => aviso(p.totalBytesWritten, 'baixando'));
        const r = await atual.downloadAsync(); atual = null;
        if (cancelar) break;
        if (!r || r.status < 200 || r.status >= 300) throw Error('Servidor respondeu ' + (r?.status ?? 'sem resposta'));
        const baixado = new File(parte.uri);
        if (baixado.size !== a.bytes) throw Error(a.nome + ' veio com tamanho errado.');
        const sha = await conferirSha(baixado, a.bytes, f => aviso(f, 'conferindo'), () => cancelar);
        if (sha !== a.sha256) throw Error(a.nome + ' não confere (SHA-256 diferente). Arquivo descartado.');
        if (final.exists) final.delete();
        baixado.moveSync(final);
        const n = conferidos(); n[a.nome] = sha; const f = arquivo('conferidos.json'); if (!f.exists) f.create(); f.writeSync(JSON.stringify(n));
        ok = true; break;
      } catch (e) { atual = null; erro = e; try { if (parte.exists) parte.delete(); } catch { /* segue */ } }
    }
    if (cancelar) throw Error('Baixa cancelada. O que já foi baixado e conferido fica guardado.');
    if (!ok) throw Error('Não foi possível baixar o tradutor (' + a.nome + '): ' + String(erro));
    antes += a.bytes;
  }
}

/**
 * Prepara o pedido em inglês para o motor de imagens. Abre o tradutor, traduz, e LIBERA as sessões antes de devolver.
 * Sem o tradutor instalado (ou se ele falhar), usa o dicionário de reforço; a imagem sai mesmo assim.
 */
export async function pedidoParaOMotor(textoPt: string): Promise<PedidoPreparado> {
  if (!tradutorPronto()) return prepararPedido(textoPt, null);
  let cod: InferenceSession | null = null, dec: InferenceSession | null = null;
  try {
    const opcoes = {executionProviders: ['cpu'], graphOptimizationLevel: 'all' as const, intraOpNumThreads: 2};
    cod = await InferenceSession.create(arquivo('encoder_model_quantized.onnx').uri, opcoes);
    dec = await InferenceSession.create(arquivo('decoder_model_quantized.onnx').uri, opcoes);
    const t: Tradutor = {ort: {Tensor} as unknown as Ort, codificador: cod as unknown as SessaoOrt, decodificador: dec as unknown as SessaoOrt, tok: new TokenizadorMarian(await arquivo('source.spm').bytes(), arquivo('vocab.json').textSync())};
    return await prepararPedido(textoPt, t);
  } catch {
    return prepararPedido(textoPt, null);
  } finally {
    try { await cod?.release(); } catch { /* nada */ }
    try { await dec?.release(); } catch { /* nada */ }
  }
}
export function apagarTradutor() { const d = pasta(); if (d.exists) d.delete(); }
