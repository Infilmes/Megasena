// Prova do Ilustrar com o CÓDIGO DO APP (arquivos .ts copiados sem mudança de PDF-Animado/mobile-expo, SHA-256 no
// relatório) e o MESMO modelo (24 partes conferidas). Cada parte .tflite roda no TensorFlow Lite 2.17 (servidor.py),
// com as entradas na ordem de índice do arquivo, como o react-native-fast-tflite. Só pedidos fictícios.
// Sequência igual à da tela: tradução PT->EN (Marian ONNX) -> montarPedido -> gradePara(proporção) ->
// prepararGrade (tabelas de posição no próprio arquivo) -> gerar -> ajustar; Variar/Editar/Referência partem da
// imagem (codificarImagem, img2img); Aprimorar = Real-ESRGAN x4 em blocos (realce.ts).
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {createHash} from 'node:crypto';
import {closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync, writeSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import * as ort from 'onnxruntime-node';
import {TokenizadorQwen} from './app/zimageTokenizer.ts';
import {gerar, montarPedido, ajustar, codificarImagem, type Motor, type Parte} from './app/zimagePipeline.ts';
import {gradePara, prepararGrade, type ArquivosRope, type Grade} from './app/zimageGrade.ts';
import {prepararModo, FICHAS_GRANDE} from './app/zimageRemendo.ts';
import {codificarPng, lerPng} from './app/zimageArquivos.ts';
import {paraReferencia, rgbParaFloat, rgbParaImagem, recortarRegiao, suavizarReferencia, FORCA} from './app/ilustrarReferencia.ts';
import {ampliar} from './app/realce.ts';
import {TokenizadorMarian, prepararPedido, type Tradutor} from './app/traducaoPt.ts';

const [pasta, pastaTr, esrgan, saida, py] = process.argv.slice(2);
mkdirSync(saida, {recursive: true});
const srv = spawn(py, ['ci/servidor.py'], {stdio: ['pipe', 'pipe', 'inherit']});
const linhas = createInterface({input: srv.stdout!});
const fila: ((v: any) => void)[] = [];
linhas.on('line', l => fila.shift()!(JSON.parse(l)));
const pedir = (p: object) => new Promise<any>(r => { fila.push(r); srv.stdin!.write(JSON.stringify(p) + '\n'); }).then(r => { if (r.erro) throw Error(r.erro); return r; });
let n = 0;
async function abrir(nome: string, arquivo: string): Promise<Parte> {
  const r = await pedir({op: 'carregar', nome, arquivo});
  for (const t of [...r.entradas, ...r.saidas]) if (t.tipo !== 'float32') throw Error(nome + ' usa ' + t.tipo);
  return {
    entradas: r.entradas.map((t: any) => ({nome: t.nome, forma: t.forma})),
    saidas: r.saidas.map((t: any) => ({nome: t.nome, forma: t.forma})),
    async rodar(v) {
      const arqs = v.map((x, i) => { const a = `/tmp/zin-${n}-${i}.bin`; writeFileSync(a, Buffer.from(x.buffer, x.byteOffset, x.byteLength)); return a; });
      const o = await pedir({op: 'rodar', entradas: arqs, saida: `/tmp/zout-${n++}`});
      return o.saidas.map((a: string) => { const b = readFileSync(a); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); });
    },
    liberar() { void pedir({op: 'liberar'}); },
  };
}
// Mesma troca no lugar que o aparelho faz (zimageNativo.arquivosRope), aqui com node:fs.
const io: ArquivosRope = {
  async ler(p, d, k) { const fd = openSync(join(pasta, p + '.tflite'), 'r'), b = Buffer.alloc(k); readSync(fd, b, 0, k, d); closeSync(fd); return new Uint8Array(b.buffer, b.byteOffset, k); },
  async gravar(p, d, x) { const fd = openSync(join(pasta, p + '.tflite'), 'r+'); writeSync(fd, x, 0, x.length, d); closeSync(fd); },
  async lerCopia(p) { const f = join(pasta, 'rope-original-' + p + '.bin'); return existsSync(f) ? new Uint8Array(readFileSync(f)) : null; },
  async gravarCopia(p, x) { writeFileSync(join(pasta, 'rope-original-' + p + '.bin'), x); },
};
const motor: Motor = {
  carregar: nome => abrir(nome, join(pasta, nome + '.tflite')),
  async lerPalavras(ids) {
    const esc = new Float32Array(readFileSync(join(pasta, 'embed_scale.bin')).buffer.slice(0)), fd = openSync(join(pasta, 'embed_i8.bin'), 'r');
    const lin = new Int8Array(ids.length * 2560), e = new Float32Array(ids.length);
    ids.forEach((id, i) => { const b = Buffer.alloc(2560); readSync(fd, b, 0, 2560, id * 2560); lin.set(new Int8Array(b.buffer, b.byteOffset, 2560), i * 2560); e[i] = esc[id]; });
    closeSync(fd);
    return {linhas: lin, escalas: e};
  },
  async prepararGrade(c, f) { await prepararModo(io, f, c); if (f === 400) await prepararGrade(io, c); },
};
const tok = new TokenizadorQwen(readFileSync(join(pasta, 'vocab.json'), 'utf8'), readFileSync(join(pasta, 'merges.txt'), 'utf8'));
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const rel: any = {runtime: 'TensorFlow Lite 2.17.1 (model_content, entradas por índice) + onnxruntime-node (tradutor)', codigoDoApp: {}, imagens: []};
for (const f of readdirSync('ci/app')) rel.codigoDoApp[f] = sha(readFileSync(join('ci/app', f)));

