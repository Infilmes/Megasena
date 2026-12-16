// Roda o caminho TypeScript do app (zimagePipeline.ts) contra o TF Lite 2.17 (servidor.py),
// com entradas na ordem de índice do arquivo, como o react-native-fast-tflite no iPhone.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {closeSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {TokenizadorQwen} from './zimageTokenizer.ts';
import {gerar, codificarImagem, montarPedido, recortar, paraFloat, type Motor, type Parte} from './zimagePipeline.ts';
import {codificarPng, lerPng} from './zimageArquivos.ts';

const pasta = process.argv[2], saida = process.argv[3], py = process.argv[4];
mkdirSync(saida, {recursive: true});
const srv = spawn(py, ['zimage/servidor.py'], {stdio: ['pipe', 'pipe', 'inherit']});
const linhas = createInterface({input: srv.stdout!});
const fila: ((v: any) => void)[] = [];
linhas.on('line', l => fila.shift()!(JSON.parse(l)));
const pedir = (p: object) => new Promise<any>(r => { fila.push(r); srv.stdin!.write(JSON.stringify(p) + '\n'); }).then(r => { if (r.erro) throw Error(r.erro); return r; });
let n = 0; const tempos: Record<string, number> = {};
const motor: Motor = {
  async carregar(nome) {
    const r = await pedir({op: 'carregar', nome, arquivo: join(pasta, nome + '.tflite')});
    for (const t of [...r.entradas, ...r.saidas]) if (t.tipo !== 'float32') throw Error(nome + ' usa ' + t.tipo);
    const parte: Parte = {
      entradas: r.entradas.map((t: any) => ({nome: t.nome, forma: t.forma})),
      saidas: r.saidas.map((t: any) => ({nome: t.nome, forma: t.forma})),
      async rodar(v) {
        const arqs = v.map((x, i) => { const a = `/tmp/zin-${n}-${i}.bin`; writeFileSync(a, Buffer.from(x.buffer, x.byteOffset, x.byteLength)); return a; });
        const o = await pedir({op: 'rodar', entradas: arqs, saida: `/tmp/zout-${n++}`});
        tempos[nome] = (tempos[nome] ?? 0) + o.segundos;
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
const relatorio: any = {runtime: 'TensorFlow Lite 2.17.1 (tf.lite.Interpreter, model_content, 4 threads), entradas por índice', amostras: []};
const salvar = (nome: string, rgb: Float32Array, prop = '1:1') => { const r = recortar(rgb, 320, prop); const png = codificarPng(r.largura, r.altura, r.rgb); writeFileSync(join(saida, nome + '.png'), png); return png; };

// 1) equivalência com o run.py original (mesmo ruído)
try {
  const ruido = readFileSync('saida/ruido-ref.bin'), ref = readFileSync('saida/referencia-runpy.rgb.bin');
  const r = await gerar(motor, tok, {texto: 'A lighthouse on a cliff at sunset, oil painting', passos: 4, ruidoInicial: new Float32Array(ruido.buffer.slice(ruido.byteOffset, ruido.byteOffset + ruido.byteLength))});
  const a = new Float32Array(ref.buffer.slice(ref.byteOffset, ref.byteOffset + ref.byteLength));
  let mse = 0, max = 0; for (let i = 0; i < a.length; i++) { const d = Math.min(1, Math.max(0, r.rgb[i])) - Math.min(1, Math.max(0, a[i])); mse += d * d; max = Math.max(max, Math.abs(d)); }
  mse /= a.length;
  relatorio.equivalencia = {psnr: 10 * Math.log10(1 / Math.max(mse, 1e-12)), difMax: max, segundos: r.segundos};
  salvar('00-equivalencia-ts-tflite217', r.rgb);
  console.log('equivalência', relatorio.equivalencia);
} catch (e) { relatorio.equivalencia = {erro: String(e)}; console.log('equivalência falhou', e); }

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
const feitos: Record<string, Float32Array> = {};
for (const p of pedidos) {
  try {
    const texto = montarPedido(p.texto, p.estilo), r = await gerar(motor, tok, {texto, passos: 4, semente: p.semente});
    feitos[p.id] = r.rgb; salvar(p.id, r.rgb);
    relatorio.amostras.push({...p, pedidoFinal: texto, passos: 4, segundos: r.segundos, fichas: r.fichasUsadas, cortadas: r.cortadas});
    console.log(p.id, r.segundos);
  } catch (e) { relatorio.amostras.push({...p, erro: String(e)}); console.log(p.id, 'falhou', e); }
}
const extra = async (id: string, f: () => Promise<{rgb: Float32Array; segundos: number}>, info: object, prop = '1:1') => {
  try { const r = await f(); salvar(id, r.rgb, prop); relatorio.amostras.push({id, ...info, segundos: r.segundos, proporcao: prop}); console.log(id, r.segundos); }
  catch (e) { relatorio.amostras.push({id, ...info, erro: String(e)}); console.log(id, 'falhou', e); }
};
const raposa = montarPedido(pedidos[5].texto, 'Realista');
await extra('09-variar-raposa', () => gerar(motor, tok, {texto: raposa, passos: 4, semente: 40}), {acao: 'Variar', base: '06', semente: 40});
await extra('10-editar-raposa-artica', async () => {
  const png = readFileSync(join(saida, '06-raposa-realista.png')), img = lerPng(new Uint8Array(png));
  const lat = await codificarImagem(motor, paraFloat(img.rgb));
  return gerar(motor, tok, {texto: montarPedido('Uma raposa-ártica branca sentada na neve na beira de uma floresta de pinheiros, luz suave da manhã', 'Realista'), passos: 4, semente: 4, partida: lat, forca: 0.7});
}, {acao: 'Editar', base: '06', forca: 0.7});
await extra('11-aprimorar-farol-8-passos', () => gerar(motor, tok, {texto: montarPedido(pedidos[4].texto, 'Aquarela'), passos: 8, semente: 3}), {acao: 'Aprimorar', base: '05', passos: 8});
if (feitos['01-marionete-realista']) { salvar('12-marionete-recorte-9x16', feitos['01-marionete-realista'], '9:16'); relatorio.amostras.push({id: '12-marionete-recorte-9x16', acao: 'Proporção 9:16 (recorte central de 01)'}); }
relatorio.memoria = await pedir({op: 'pico'});
relatorio.tempoPorParte = tempos;
writeFileSync(join(saida, 'relatorio.json'), JSON.stringify(relatorio, null, 1));
srv.stdin!.end();
console.log(JSON.stringify(relatorio.memoria));
