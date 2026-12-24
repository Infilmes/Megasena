// Tradução do pedido em português com o MESMO código do app (traducaoPt.ts + Marian ONNX INT8), grava em loira_pt.
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import * as ort from 'onnxruntime-node';
import {TokenizadorMarian, prepararPedido, type Tradutor} from './app/traducaoPt.ts';
const pasta = process.argv[2], arq = 'ci/pedido_qualidade.json', d = JSON.parse(readFileSync(arq, 'utf8'));
const opc = {executionProviders: ['cpu'], graphOptimizationLevel: 'all' as const};
const tr: Tradutor = {ort: ort as any, codificador: await ort.InferenceSession.create(join(pasta, 'encoder_model_quantized.onnx'), opc) as any, decodificador: await ort.InferenceSession.create(join(pasta, 'decoder_model_quantized.onnx'), opc) as any, tok: new TokenizadorMarian(new Uint8Array(readFileSync(join(pasta, 'source.spm'))), readFileSync(join(pasta, 'vocab.json'), 'utf8'))};
const r = await prepararPedido(d.loira_pt_original, tr);
d.loira_pt = r.pedidoIngles + '. photorealistic photograph, natural light, sharp detail'; d.loira_pt_metodo = r;
writeFileSync(arq, JSON.stringify(d, null, 1)); console.log(d.loira_pt);