// tradutor (mesmo código do app), liberado antes de desenhar
const opc = {executionProviders: ['cpu'], graphOptimizationLevel: 'all' as const, intraOpNumThreads: 2};
const cod = await ort.InferenceSession.create(join(pastaTr, 'encoder_model_quantized.onnx'), opc);
const dec = await ort.InferenceSession.create(join(pastaTr, 'decoder_model_quantized.onnx'), opc);
const tr: Tradutor = {ort: ort as any, codificador: cod as any, decodificador: dec as any, tok: new TokenizadorMarian(new Uint8Array(readFileSync(join(pastaTr, 'source.spm'))), readFileSync(join(pastaTr, 'vocab.json'), 'utf8'))};
const textos = {
  loiraPt: 'Mulher de 30 anos com aparência de 28, europeia, cabelos loiros, olhos azuis, pele com microporos visíveis, sentada num sofá azul, vestindo camiseta branca e calça da Loro Piana e scarpin, com as duas mãos apoiadas no sofá, sorrindo com dentes brancos estilo Hollywood, câmera grande angular, fotografia realista de fotógrafo profissional.',
  loiraEn: 'Professional photograph, wide-angle lens, a 30-year-old European woman who looks 28, blonde hair, blue eyes, realistic skin with visible micropores, sitting on a blue sofa, wearing a white Loro Piana t-shirt and matching Loro Piana trousers, pumps, both hands resting on the sofa, smiling with bright white Hollywood teeth, natural light, photorealistic.',
  croissant: 'uma xícara de café sobre uma mesa de madeira com um croissant ao lado',
  farol: 'um farol azul no litoral ao entardecer',
  cafe: 'uma xícara de café sobre uma mesa de madeira',
  editar: 'uma xícara vermelha com café sobre uma mesa de madeira',
  mulher: 'uma mulher de vestido verde segurando uma xícara de café numa sala de estar clara com um sofá bege, janelas grandes',
  referencia: 'uma xícara de chá sobre uma mesa de madeira',
};
const ingles: Record<string, string> = {};
for (const [k, t] of Object.entries(textos)) { const r = await prepararPedido(t, tr); ingles[k] = r.pedidoIngles; rel[k + 'Traducao'] = r; console.log(k, r); }
await cod.release(); await dec.release();

type Img = {id: string; grade: Grade; fonte: {largura: number; altura: number; rgb: Uint8Array}; final: {largura: number; altura: number; rgb: Uint8Array}};
const guardar = (id: string, x: {largura: number; altura: number; rgb: Uint8Array}) => { const png = codificarPng(x.largura, x.altura, x.rgb); writeFileSync(join(saida, id + '.png'), png); return sha(png); };

