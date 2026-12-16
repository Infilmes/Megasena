// Amostras 01–08 com os MESMOS pedidos em português de antes, agora passando pelo tradutor local (traducaoPt.ts,
// o mesmo código do app) no onnxruntime-node, e depois pelo caminho TypeScript do app do Z-Image no TF Lite 2.17.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {closeSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import * as ort from 'onnxruntime-node';
import {TokenizadorQwen} from './zimageTokenizer.ts';
import {gerar, montarPedido, recortar, type Motor, type Parte} from './zimagePipeline.ts';
import {codificarPng} from './zimageArquivos.ts';
import {TokenizadorMarian, prepararPedido, type Tradutor} from './traducaoPt.ts';

const pasta = process.argv[2], pastaTr = process.argv[3], saida = process.argv[4], py = process.argv[5];
mkdirSync(saida, {recursive: true});
const rssMB = () => Math.round(process.memoryUsage().rss / 1048576);
const relatorio: any = {runtime: 'tradutor: onnxruntime-node ' + (ort as any).env?.versions?.common + ' (CPU); imagens: TensorFlow Lite 2.17.1, entradas por índice', pedidos: [], amostras: []};

const pedidos = [
  {id: '01-marionete-realista', texto: 'Um homem em pé num palco de teatro, como uma marionete, com fios presos aos braços; uma mão gigante acima dele segura os fios e o controla', estilo: 'Realista', semente: 1},
  {id: '02-marionete-cinematico', texto: 'Um homem em pé num palco de teatro, como uma marionete, com fios presos aos braços; uma mão gigante acima dele segura os fios e o controla', estilo: 'Cinemático', semente: 1},
  {id: '03-marionete-ingles-comparacao', texto: 'A man standing on a theater stage like a puppet, strings tied to his arms; a giant hand above him holds the strings and controls him', estilo: 'Realista', semente: 1},
  {id: '04-biblioteca-ilustracao', texto: 'Uma biblioteca antiga à luz de velas, com livros abertos flutuando no ar', estilo: 'Ilustração', semente: 2},
  {id: '05-farol-aquarela', texto: 'Um farol num penhasco ao pôr do sol, com ondas batendo nas pedras', estilo: 'Aquarela', semente: 3},
  {id: '06-raposa-realista', texto: 'Uma raposa-vermelha sentada na neve na beira de uma floresta de pinheiros, luz suave da manhã', estilo: 'Realista', semente: 4},
  {id: '07-dragao-3d', texto: 'Um livro aberto sobre a mesa, e de dentro dele sai um pequeno dragão verde', estilo: '3D', semente: 5},
  {id: '08-cidade-arte-digital', texto: 'Uma cidade futurista à noite, com luzes de neon refletidas na rua molhada', estilo: 'Arte Digital', semente: 6},
];

// 1) tradução no "aparelho" (mesmo código do app), depois libera as sessões
const t0 = Date.now(), antes = rssMB();
const opc = {executionProviders: ['cpu'], graphOptimizationLevel: 'all' as const, intraOpNumThreads: 2};
const cod = await ort.InferenceSession.create(join(pastaTr, 'encoder_model_quantized.onnx'), opc);
const dec = await ort.InferenceSession.create(join(pastaTr, 'decoder_model_quantized.onnx'), opc);
const tr: Tradutor = {ort: ort as any, codificador: cod as any, decodificador: dec as any, tok: new TokenizadorMarian(new Uint8Array(readFileSync(join(pastaTr, 'source.spm'))), readFileSync(join(pastaTr, 'vocab.json'), 'utf8'))};
relatorio.tradutor = {abrirSegundos: (Date.now() - t0) / 1000, rssAntesMB: antes, rssAbertoMB: rssMB()};
const preparados: Record<string, string> = {};
let picoTr = rssMB();
for (const p of pedidos) {
  const t = Date.now(), r = await prepararPedido(p.texto, tr);
  picoTr = Math.max(picoTr, rssMB());
  preparados[p.id] = r.pedidoIngles;
  relatorio.pedidos.push({id: p.id, pt: p.texto, ...r, segundos: (Date.now() - t) / 1000});
  console.log(p.id, r.metodo, '=>', r.pedidoIngles, r.faltando.length ? '(reforço: ' + r.faltando.join(', ') + ')' : '');
}
await cod.release(); await dec.release();
relatorio.tradutor.rssPicoMB = picoTr; relatorio.tradutor.rssDepoisDeLiberarMB = rssMB();
writeFileSync(join(saida, 'relatorio.json'), JSON.stringify(relatorio, null, 1));

