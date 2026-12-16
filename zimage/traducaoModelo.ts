// Arquivos do tradutor português -> inglês do Ilustrar (Marian opus-mt-ROMANCE-en, Apache-2.0).
// Cópia pública fixa no Hugging Face (EuMauricio80/pdfanimado-opus-mt-romance-en-onnx, duplicada sem mudanças de
// Xenova/opus-mt-ROMANCE-en, conversão ONNX de Helsinki-NLP/opus-mt-ROMANCE-en). Tamanhos e SHA-256 conferidos no
// GitHub Actions contra o SHA-256 LFS do Hub (ver PDF-Animado/artifacts/ilustrar-amostras-pt/LEIA-ME.md).
import type {Manifesto} from './zimageModelo.ts';

export const REVISAO_TRADUTOR = '7011a41b3198a2ae617ef441fe0cad39f7404c2f';
/** Caminho de cada arquivo no repositório (no aparelho o arquivo fica com o nome simples). */
export const CAMINHO_TRADUTOR: Record<string, string> = {
  'source.spm': 'source.spm',
  'vocab.json': 'vocab.json',
  'encoder_model_quantized.onnx': 'onnx/encoder_model_quantized.onnx',
  'decoder_model_quantized.onnx': 'onnx/decoder_model_quantized.onnx',
};
export const MANIFESTO_TRADUTOR: Manifesto = {
  versao: 1,
  origem: 'EuMauricio80/pdfanimado-opus-mt-romance-en-onnx',
  revisao: REVISAO_TRADUTOR,
  espelhos: [
    'https://huggingface.co/EuMauricio80/pdfanimado-opus-mt-romance-en-onnx/resolve/' + REVISAO_TRADUTOR + '/',
    'https://huggingface.co/Xenova/opus-mt-ROMANCE-en/resolve/main/',
  ],
  licenca: 'Apache-2.0 (Helsinki-NLP opus-mt-ROMANCE-en; conversão ONNX Xenova)',
  arquivos: [/*ARQUIVOS*/],
};
export function enderecosTradutor(nome: string) {
  const c = CAMINHO_TRADUTOR[nome];
  if (!c || !MANIFESTO_TRADUTOR.arquivos.some(a => a.nome === nome)) throw Error('Arquivo fora da lista do tradutor: ' + nome);
  return MANIFESTO_TRADUTOR.espelhos.map(b => b + c.split('/').map(encodeURIComponent).join('/'));
}
export const LICENCA_TRADUTOR = 'Tradutor português -> inglês do Ilustrar: opus-mt-ROMANCE-en, Language Technology Research Group, University of Helsinki (OPUS-MT), Apache License 2.0. Conversão ONNX por Xenova (Transformers.js). Usado sem modificações, no próprio aparelho.';