// Igual a IlustrarTela.criar: grade da proporção, partida (quando há) no tamanho da grade, gerar, ajustar.
async function criar(id: string, texto: string, estilo: string, proporcao: string, semente: number, partida?: {img: ReturnType<typeof rgbParaImagem>; forca: number}, fichas = FICHAS_GRANDE): Promise<Img> {
  const g = gradePara(proporcao, fichas), t0 = Date.now();
  const lat = partida ? await codificarImagem(motor, paraReferencia(partida.img, g.largura, g.altura), g) : undefined;
  const r = await gerar(motor, tok, {texto: montarPedido(texto, estilo), passos: 4, semente, partida: lat, forca: partida?.forca, grade: g}, e => { if (e.fase !== 'passo' || e.parte === 'cond') console.log(id, e.fase, e.parte, e.passo ?? ''); });
  const fonte = ajustar(r.rgb, {...g, final: {largura: g.largura, altura: g.altura, x: 0, y: 0}}), final = ajustar(r.rgb, g);
  const info = {id, proporcao, estilo, semente, pedido: montarPedido(texto, estilo), grade: {colunas: g.colunas, linhas: g.linhas}, fonte: [fonte.largura, fonte.altura], final: [final.largura, final.altura],
    forca: partida?.forca ?? null, segundos: (Date.now() - t0) / 1000, shaFonte: guardar(id + '-grade', fonte), shaFinal: guardar(id, final)};
  rel.imagens.push(info); console.log(info);
  writeFileSync(join(saida, 'relatorio.json'), JSON.stringify(rel, null, 1));
  return {id, grade: g, fonte, final};
}

