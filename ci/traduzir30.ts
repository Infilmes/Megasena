// Os 30 pedidos pelo tradutor ATUAL do app (Marian ONNX INT8 + glossário + dicionário), para comparar.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import * as ort from 'onnxruntime-node';
import {TokenizadorMarian, prepararPedido, type Tradutor} from './app/traducaoPt.ts';
const pasta = process.argv[2], saida = process.argv[3]; mkdirSync(saida, {recursive: true});
const opc = {executionProviders: ['cpu'], graphOptimizationLevel: 'all' as const, intraOpNumThreads: 2};
const tr: Tradutor = {ort: ort as any, codificador: await ort.InferenceSession.create(join(pasta, 'encoder_model_quantized.onnx'), opc) as any, decodificador: await ort.InferenceSession.create(join(pasta, 'decoder_model_quantized.onnx'), opc) as any, tok: new TokenizadorMarian(new Uint8Array(readFileSync(join(pasta, 'source.spm'))), readFileSync(join(pasta, 'vocab.json'), 'utf8'))};
const pedidos: [string, string[]][] = JSON.parse(readFileSync('ci/pedidos30.json', 'utf8'));
let a = 0, n = 0; const casos = []; const t0 = Date.now();
for (const [pt, termos] of pedidos) { const t = Date.now(), r = await prepararPedido(pt, tr), en = r.pedidoIngles; const achou = termos.filter(k => en.toLowerCase().includes(k.toLowerCase())); a += achou.length; n += termos.length; casos.push({pt, en, segundos: (Date.now() - t) / 1000, faltaram: termos.filter(k => !achou.includes(k))}); console.log(en); }
const rel = {modelo: 'app: Marian opus-mt-ROMANCE-en ONNX INT8 + glossário + dicionário', recall: a / n, segundosTotal: (Date.now() - t0) / 1000, picoGB: process.memoryUsage().rss / 1e9, casos};
writeFileSync(join(saida, 'trad-app-marian.json'), JSON.stringify(rel, null, 1)); console.log('RECALL', rel.recall);
