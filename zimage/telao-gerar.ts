// Amostras do "Criar meu Telão 3D" pelo caminho do app: descrição em português → telaoInterpretar.ts →
// para cada elemento, imagem do Ilustrar (zimagePipeline.ts no TF Lite 2.17, como o react-native-fast-tflite),
// profundidade (profundidadeMotor.ts no onnxruntime-node, mesmo modelo INT8 do aparelho), recorte do fundo
// e folha única (telaoCriado.ts/telaoRecorte.ts). Grava a cena pronta (cena.json + folha.png) e as imagens cruas.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {closeSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import * as ort from 'onnxruntime-node';
import {TokenizadorQwen} from './zimageTokenizer.ts';
import {gerar, type Motor, type Parte} from './zimagePipeline.ts';
import {estimarProfundidade} from './profundidadeMotor.ts';
import {interpretar} from './telaoInterpretar.ts';
import {montarCenaCriada} from './telaoCriado.ts';
import {encodePNG} from './cenaPng.ts';

const pasta = process.argv[2], saida = process.argv[3], py = process.argv[4], modeloProf = process.argv[5];
mkdirSync(saida, {recursive: true});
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
const sessao = await ort.InferenceSession.create(modeloProf, {executionProviders: ['cpu']});
const relatorio: any = {motorImagens: 'Z-Image Turbo LiteRT int4 (TF Lite 2.17.1)', profundidade: 'Depth Anything V2 Small INT8 (onnxruntime-node ' + (ort.env.versions?.node ?? '?') + ')', cenas: []};
const descricoes = [
  {id: 'macarrao', texto: 'um prato de macarrão com o macarrão escorrendo saindo da tela e almôndegas voando'},
  {id: 'carro', texto: 'um carro vermelho saindo da tela e moedas de ouro chovendo'},
];
for (const d of descricoes) {
  const dir = join(saida, d.id); mkdirSync(dir, {recursive: true});
  const desc = interpretar(d.texto), tempos: Record<string, number> = {};
  writeFileSync(join(dir, 'descricao.json'), JSON.stringify(desc, null, 1));
  console.log(d.id, JSON.stringify(desc.elementos.map(e => [e.nome, e.movimento, e.quantidade, e.forma, e.pedido])));
  const r = await montarCenaCriada(desc, {}, {
    async ilustrar(pedido, semente) {
      const g = await gerar(motor, tok, {texto: pedido, passos: 4, semente});
      tempos[pedido] = g.segundos;
      const px = new Uint8Array(320 * 320 * 4);
      for (let i = 0; i < 320 * 320; i++) { for (let c = 0; c < 3; c++) px[i * 4 + c] = Math.round(Math.min(1, Math.max(0, g.rgb[i * 3 + c])) * 255); px[i * 4 + 3] = 255; }
      return {width: 320, height: 320, data: px};
    },
    async profundidade(img) {
      const p = await estimarProfundidade(sessao as any, (data, dims) => new ort.Tensor('float32', data, dims), img);
      return {width: p.width, height: p.height, normal: p.normal};
    },
    avisar: t => console.log(' ', t),
  });
  for (const e of desc.elementos) {
    const im = r.imagens[e.id]; writeFileSync(join(dir, 'ilustrar-' + e.id + '.png'), encodePNG(im.width, im.height, im.data));
    const p = await estimarProfundidade(sessao as any, (data, dims) => new ort.Tensor('float32', data, dims), im);
    writeFileSync(join(dir, 'profundidade-' + e.id + '.json'), JSON.stringify({width: p.width, height: p.height, normal: Buffer.from(p.normal).toString('base64')}));
  }
  writeFileSync(join(dir, 'cena.json'), JSON.stringify(r.cena));
  writeFileSync(join(dir, 'folha.png'), encodePNG(r.atlas.width, r.atlas.height, r.atlas.data, {opaque: false}));
  relatorio.cenas.push({...d, elementos: desc.elementos.map(e => ({nome: e.nome, movimento: e.movimento, pedido: e.pedido, segundos: tempos[e.pedido]}))});
}
writeFileSync(join(saida, 'relatorio.json'), JSON.stringify(relatorio, null, 1));
srv.kill(); process.exit(0);