if (process.env.ROTEIRO === 'qwen') {
  const q = JSON.parse(readFileSync('qwen/qwen.json', 'utf8'));
  rel.qwenLoira = q.casos[0].en;
  await criar('31-loira-pt-qwen-9x16', q.casos[0].en, 'Realista', '9:16', 7);
  await criar('32-loira-en-enquadramento-9x16', ingles.loiraEn, 'Realista', '9:16', 7);
  await criar('33-mulher-curto-enquadramento-9x16', ingles.mulher, 'Realista', '9:16', 0);
  const cafe = await criar('02-cafe-16x9', ingles.cafe, 'Realista', '16:9', 2);
  const base = {img: rgbParaImagem(cafe.fonte.rgb, cafe.fonte.largura, cafe.fonte.altura)};
  await criar('34-cafe-editar-croissant-forca90', ingles.croissant, 'Realista', '16:9', 2, {...base, forca: 0.9});
  for (const f of [0.75, 0.85]) {
    const g = gradePara('9:16', FICHAS_GRANDE), t0 = Date.now();
    const lat = await codificarImagem(motor, suavizarReferencia(paraReferencia(base.img, g.largura, g.altura), g.largura, g.altura), g);
    const r = await gerar(motor, tok, {texto: montarPedido(ingles.referencia, 'Aquarela'), passos: 4, semente: 4, partida: lat, forca: f, grade: g});
    const id = '35-cha-referencia-suavizada-aquarela-forca' + Math.round(f * 100);
    rel.imagens.push({id, forca: f, segundos: (Date.now() - t0) / 1000, shaFinal: guardar(id, ajustar(r.rgb, g))});
  }
} else if (process.env.ROTEIRO === 'correcao') {
  await criar('21-loira-pt-app-glossario-corrigido-9x16', ingles.loiraPt, 'Realista', '9:16', 7);
  const cafe = await criar('02-cafe-16x9', ingles.cafe, 'Realista', '16:9', 2);
  const base = {img: rgbParaImagem(cafe.fonte.rgb, cafe.fonte.largura, cafe.fonte.altura)};
  await criar('22-cafe-editar-vermelha-forca-padrao', ingles.editar, 'Realista', '16:9', 2, {...base, forca: FORCA.editar});
  await criar('23-cha-referencia-aquarela-forca97', ingles.referencia, 'Aquarela', '9:16', 4, {...base, forca: 0.97});
} else if (process.env.ROTEIRO === 'realismo') {
  // Realismo pelo caminho do app: pedido da proprietária em português (tradutor do app + glossário) x inglês direto,
  // pedido curto com o complemento fotográfico novo do estilo Realista; e Editar/Referência com forças maiores.
  await criar('11-loira-pt-app-9x16', ingles.loiraPt, 'Realista', '9:16', 7);
  await criar('12-loira-en-direto-9x16', ingles.loiraEn, 'Realista', '9:16', 7);
  await criar('13-mulher-curto-realista-novo-9x16', ingles.mulher, 'Realista', '9:16', 0);
  const cafe = await criar('02-cafe-16x9', ingles.cafe, 'Realista', '16:9', 2);
  const base = {img: rgbParaImagem(cafe.fonte.rgb, cafe.fonte.largura, cafe.fonte.altura)};
  for (const f of [0.9, 0.95]) await criar('04-cafe-editar-vermelha-forca' + Math.round(f * 100), ingles.editar, 'Realista', '16:9', 2, {...base, forca: f});
  await criar('04-cafe-editar-croissant-forca70', ingles.croissant, 'Realista', '16:9', 2, {...base, forca: 0.7});
  await criar('05-cha-referencia-aquarela-forca90', ingles.referencia, 'Aquarela', '9:16', 4, {...base, forca: 0.9});
} else {
const farol = await criar('01-farol-9x16', ingles.farol, 'Realista', '9:16', 1);
const cafe = await criar('02-cafe-16x9', ingles.cafe, 'Realista', '16:9', 2);
// Variar: mesma descrição e proporção, outra semente, partindo da imagem (FORCA.variar)
await criar('03-farol-9x16-variar', ingles.farol, 'Realista', '9:16', 3, {img: rgbParaImagem(farol.fonte.rgb, farol.fonte.largura, farol.fonte.altura), forca: FORCA.variar});
// Editar: texto novo, partindo da própria imagem (FORCA.editar e um valor mais forte, para comparar)
for (const f of [FORCA.editar, 0.7, 0.8]) await criar('04-cafe-16x9-editar-vermelha-forca' + Math.round(f * 100), ingles.editar, 'Realista', '16:9', 2, {img: rgbParaImagem(cafe.fonte.rgb, cafe.fonte.largura, cafe.fonte.altura), forca: f});
// Imagem de referência (a foto 16:9 do café) para um pedido novo em 9:16 e outro estilo (FORCA.referencia)
await criar('05-cha-9x16-com-referencia-aquarela', ingles.referencia, 'Aquarela', '9:16', 4, {img: rgbParaImagem(cafe.fonte.rgb, cafe.fonte.largura, cafe.fonte.altura), forca: FORCA.referencia});
// Aprimorar (igual IlustrarTela.aprimorar): Real-ESRGAN x4 na imagem inteira da grade e o mesmo ajuste final x4
{
  const parte = await abrir('esrgan', esrgan), t0 = Date.now();
  const g = await ampliar(rgbParaFloat(farol.fonte.rgb), farol.fonte.largura, farol.fonte.altura, {async rodar(b) { return (await parte.rodar([b]))[0]; }});
  parte.liberar();
  const f = farol.grade.final, c = recortarRegiao(g.rgb, g.largura, {x: f.x * 4, y: f.y * 4, largura: f.largura * 4, altura: f.altura * 4});
  rel.aprimorar = {de: '01-farol-9x16', px: [c.largura, c.altura], segundos: (Date.now() - t0) / 1000, sha: guardar('06-farol-9x16-aprimorar-x4', c)};
  console.log(rel.aprimorar);
}
// Mesmo pedido do teste de qualidade, em português pelo tradutor do app; e o modo rápido (400 fichas) depois do nítido
await criar('07-mulher-vestido-verde-9x16', ingles.mulher, 'Realista', '9:16', 0);
await criar('08-farol-9x16-modo-rapido', ingles.farol, 'Realista', '9:16', 1, undefined, 400);
}
// Volta das tabelas ao original exato: o SHA-256 das 7 partes tem de conferir com o manifesto
await prepararModo(io, 400, 20); await prepararGrade(io, 20);
const man = JSON.parse(readFileSync('ci/manifesto.json', 'utf8'));
rel.restauradoIgualAoBaixado = Object.fromEntries(['cond', 'x0', 's0', 's1', 's2', 's3', 's4', 's5', 'final'].map(p => [p, sha(readFileSync(join(pasta, p + '.tflite')).subarray(0, man.arquivos.find((a: any) => a.nome === p + '.tflite').bytes)) === man.arquivos.find((a: any) => a.nome === p + '.tflite').sha256]));
rel.memoria = await pedir({op: 'pico'});
writeFileSync(join(saida, 'relatorio.json'), JSON.stringify(rel, null, 1));
console.log(rel.restauradoIgualAoBaixado, rel.memoria);
srv.stdin!.end();
process.exit(Object.values(rel.restauradoIgualAoBaixado).every(Boolean) ? 0 : 1);
