// Parte do aparelho do Aprimorar: baixa uma vez o Real-ESRGAN General x4v3 (BSD-3-Clause, xinntao/Real-ESRGAN),
// no arquivo TFLite float publicado pela Qualcomm AI Hub (release v0.70.0, 4,5 MB em zip), confere o SHA-256 do zip
// e do .tflite, e roda no react-native-fast-tflite. Depois de baixado, funciona sem internet.
// Tamanhos, SHA-256, entrada [1,128,128,3] e saída [1,512,512,3] (RGB 0..1) conferidos no teste público
// Infilmes/Megasena, ramo ilustrar-v2, run 51053871599.
import {Directory, File, Paths} from 'expo-file-system';
import {createDownloadResumable} from 'expo-file-system/legacy';
import {loadTensorflowModel} from 'react-native-fast-tflite';
import {unzipSync} from 'fflate';
import {conferirSha, type Progresso} from './zimageNativo';
import {BLOCO, ESCALA, type Ampliador} from './realce';

export const URL_AMPLIADOR = 'https://qaihub-public-assets.s3.us-west-2.amazonaws.com/qai-hub-models/models/real_esrgan_general_x4v3/releases/v0.70.0/real_esrgan_general_x4v3-tflite-float.zip';
export const ZIP_AMPLIADOR = {bytes: 4539146, sha256: '9201a46c2ed579d81890d54af166dda55bb0fd52082419ea7e4fa43e24032ace'};
export const TFLITE_AMPLIADOR = {caminho: 'real_esrgan_general_x4v3-tflite-float/real_esrgan_general_x4v3.tflite', bytes: 4878692, sha256: 'fab7dbebfe253971b8b08c481d56c0bd0d10c89adf1e7b824183b62c9638fbc7'};
export const BYTES_AMPLIADOR = ZIP_AMPLIADOR.bytes;
export const LICENCA_AMPLIADOR = 'Aprimorar: Real-ESRGAN General x4v3, Copyright (c) 2021 Xintao Wang, licença BSD-3-Clause (github.com/xinntao/Real-ESRGAN). Arquivo TFLite exportado pela Qualcomm AI Hub Models (mesma licença do modelo). Roda no próprio aparelho.';

const pasta = () => { const d = new Directory(Paths.document, 'ampliador-v1'); d.create({idempotent: true, intermediates: true}); return d; };
const modelo = () => new File(pasta(), 'real_esrgan_general_x4v3.tflite');
const marca = () => new File(pasta(), 'conferido.json');

export function ampliadorPronto() {
  try { const f = modelo(), m = marca(); return f.exists && f.size === TFLITE_AMPLIADOR.bytes && m.exists && JSON.parse(m.textSync()).sha256 === TFLITE_AMPLIADOR.sha256; } catch { return false; }
}

export async function baixarAmpliador(avisar: (p: Progresso) => void) {
  const zip = new File(pasta(), 'ampliador.zip.parte');
  if (zip.exists) zip.delete();
  const aviso = (feito: number, fase: Progresso['fase']) => avisar({arquivo: 'ampliador', indice: 1, total: 1, bytesFeitos: feito, bytesTotal: ZIP_AMPLIADOR.bytes, fase});
  const r = await createDownloadResumable(URL_AMPLIADOR, zip.uri, {}, p => aviso(p.totalBytesWritten, 'baixando')).downloadAsync();
  if (!r || r.status < 200 || r.status >= 300) throw Error('Não foi possível baixar o ampliador (servidor respondeu ' + (r?.status ?? 'sem resposta') + ').');
  const z = new File(zip.uri);
  try {
    if (z.size !== ZIP_AMPLIADOR.bytes) throw Error('O ampliador veio com tamanho errado.');
    if (await conferirSha(z, ZIP_AMPLIADOR.bytes, f => aviso(f, 'conferindo'), () => false) !== ZIP_AMPLIADOR.sha256) throw Error('O ampliador não confere (SHA-256). Arquivo descartado.');
    const dados = unzipSync(await z.bytes(), {filter: a => a.name === TFLITE_AMPLIADOR.caminho})[TFLITE_AMPLIADOR.caminho];
    if (!dados || dados.length !== TFLITE_AMPLIADOR.bytes) throw Error('O pacote do ampliador não tem o arquivo esperado.');
    const f = modelo(); if (f.exists) f.delete(); f.create(); f.writeSync(dados);
    if (await conferirSha(f, TFLITE_AMPLIADOR.bytes, () => {}, () => false) !== TFLITE_AMPLIADOR.sha256) { f.delete(); throw Error('O arquivo do ampliador não confere (SHA-256).'); }
    const m = marca(); if (!m.exists) m.create(); m.writeSync(JSON.stringify({sha256: TFLITE_AMPLIADOR.sha256}));
  } finally { try { if (z.exists) z.delete(); } catch { /* nada */ } }
}

/** Abre o ampliador (5 MB) no aparelho. Chame liberar() no fim. */
export async function ampliadorDoAparelho(): Promise<Ampliador & {liberar(): void}> {
  if (!ampliadorPronto()) throw Error('O ampliador ainda não foi baixado.');
  const m = await loadTensorflowModel({url: modelo().uri}, []);
  const S = BLOCO * ESCALA;
  return {
    async rodar(bloco) {
      const out = await m.run([bloco.slice().buffer as ArrayBuffer]);
      const r = new Float32Array(out[0]);
      if (r.length !== S * S * 3) throw Error('O ampliador devolveu tamanho inesperado.');
      return r;
    },
    liberar() { try { (m as unknown as {dispose?: () => void}).dispose?.(); } catch { /* o coletor libera */ } },
  };
}