// 2) imagens (mesmo motor de gerar.ts)
const srv = spawn(py, ['zimage/servidor.py'], {stdio: ['pipe', 'pipe', 'inherit']});
const linhas = createInterface({input: srv.stdout!});
const fila: ((v: any) => void)[] = [];
linhas.on('line', l => fila.shift()!(JSON.parse(l)));
const pedir = (p: object) => new Promise<any>(r => { fila.push(r); srv.stdin!.write(JSON.stringify(p) + '\n'); }).then(r => { if (r.erro) throw Error(r.erro); return r; });
let n = 0;
const motor: Motor = {
  async carregar(nome) {
    const r = await pedir({op: 'carregar', nome, arquivo: join(pasta, nome + '.tflite')});
    const parte: Parte = {
      entradas: r.entradas.map((t: any) => ({nome: t.nome, forma: t.forma})),
      saidas: r.saidas.map((t: any) => ({nome: t.nome, forma: t.forma})),
      async rodar(v) {
        const arqs = v.map((x, i) => { const a = `/tmp/zin-${n}-${i}.bin`; writeFileSync(a, Buffer.from(x.buffer, x.byteOffset, x.byteLength)); return a; });
        const o = await pedir({op: 'rodar', entradas: arqs, saida: `/tmp/zout-${n++}`});
        return o.saidas.map((a: string) => { const b = readFileSync(a); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); });
      },
      liberar() { void pedir({op: 'liberar'}); },
    };
    return parte;
  },
  async lerPalavras(ids) {
    const esc = new Float32Array(readFileSync(join(pasta, 'embed_scale.bin')).buffer.slice(0)), fd = openSync(join(pasta, 'embed_i8.bin'), 'r');
    const linhas = new Int8Array(ids.length * 2560), e = new Float32Array(ids.length);
    ids.forEach((id, i) => { const b = Buffer.alloc(2560); readSync(fd, b, 0, 2560, id * 2560); linhas.set(new Int8Array(b.buffer, b.byteOffset, 2560), i * 2560); e[i] = esc[id]; });
    closeSync(fd);
    return {linhas, escalas: e};
  },
};
const tok = new TokenizadorQwen(readFileSync(join(pasta, 'vocab.json'), 'utf8'), readFileSync(join(pasta, 'merges.txt'), 'utf8'));
for (const p of pedidos) {
  try {
    const texto = montarPedido(preparados[p.id], p.estilo), r = await gerar(motor, tok, {texto, passos: 4, semente: p.semente});
    const c = recortar(r.rgb, 320, '1:1');
    writeFileSync(join(saida, p.id + '.png'), codificarPng(c.largura, c.altura, c.rgb));
    relatorio.amostras.push({id: p.id, pedidoPt: p.texto, pedidoFinal: texto, estilo: p.estilo, semente: p.semente, passos: 4, segundos: r.segundos, fichas: r.fichasUsadas, cortadas: r.cortadas});
    console.log(p.id, r.segundos);
  } catch (e) { relatorio.amostras.push({id: p.id, erro: String(e)}); console.log(p.id, 'falhou', e); }
  writeFileSync(join(saida, 'relatorio.json'), JSON.stringify(relatorio, null, 1));
}
relatorio.memoriaImagens = await pedir({op: 'pico'});
writeFileSync(join(saida, 'relatorio.json'), JSON.stringify(relatorio, null, 1));
srv.stdin!.end();
