// Qwen3 1.7B ONNX q4f16 (onnx-community, Apache-2.0) com o código do app (qwenTradutor.ts + prepararPedido com intérprete):
// 30 pedidos, tempo por pedido, memória do processo; grava as traduções em saida/qwen.json.
import {readFileSync, writeFileSync, mkdirSync, statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import * as ort from 'onnxruntime-node';
import {TokenizadorQwen} from './app/zimageTokenizer.ts';
import {traduzirQwen, CONFIG_QWEN3_17B} from './app/qwenTradutor.ts';
import {prepararPedido} from './app/traducaoPt.ts';
const [pasta, saida] = process.argv.slice(2); mkdirSync(saida, {recursive: true});
const arq = join(pasta, 'onnx/model_q4f16.onnx'), h = createHash('sha256'); h.update(readFileSync(arq));
const t0 = Date.now();
const s = await ort.InferenceSession.create(arq, {executionProviders: ['cpu'], intraOpNumThreads: 4, graphOptimizationLevel: 'all'});
const abrir = (Date.now() - t0) / 1000;
console.log('entradas', s.inputNames.slice(0, 5), s.outputNames.slice(0, 3));
const tok = new TokenizadorQwen(readFileSync(join(pasta, 'vocab.json'), 'utf8'), readFileSync(join(pasta, 'merges.txt'), 'utf8'));
const interprete = (t: string) => traduzirQwen(ort as any, s as any, tok, t, CONFIG_QWEN3_17B);
const pedidos: [string, string[]][] = JSON.parse(readFileSync('ci/pedidos30.json', 'utf8'));
let a = 0, n = 0, pico = 0; const casos = [];
for (const [pt, termos] of pedidos) {
  const t = Date.now(), r = await prepararPedido(pt, null, interprete), en = r.pedidoIngles, dt = (Date.now() - t) / 1000;
  pico = Math.max(pico, process.memoryUsage().rss);
  const achou = termos.filter(k => en.toLowerCase().includes(k.toLowerCase())); a += achou.length; n += termos.length;
  casos.push({pt, en, segundos: dt, faltaram: termos.filter(k => !achou.includes(k))}); console.log(dt.toFixed(1), en);
}
const rel = {modelo: 'onnx-community/Qwen3-1.7B-ONNX onnx/model_q4f16.onnx', licenca: 'Apache-2.0 https://huggingface.co/Qwen/Qwen3-1.7B', bytes: statSync(arq).size, sha256: h.digest('hex'), abrirSegundos: abrir, recall: a / n, segundosMedio: casos.reduce((x, c) => x + c.segundos, 0) / casos.length, picoRssGB: pico / 1e9, casos};
writeFileSync(join(saida, 'qwen.json'), JSON.stringify(rel, null, 1)); console.log('RECALL', rel.recall, rel.segundosMedio, rel.picoRssGB, rel.bytes, rel.sha256);
