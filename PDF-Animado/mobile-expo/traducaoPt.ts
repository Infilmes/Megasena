import {GLOSSARIO_PRANCHAS} from './tiposDeMaoERosto.ts';
import {COMANDOS_IMAGEM, semMovimento} from './comandosCamera.ts';
// Ilustrar em português: o motor de imagens (Z-Image Turbo) entende bem inglês e mal português.
// Antes de desenhar, o pedido da pessoa é traduzido NO PRÓPRIO APARELHO por um tradutor pequeno de licença livre
// (Helsinki-NLP opus-mt-ROMANCE-en, Marian, Apache-2.0; arquivos ONNX INT8 de Xenova/opus-mt-ROMANCE-en,
// cópia fixa em EuMauricio80/pdfanimado-opus-mt-romance-en-onnx). Um dicionário de termos e estilos frequentes
// reforça o resultado: se um termo importante do pedido não aparecer na tradução, ele é acrescentado em inglês.
// A pessoa só vê o próprio texto em português; o inglês fica só por dentro.
// Esta parte é TypeScript puro: o ONNX Runtime entra injetado (onnxruntime-react-native no celular,
// onnxruntime-node no teste do computador), então o mesmo código roda nos dois.

// ---------------- tokenizador (SentencePiece Unigram do source.spm + vocab.json do Marian) ----------------
// As peças e notas vêm do source.spm (o mesmo arquivo que o MarianTokenizer usa); a ficha de cada peça vem do vocab.json.
// (O tokenizer.json da conversão ONNX mistura peças do lado inglês e divide algumas palavras de outro jeito:
//  no run 49842059029 "beira" virou "beret" e "neon" virou "renegrin"; por isso não é usado.)
export const FIM = 0, DESCONHECIDA = 1, VAZIA = 65000;
const MARCA = '\u2581';

/** Lê as peças de um arquivo .spm (protobuf ModelProto: campo 1 = SentencePiece {1 peça, 2 nota, 3 tipo}). */
export function lerSpm(b: Uint8Array) {
  const pecas: {peca: string; nota: number; tipo: number}[] = [];
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), dec = new TextDecoder();
  const varint = (o: {i: number}) => { let r = 0, m = 1, x: number; do { x = b[o.i++]; r += (x & 127) * m; m *= 128; } while (x & 128); return r; };
  const pular = (o: {i: number}, wt: number) => { if (wt === 0) varint(o); else if (wt === 1) o.i += 8; else if (wt === 5) o.i += 4; else if (wt === 2) { const n = varint(o); o.i += n; } else throw Error('source.spm inválido.'); };
  const o = {i: 0};
  while (o.i < b.length) {
    const chave = varint(o), campo = Math.floor(chave / 8), wt = chave & 7;
    if (campo === 1 && wt === 2) {
      const fim = varint(o) + o.i, p = {peca: '', nota: 0, tipo: 1}, q = {i: o.i};
      while (q.i < fim) {
        const k = varint(q), f = Math.floor(k / 8), w = k & 7;
        if (f === 1 && w === 2) { const n = varint(q); p.peca = dec.decode(b.subarray(q.i, q.i + n)); q.i += n; }
        else if (f === 2 && w === 5) { p.nota = dv.getFloat32(q.i, true); q.i += 4; }
        else if (f === 3 && w === 0) p.tipo = varint(q);
        else pular(q, w);
      }
      pecas.push(p); o.i = fim;
    } else pular(o, wt);
  }
  if (!pecas.length) throw Error('source.spm sem peças.');
  return pecas;
}

export class TokenizadorMarian {
  private notas = new Map<string, number>();
  private ids = new Map<string, number>();
  private pecas: string[] = [];
  private maior = 1;
  private piorNota = 0;
  constructor(spm: Uint8Array, vocabJson: string) {
    for (const p of lerSpm(spm)) if (p.tipo === 1 || p.tipo === 4) { this.notas.set(p.peca, p.nota); this.maior = Math.max(this.maior, [...p.peca].length); this.piorNota = Math.min(this.piorNota, p.nota); }
    const v = JSON.parse(vocabJson) as Record<string, number>;
    for (const [p, i] of Object.entries(v)) { this.ids.set(p, i); this.pecas[i] = p; }
    if (this.ids.get('</s>') !== FIM || this.ids.get('<unk>') !== DESCONHECIDA) throw Error('vocab.json do tradutor inesperado.');
  }
  get tamanho() { return this.pecas.length; }
  /** Fichas de um texto, terminando com </s> (como o MarianTokenizer). */
  codificar(texto: string): number[] {
    const limpo = texto.normalize('NFKC').replace(/\s+/g, ' ').trim();
    const ids: number[] = [];
    if (limpo) for (const palavra of limpo.split(' ')) ids.push(...this.palavra(MARCA + palavra));
    ids.push(FIM);
    return ids;
  }
  /** Melhor divisão da palavra em peças (Viterbi pelas notas do Unigram, como o SentencePiece). */
  private palavra(p: string): number[] {
    const c = [...p], n = c.length, melhor = new Array<number>(n + 1).fill(-Infinity), de = new Array<number>(n + 1).fill(-1), qual: (string | null)[] = new Array(n + 1).fill(null);
    melhor[0] = 0;
    const multa = this.piorNota - 10;
    for (let i = 0; i < n; i++) {
      if (melhor[i] === -Infinity) continue;
      let achouUm = false;
      for (let k = 1; k <= Math.min(this.maior, n - i); k++) {
        const peca = c.slice(i, i + k).join(''), nota = this.notas.get(peca);
        if (nota === undefined) continue;
        if (k === 1) achouUm = true;
        const v = melhor[i] + nota;
        if (v > melhor[i + k]) { melhor[i + k] = v; de[i + k] = i; qual[i + k] = peca; }
      }
      if (!achouUm) { const v = melhor[i] + multa; if (v > melhor[i + 1]) { melhor[i + 1] = v; de[i + 1] = i; qual[i + 1] = null; } }
    }
    const out: number[] = [];
    for (let j = n; j > 0; j = de[j]) { const q = qual[j]; out.push(q === null ? DESCONHECIDA : this.ids.get(q) ?? DESCONHECIDA); }
    out.reverse();
    return out.filter((id, i) => !(id === DESCONHECIDA && out[i - 1] === DESCONHECIDA));
  }
  /** Fichas -> texto em inglês (decodificador Metaspace). */
  decodificar(ids: number[]) {
    return ids.filter(i => i !== FIM && i !== VAZIA && i !== DESCONHECIDA).map(i => this.pecas[i] ?? '').join('')
      .replace(new RegExp(MARCA, 'g'), ' ').replace(/\s+/g, ' ').trim();
  }
}

// ---------------- ONNX Runtime injetado ----------------
export type TensorOrt = {data: unknown; dims: readonly number[]};
export type SessaoOrt = {inputNames: readonly string[]; outputNames: readonly string[]; run(feeds: Record<string, unknown>): Promise<Record<string, TensorOrt>>; release?: () => Promise<void> | void};
export type Ort = {Tensor: new (tipo: string, dados: unknown, dims: number[]) => unknown};
export type Tradutor = {ort: Ort; codificador: SessaoOrt; decodificador: SessaoOrt; tok: TokenizadorMarian};

const i64 = (ort: Ort, v: number[], dims: number[]) => new ort.Tensor('int64', BigInt64Array.from(v.map(x => BigInt(x))), dims);
const achar = (nomes: readonly string[], ...quer: string[]) => { for (const q of quer) { const n = nomes.find(x => x === q) ?? nomes.find(x => x.includes(q)); if (n) return n; } throw Error('Entrada do tradutor não encontrada: ' + quer.join('/')); };

/** Traduz uma frase (já em pedaços curtos) com busca em feixe; sem cache (decoder_model). */
export async function traduzirFrase(t: Tradutor, frase: string, feixe = 4): Promise<string> {
  const ids = t.tok.codificar(frase);
  if (ids.length <= 1) return '';
  const fonte = ids.slice(0, 256), S = fonte.length;
  const ent = t.codificador.inputNames;
  const enc = await t.codificador.run({[achar(ent, 'input_ids')]: i64(t.ort, fonte, [1, S]), [achar(ent, 'attention_mask')]: i64(t.ort, new Array(S).fill(1), [1, S])});
  const oculto = enc[t.codificador.outputNames[0]];
  const H = Number(oculto.dims[2]), base = oculto.data as Float32Array;
  const dn = t.decodificador.inputNames, nIds = achar(dn, 'input_ids'), nMask = achar(dn, 'encoder_attention_mask'), nOculto = achar(dn, 'encoder_hidden_states');
  const maximo = Math.min(160, Math.round(S * 2) + 10);
  type Raio = {ids: number[]; nota: number};
  let vivos: Raio[] = [{ids: [VAZIA], nota: 0}];
  const prontos: Raio[] = [];
  const pena = (r: Raio) => r.nota / Math.max(1, r.ids.length - 1);
  const cacheOculto = new Map<number, unknown>();
  const oc = (B: number) => {
    if (!cacheOculto.has(B)) { const d = new Float32Array(B * S * H); for (let b = 0; b < B; b++) d.set(base.subarray(0, S * H), b * S * H); cacheOculto.set(B, new t.ort.Tensor('float32', d, [B, S, H])); }
    return cacheOculto.get(B);
  };
  for (let passo = 1; passo <= maximo && vivos.length; passo++) {
    const B = vivos.length, T = vivos[0].ids.length;
    const out = await t.decodificador.run({
      [nIds]: i64(t.ort, vivos.flatMap(r => r.ids), [B, T]),
      [nMask]: i64(t.ort, new Array(B * S).fill(1), [B, S]),
      [nOculto]: oc(B),
    });
    const logits = out[t.decodificador.outputNames[0]], V = Number(logits.dims[2]), L = logits.data as Float32Array;
    const candidatos: Raio[] = [];
    for (let b = 0; b < B; b++) {
      const o = (b * T + (T - 1)) * V;
      let mx = -Infinity; for (let v = 0; v < V; v++) if (v !== VAZIA && L[o + v] > mx) mx = L[o + v];
      let soma = 0; for (let v = 0; v < V; v++) if (v !== VAZIA) soma += Math.exp(L[o + v] - mx);
      const lz = mx + Math.log(soma);
      const top: {v: number; p: number}[] = [];
      for (let v = 0; v < V; v++) {
        if (v === VAZIA || v === DESCONHECIDA) continue;
        const p = L[o + v] - lz;
        if (top.length < feixe * 2) { top.push({v, p}); top.sort((a, c) => c.p - a.p); }
        else if (p > top[top.length - 1].p) { top[top.length - 1] = {v, p}; top.sort((a, c) => c.p - a.p); }
      }
      for (const {v, p} of top) candidatos.push({ids: [...vivos[b].ids, v], nota: vivos[b].nota + p});
    }
    candidatos.sort((a, c) => c.nota - a.nota);
    vivos = [];
    for (const c of candidatos) {
      if (c.ids[c.ids.length - 1] === FIM || passo === maximo) prontos.push(c); else vivos.push(c);
      if (vivos.length === feixe) break;
    }
    if (prontos.length >= feixe) break;
  }
  const todos = [...prontos, ...vivos].sort((a, c) => pena(c) - pena(a));
  return t.tok.decodificar(todos[0].ids.slice(1));
}

/** Divide o pedido em frases curtas (o tradutor acerta mais assim). */
export function frases(texto: string) {
  return texto.replace(/[ \t]+/g, ' ').split(/(?<=[.!?;])\s+|\s*[\n]+\s*/).map(s => s.trim()).filter(Boolean);
}

export async function traduzir(t: Tradutor, texto: string) {
  const partes: string[] = [];
  for (const f of frases(texto)) { const r = await traduzirFrase(t, f); if (r) partes.push(r.replace(/[.;]+$/, '')); }
  return partes.join('. ');
}

// ---------------- dicionário de reforço ----------------
/** Termos e estilos frequentes em pedidos de ilustração. Chave em português (sem acento), valor em inglês. */
export const DICIONARIO: [string, string][] = [
  // pessoas e figuras
  ['marionete', 'puppet'], ['fantoche', 'puppet'], ['boneco', 'doll'], ['fios', 'strings'], ['mao gigante', 'giant hand'], ['mao', 'hand'],
  ['homem', 'man'], ['mulher', 'woman'], ['menino', 'boy'], ['menina', 'girl'], ['crianca', 'child'], ['idoso', 'elderly man'], ['idosa', 'elderly woman'],
  ['bebe', 'baby'], ['casal', 'couple'], ['familia', 'family'], ['rei', 'king'], ['rainha', 'queen'], ['princesa', 'princess'], ['principe', 'prince'],
  ['bruxa', 'witch'], ['mago', 'wizard'], ['anjo', 'angel'], ['fada', 'fairy'], ['sereia', 'mermaid'], ['robo', 'robot'], ['astronauta', 'astronaut'],
  ['palhaco', 'clown'], ['cavaleiro', 'knight'], ['pirata', 'pirate'], ['soldado', 'soldier'], ['medico', 'doctor'], ['professora', 'teacher'],
  ['bailarina', 'ballerina'], ['sombra', 'shadow'], ['silhueta', 'silhouette'], ['rosto', 'face'], ['olhos', 'eyes'], ['cabelo', 'hair'],
  // animais
  ['raposa-vermelha', 'red fox'], ['raposa-artica', 'arctic fox'], ['raposa', 'fox'], ['lobo', 'wolf'], ['urso', 'bear'], ['leao', 'lion'], ['tigre', 'tiger'],
  ['gato', 'cat'], ['cachorro', 'dog'], ['cao', 'dog'], ['cavalo', 'horse'], ['passaro', 'bird'], ['coruja', 'owl'], ['aguia', 'eagle'], ['corvo', 'raven'],
  ['borboleta', 'butterfly'], ['peixe', 'fish'], ['baleia', 'whale'], ['golfinho', 'dolphin'], ['tartaruga', 'turtle'], ['cobra', 'snake'], ['dragao', 'dragon'],
  ['unicornio', 'unicorn'], ['elefante', 'elephant'], ['macaco', 'monkey'], ['coelho', 'rabbit'], ['cervo', 'deer'], ['beija-flor', 'hummingbird'], ['onca', 'jaguar'],
  ['arara', 'macaw'], ['tucano', 'toucan'], ['papagaio', 'parrot'],
  // lugares e paisagens
  ['palco de teatro', 'theater stage'], ['palco', 'stage'], ['teatro', 'theater'], ['farol', 'lighthouse'], ['penhasco', 'cliff'], ['falesia', 'cliff'],
  ['praia', 'beach'], ['mar', 'sea'], ['oceano', 'ocean'], ['ondas', 'waves'], ['rio', 'river'], ['lago', 'lake'], ['cachoeira', 'waterfall'],
  ['montanha', 'mountain'], ['floresta de pinheiros', 'pine forest'], ['pinheiros', 'pine trees'], ['floresta', 'forest'], ['selva', 'jungle'], ['deserto', 'desert'],
  ['neve', 'snow'], ['gelo', 'ice'], ['campo', 'field'], ['jardim', 'garden'], ['cidade futurista', 'futuristic city'], ['cidade', 'city'], ['rua molhada', 'wet street'],
  ['rua', 'street'], ['vila', 'village'], ['castelo', 'castle'], ['igreja', 'church'], ['ponte', 'bridge'], ['casa', 'house'], ['quarto', 'bedroom'], ['cozinha', 'kitchen'],
  ['biblioteca', 'library'], ['escola', 'school'], ['ruinas', 'ruins'], ['caverna', 'cave'], ['ilha', 'island'], ['espaco sideral', 'outer space'], ['planeta', 'planet'],
  ['favela', 'favela'], ['sertao', 'Brazilian backlands'],
  // objetos
  ['livro aberto', 'open book'], ['livros', 'books'], ['livro', 'book'], ['vela', 'candle'], ['velas', 'candles'], ['lampiao', 'lantern'], ['lanterna', 'lantern'],
  ['espelho', 'mirror'], ['relogio', 'clock'], ['chave', 'key'], ['porta', 'door'], ['janela', 'window'], ['mesa', 'table'], ['cadeira', 'chair'], ['carro', 'car'],
  ['bicicleta', 'bicycle'], ['barco', 'boat'], ['navio', 'ship'], ['aviao', 'airplane'], ['trem', 'train'], ['coroa', 'crown'], ['espada', 'sword'], ['mascara', 'mask'],
  ['guarda-chuva', 'umbrella'], ['balao', 'balloon'], ['flores', 'flowers'], ['flor', 'flower'], ['arvore', 'tree'], ['coracao', 'heart'],
  // comida e bebida (pratos brasileiros com descrição, para o motor saber o que desenhar)
  ['feijoada', 'feijoada, Brazilian black bean stew with pork'], ['pao de queijo', 'Brazilian cheese bread balls'], ['brigadeiro', 'brigadeiro chocolate truffles'],
  ['coxinha', 'coxinha, Brazilian chicken croquette'], ['acai', 'acai bowl'], ['tapioca', 'tapioca crepe'], ['pastel', 'Brazilian fried pastry'], ['farofa', 'farofa'],
  ['churrasco', 'barbecue'], ['moqueca', 'moqueca fish stew'], ['macarrao', 'pasta noodles'], ['espaguete', 'spaghetti'], ['lasanha', 'lasagna'], ['pizza', 'pizza'],
  ['hamburguer', 'hamburger'], ['sanduiche', 'sandwich'], ['bolo de chocolate', 'chocolate cake'], ['bolo', 'cake'], ['torta', 'pie'], ['sorvete', 'ice cream'],
  ['chocolate', 'chocolate'], ['morango', 'strawberry'], ['banana', 'banana'], ['maca', 'apple'], ['uva', 'grapes'], ['abacaxi', 'pineapple'], ['melancia', 'watermelon'],
  ['limao', 'lemon'], ['manga', 'mango'], ['coco', 'coconut'], ['pao', 'bread'], ['queijo', 'cheese'], ['ovo', 'egg'], ['arroz', 'rice'],
  ['feijao', 'beans'], ['carne', 'meat'], ['frango', 'chicken'], ['salada', 'salad'], ['sopa', 'soup'], ['cafe', 'coffee'], ['cha', 'tea'], ['suco', 'juice'], ['leite', 'milk'],
  ['vinho', 'wine'], ['cerveja', 'beer'], ['agua', 'water'], ['prato', 'plate'], ['tigela', 'bowl'], ['xicara', 'cup'], ['copo', 'glass'], ['garfo', 'fork'], ['panela', 'pot'],
  ['cesta', 'basket'], ['bandeja', 'tray'],
  // casa, objetos do dia a dia e tecnologia
  ['quintal', 'backyard'], ['varanda', 'balcony'], ['sala', 'living room'], ['banheiro', 'bathroom'], ['escada', 'stairs'], ['telhado', 'roof'], ['parede', 'wall'],
  ['sofa', 'sofa'], ['cama', 'bed'], ['tapete', 'rug'], ['madeira', 'wood'], ['pedra', 'stone'], ['vidro', 'glass'], ['metal', 'metal'],
  ['aquario', 'aquarium fish tank'], ['celular', 'smartphone'], ['tela do celular', 'smartphone screen'], ['tela', 'screen'], ['computador', 'computer'], ['televisao', 'television'],
  ['pipa', 'kite'], ['bola', 'ball'], ['brinquedo', 'toy'], ['bicicleta', 'bicycle'], ['moto', 'motorcycle'], ['onibus', 'bus'], ['foguete', 'rocket'], ['nave espacial', 'spaceship'],
  ['oculos', 'glasses'], ['chapeu', 'hat'], ['vestido', 'dress'], ['camisa', 'shirt'], ['sapato', 'shoe'], ['mochila', 'backpack'], ['caneta', 'pen'], ['papel', 'paper'],
  ['carta', 'letter'], ['vaso', 'vase'], ['planta', 'plant'], ['cacto', 'cactus'], ['folhas', 'leaves'], ['grama', 'grass'], ['nuvem', 'cloud'],
  ['arco-iris', 'rainbow'], ['vulcao', 'volcano'], ['estrada', 'road'], ['fazenda', 'farm'], ['mercado', 'market'], ['parque', 'park'], ['hospital', 'hospital'], ['lua cheia', 'full moon'],
  // mais animais
  ['peixe dourado', 'goldfish'], ['vaca', 'cow'], ['porco', 'pig'], ['galinha', 'hen'], ['pato', 'duck'], ['ovelha', 'sheep'], ['cabra', 'goat'], ['girafa', 'giraffe'],
  ['zebra', 'zebra'], ['pinguim', 'penguin'], ['tubarao', 'shark'], ['polvo', 'octopus'], ['caranguejo', 'crab'], ['abelha', 'bee'], ['formiga', 'ant'], ['aranha', 'spider'],
  ['sapo', 'frog'], ['jacare', 'alligator'], ['capivara', 'capybara'], ['bicho-preguica', 'sloth'], ['preguica', 'sloth'], ['flamingo', 'flamingo'], ['pavao', 'peacock'],
  ['filhote', 'puppy'], ['gatinho', 'kitten'], ['cachorrinho', 'puppy'], ['dinossauro', 'dinosaur'],
  // ações e posições comuns
  ['pulando', 'jumping'], ['correndo', 'running'], ['andando', 'walking'], ['nadando', 'swimming'], ['dancando', 'dancing'], ['cantando', 'singing'], ['lendo', 'reading'],
  ['dormindo', 'sleeping'], ['comendo', 'eating'], ['bebendo', 'drinking'], ['brincando', 'playing'], ['sorrindo', 'smiling'], ['chorando', 'crying'], ['sentado', 'sitting'],
  ['sentada', 'sitting'], ['deitado', 'lying down'], ['escorrendo', 'dripping'], ['derretendo', 'melting'], ['caindo', 'falling'], ['saindo', 'coming out'], ['explodindo', 'exploding'],
  ['soltando pipa', 'flying a kite'], ['andando de bicicleta', 'riding a bicycle'], ['de madeira', 'wooden'], ['de vidro', 'glass'], ['de pedra', 'stone'],
  ['dois', 'two'], ['duas', 'two'], ['tres', 'three'], ['quatro', 'four'], ['cinco', 'five'], ['muitos', 'many'], ['muitas', 'many'],
  // luz, tempo e clima
  ['por do sol', 'sunset'], ['nascer do sol', 'sunrise'], ['amanhecer', 'dawn'], ['entardecer', 'dusk'], ['luz da manha', 'morning light'], ['noite', 'night'],
  ['luar', 'moonlight'], ['lua', 'moon'], ['sol', 'sun'], ['estrelas', 'stars'], ['chuva', 'rain'], ['tempestade', 'storm'], ['nevoa', 'mist'], ['neblina', 'fog'],
  ['fumaca', 'smoke'], ['fogo', 'fire'], ['luz de velas', 'candlelight'], ['luzes de neon', 'neon lights'], ['neon', 'neon'], ['reflexo', 'reflection'],
  ['flutuando', 'floating'], ['voando', 'flying'],
  // cores
  ['vermelho', 'red'], ['vermelha', 'red'], ['azul', 'blue'], ['verde', 'green'], ['amarelo', 'yellow'], ['amarela', 'yellow'], ['laranja', 'orange'],
  ['roxo', 'purple'], ['roxa', 'purple'], ['rosa-claro', 'light pink'], ['preto', 'black'], ['preta', 'black'], ['branco', 'white'], ['branca', 'white'],
  ['dourado', 'golden'], ['dourada', 'golden'], ['prateado', 'silver'], ['cinza', 'gray'], ['marrom', 'brown'], ['turquesa', 'turquoise'],
  // estilos e enquadramento
  ['aquarela', 'watercolor'], ['pintura a oleo', 'oil painting'], ['oleo sobre tela', 'oil painting'], ['desenho a lapis', 'pencil drawing'], ['nanquim', 'ink drawing'],
  ['fotografia', 'photograph'], ['fotorrealista', 'photorealistic'], ['realista', 'realistic'], ['cinematografico', 'cinematic'], ['cinematico', 'cinematic'],
  ['ilustracao', 'illustration'], ['arte digital', 'digital art'], ['desenho animado', 'cartoon'], ['anime', 'anime'], ['quadrinhos', 'comic book'],
  ['primeiro plano', 'close-up'], ['close', 'close-up'], ['plano geral', 'wide shot'], ['vista aerea', 'aerial view'], ['de cima', 'top view'],
  ['retrato', 'portrait'], ['paisagem', 'landscape'], ['minimalista', 'minimalist'], ['surreal', 'surreal'], ['sombrio', 'dark moody'], ['magico', 'magical'],
];

export const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Formas de plural da última palavra (cachorro -> cachorros, pao -> paes/paos/poes, animal -> animais, flor -> flores). */
export function plurais(pt: string) {
  const i = pt.lastIndexOf(' '), ini = pt.slice(0, i + 1), w = pt.slice(i + 1), f = new Set([w, w + 's']);
  if (/[rzs]$/.test(w)) f.add(w + 'es');
  if (w.endsWith('ao')) { f.add(w.slice(0, -2) + 'oes'); f.add(w.slice(0, -2) + 'aes'); }
  if (/[aeou]l$/.test(w)) f.add(w.slice(0, -1) + 'is');
  if (w.endsWith('il')) f.add(w.slice(0, -2) + 'is');
  if (w.endsWith('m')) f.add(w.slice(0, -1) + 'ns');
  return [...f].map(x => ini + x);
}
const termoPt = (pt: string) => new RegExp('(^|[^a-z0-9-])(?:' + plurais(pt).sort((a, b) => b.length - a.length).map(escapar).join('|') + ')(?=$|[^a-z0-9-])');

/** Termos do dicionário presentes no pedido em português (o mais longo vence: "raposa-vermelha" antes de "raposa"). */
export function termosDoPedido(textoPt: string) { return lerTermos(textoPt).achados; }
const LIGACOES = new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das', 'e', 'com', 'no', 'na', 'nos', 'nas', 'em', 'num', 'numa', 'ao', 'aos', 'para', 'por', 'sobre', 'sob']);
/** Pedido curto (até 4 palavras) inteiramente coberto pelo dicionário: "farol", "prato de feijoada". */
export function cobertoPeloDicionario(textoPt: string) {
  const {resto, achados} = lerTermos(textoPt);
  const palavras = semAcento(textoPt).match(/[a-z0-9-]+/g) ?? [];
  return achados.length > 0 && palavras.length <= 4 && (resto.match(/[a-z0-9-]+/g) ?? []).every(w => LIGACOES.has(w));
}
function lerTermos(textoPt: string) {
  let t = ' ' + semAcento(textoPt).replace(/\s+/g, ' ') + ' ';
  const achados: {pt: string; en: string; pos: number}[] = [];
  for (const [pt, en] of [...DICIONARIO].sort((a, b) => b[0].length - a[0].length)) {
    const re = termoPt(pt), m = re.exec(t);
    if (m) { achados.push({pt, en, pos: m.index}); t = t.replace(new RegExp(re.source, 'g'), (x: string, a: string) => a + ' '.repeat(x.length - a.length)); }
  }
  return {achados: achados.sort((a, b) => a.pos - b.pos).map(({pt, en}) => ({pt, en})), resto: t};
}

const contem = (en: string, termo: string) => { const e = ' ' + en.toLowerCase().replace(/[^a-z0-9 -]/g, ' ') + ' '; return termo.toLowerCase().replace(/[^a-z0-9 -]/g, ' ').split(/\s+/).filter(Boolean).every(w => new RegExp('(^|[^a-z])' + escapar(w) + '(s|es)?(?=$|[^a-z])').test(e)); };

/** Sinônimos que a tradução pode usar no lugar do termo do dicionário (não reforçar à toa: "duas mãos" -> "both hands"). */
const SINONIMOS: Record<string, string[]> = {two: ['both', 'pair'], photograph: ['photography', 'photo', 'photographer'], photorealistic: ['realistic'], realistic: ['photorealistic']};
/** Reforço: termos do pedido que a tradução deixou de fora entram em inglês no fim. */
export function reforcar(textoPt: string, ingles: string) {
  const faltando = [...new Set(termosDoPedido(textoPt).map(x => x.en).filter(en => !contem(ingles, en) && !(SINONIMOS[en] ?? []).some(s => contem(ingles, s))))];
  return {texto: faltando.length ? ingles.replace(/[.\s]+$/, '') + '. ' + faltando.join(', ') : ingles, faltando};
}

/** Parece inglês? (então não traduz). Conta palavras comuns de cada língua e acentos. */
export function pareceIngles(texto: string) {
  const p = texto.toLowerCase().match(/[a-zà-ú]+/g) ?? [];
  if (!p.length) return false;
  const EN = new Set(['the', 'a', 'an', 'of', 'and', 'with', 'in', 'on', 'at', 'his', 'her', 'is', 'are', 'above', 'him', 'holds', 'from', 'by', 'like']);
  const PT = new Set(['o', 'os', 'as', 'um', 'uma', 'de', 'do', 'da', 'dos', 'das', 'e', 'com', 'no', 'na', 'nos', 'nas', 'em', 'num', 'numa', 'seu', 'sua', 'ao', 'que', 'para', 'por', 'como', 'é']);
  let en = 0, pt = 0;
  for (const w of p) { if (EN.has(w)) en++; if (PT.has(w)) pt++; }
  if (/[ãõçáéíóúâêôà]/i.test(texto)) pt += 2;
  return en > pt;
}

export type PedidoPreparado = {pedidoIngles: string; metodo: 'tradutor' | 'dicionario' | 'ingles'; faltando: string[]};

/**
 * Pedido da pessoa (em português) -> descrição em inglês para o motor de imagens.
 * Com o tradutor instalado: tradução + reforço do dicionário. Sem ele: o texto original + os termos do dicionário em inglês.
 */
/** Intérprete maior (Qwen3 1.7B, qwenTradutor.ts): recebe o pedido em português e devolve a descrição em inglês. */
export type Interprete = (textoPt: string) => Promise<string>;
export async function prepararPedido(textoPt: string, tradutor: Tradutor | null, interprete?: Interprete | null): Promise<PedidoPreparado> {
  // Movimento de câmera é só para vídeo: na imagem parada fica apenas o enquadramento.
  const t = semMovimento(textoPt.trim().replace(/\s+/g, ' ')).texto;
  if (!t) throw Error('Escreva o que a imagem deve mostrar.');
  if (pareceIngles(t)) return {pedidoIngles: t, metodo: 'ingles', faltando: []};
  // Pedido curto todo coberto pelo dicionário: o dicionário manda (o tradutor pequeno erra palavras soltas: "farol" -> "headlamp").
  if (cobertoPeloDicionario(t)) { const termos = [...new Set(termosDoPedido(t).map(x => x.en))]; return {pedidoIngles: termos.join(', '), metodo: 'dicionario', faltando: termos}; }
  if (interprete) {
    // Glossário como reforço: os termos de foto/moda que o intérprete deixou de fora entram no fim.
    // O intérprete recebe o pedido já com os termos do glossário em inglês (o q4 trocava "cabelos loiros" por
    // "light brown hair" e "camiseta" por "striped shirt", run 51675005056); ele só completa o resto.
    const pre = t.split(/\s*,\s*/).map(x => aplicarGlossario(x).texto).join(', ');
    let en = (await interprete(pre)).replace(/\s+/g, ' ').trim();
    const g = t.split(/\s*,\s*/).flatMap(x => aplicarGlossario(x).achados), faltou = [...new Set(g)].filter(x => !en.toLowerCase().includes(x.toLowerCase()));
    if (faltou.length) en = en.replace(/[.\s]+$/, '') + ', ' + faltou.join(', ');
    const r = reforcar(t, en); return {pedidoIngles: r.texto, metodo: 'tradutor', faltando: [...faltou, ...r.faltando]};
  }
  if (tradutor) { const r = reforcar(t, await traduzirComGlossario(tradutor, t)); return {pedidoIngles: r.texto, metodo: 'tradutor', faltando: r.faltando}; }
  const termos = [...new Set(termosDoPedido(t).map(x => x.en))];
  return {pedidoIngles: termos.length ? termos.join(', ') + '. ' + t : t, metodo: 'dicionario', faltando: termos};
}

// ---------------- glossário de fotografia, moda e aparência ----------------
// O tradutor pequeno erra termos de fotografia e moda ("câmera grande angular" -> "large angular camera",
// "scarpin" -> "scarpin's pants"). Antes de traduzir, cada trecho (entre vírgulas) passa pelo glossário:
// trecho inteiro conhecido vai direto em inglês; dentro dos outros, a expressão conhecida é trocada pelo inglês
// e o resto vai ao tradutor. Inclui grafias do jeito que as pessoas escrevem ("escarpão", "escarpim", "louro").
// Chave sem acento e minúscula; variações separadas por "|".
export const GLOSSARIO: [string, string][] = [
  ['fotografia realista de fotografo profissional|foto realista de fotografo profissional|como se fosse uma fotografia realista de um fotografo|fotografia de fotografo profissional', 'realistic photograph taken by a professional photographer'],
  // Planos (1 a 20) aceitam o "em" da frente: "em plano geral".
  ...COMANDOS_IMAGEM.map(([n, pt, en]): [string, string] => [n <= 20 ? pt.split('|').flatMap(v => [v, 'em ' + v]).join('|') : pt, en]),
  ...GLOSSARIO_PRANCHAS,
  ['sem maquiagem|sem make', 'no makeup'], ['maquiada|maquiado|com maquiagem|de maquiagem|usando maquiagem', 'wearing makeup'],
  // Surpresa sozinha sai sem dizer se é boa ou ruim (nota dela, 31/12).
  ['surpresa boa|surpresa feliz|surpresa alegre|feliz e surpresa|feliz e surpreso', 'happily surprised, eyebrows raised with a joyful smile'], ['surpresa ruim|surpresa triste|cara de susto|assustada|assustado', 'frightened expression with tense worried eyebrows'],
  // "Sem cabelo branco" dito como negação faz o motor desenhar o branco: vai pelo que se quer ver.
  ['sem nenhum fio de cabelo branco|sem um fio de cabelo branco|sem fio de cabelo branco|sem fios de cabelo branco|sem fios brancos|sem cabelos brancos|sem cabelo branco|sem nenhum cabelo branco', 'with hair still in its full original color'],
  ['com alguns fios de cabelo branco|com varios fios de cabelo branco|com alguns fios brancos|com varios fios brancos|com alguns cabelos brancos', 'with a few gray strands in the hair'], ['cabelos grisalhos|cabelo grisalho|grisalho|grisalha', 'salt-and-pepper hair'],
  ['rosto acabado|rosto bem acabado|rosto castigado|rosto sofrido', 'weathered face with deep lines'], ['pele acabada|pele bem acabada|pele castigada', 'weathered skin with deep lines'],
  ['com aparencia de rica|com aparencia de rico|aparencia de rica|aparencia de rico|com cara de rica|com cara de rico|com jeito de rica|com jeito de rico', 'wealthy-looking'], ['com aparencia de pobre|aparencia de pobre|com cara de pobre|com jeito de pobre', 'poor-looking'], ['com aparencia humilde|de aparencia humilde|aparencia humilde', 'humble-looking'],
  ['homem milionario', 'millionaire man'], ['mulher milionaria', 'millionaire woman'], ['milionario|milionaria|milionarios|milionarias', 'millionaire'], ['homem bilionario', 'billionaire man'], ['mulher bilionaria', 'billionaire woman'], ['bilionario|bilionaria', 'billionaire'], ['pessoas ricas', 'wealthy people'], ['pessoa rica', 'wealthy person'], ['pessoas pobres', 'poor people'],
  ['no primeiro plano', 'in the foreground'], ['descalca|descalco|pes descalcos', 'barefoot'], ['de meia-idade|de meia idade|meia-idade|meia idade', 'middle-aged'], ['recem-nascido|recem-nascida|recem nascido|recem nascida', 'newborn baby'], ['idosa', 'elderly woman'], ['idoso', 'elderly man'], ['mulher rica', 'wealthy woman'], ['homem rico', 'wealthy man'], ['de classe social alta|classe social alta|de alta classe|de classe alta|classe alta|classe a|com poder aquisitivo alto|de poder aquisitivo alto', 'upper-class'], ['de classe media baixa|classe media baixa|de classe social media baixa|classe social media baixa', 'lower-middle-class'], ['de classe social baixa|classe social baixa|de classe baixa|classe baixa|de baixa renda|baixa renda', 'low-income'], ['de classe social pobre|classe social pobre|de classe pobre', 'poor'], ['de classe social media alta|classe social media alta', 'upper-middle-class'], ['de classe social media|classe social media', 'middle-class'], ['de classe media alta|classe media alta', 'upper-middle-class'], ['de classe media|classe media', 'middle-class'], ['mulher pobre', 'poor woman'], ['homem pobre', 'poor man'], ['pessoa pobre', 'poor person'], ['mendigo', 'homeless man'], ['mendiga', 'homeless woman'], ['pedreiro', 'construction worker'], ['castigada pelo sol|castigado pelo sol|queimada de sol|queimado de sol|marcada pelo sol|marcado pelo sol|que pega muito sol|pega muito sol|muito sol na pele', 'sun-weathered skin'],
  ['que sofreu muito|sofreu muito|vida sofrida|vida dura|vida dificil|sofrida|sofrido', 'marked by a hard life'], ['trabalhador rural|trabalhadora rural|lavrador|lavradora|agricultor|agricultora', 'farm worker'], ['fotografo profissional', 'professional photographer'], ['foto profissional|fotografia profissional', 'professional photograph'],
  ['luz de estudio', 'studio lighting'], ['luz de janela', 'window light'],
  ['pele com microporos visiveis|pele com microporos|microporos na pele|microporos visiveis|microporos|pele com poros visiveis|pele com poros|poros visiveis|poros da pele|pele realista|textura de pele', 'realistic skin texture with visible pores'],
  ['sorrindo com dentes brancos estilo hollywood|dentes brancos estilo hollywood|dentes hollywoodianos|dentes de hollywood|sorriso hollywoodiano|sorriso de hollywood|dentes estilo hollywood', 'bright white Hollywood smile'],
  ['sorrindo com dentes brancos', 'smiling with bright white teeth'],
  ['escarpao|escarpoes|escarpim|escarpins|scarpin|scarpins|sapato de salto alto|salto alto', 'high-heel pumps'],
  ['tenis', 'sneakers'], ['rasteirinha|rasteira', 'flat sandals'], ['sandalia de salto', 'heeled sandals'],
  ['calca jeans', 'jeans'], ['calca', 'trousers'], ['camiseta|camisetinha', 't-shirt'], ['blusa', 'blouse'], ['saia', 'skirt'], ['terno', 'suit'],
  ['cabelos louros|cabelo louro|cabelos loiros|cabelo loiro|loura|loira|louro|loiro', 'blonde hair'],
  ['cabelos castanhos|cabelo castanho', 'brown hair'], ['cabelos ruivos|cabelo ruivo|ruiva|ruivo', 'red hair'], ['cabelos pretos|cabelo preto', 'black hair'],
  ['olhos azuis', 'blue eyes'], ['olhos verdes', 'green eyes'], ['olhos castanhos', 'brown eyes'],
  ['com as duas maos apoiadas no sofa|as duas maos apoiadas no sofa|com as maos apoiadas no sofa|maos apoiadas no sofa', 'both hands resting on the sofa'],
  ['sofa azul', 'blue sofa'], ['sofa bege', 'beige sofa'], ['sofa claro', 'light-colored sofa'],
];
/** Minúsculas sem acento, com o mesmo número de caracteres do original (para trocar no lugar certo). */
export function normalizarIgual(s: string) { return [...s].map(c => c.normalize('NFD')[0].toLowerCase()).join(''); }
const ENTRADAS = GLOSSARIO.flatMap(([pt, en]) => pt.split('|').map(v => ({v, en}))).sort((a, b) => b.v.length - a.v.length);
/** Troca as expressões conhecidas pelo inglês. inteiro = o trecho todo era do glossário (não precisa do tradutor). */
export function aplicarGlossario(trecho: string) {
  let t = trecho; const achados: string[] = [];
  for (const {v, en} of ENTRADAS) {
    const re = new RegExp('(^|[^a-z0-9-])(' + escapar(v) + ')(?=$|[^a-z0-9-])');
    for (let m = re.exec(normalizarIgual(t)); m; m = re.exec(normalizarIgual(t))) {
      const ini = m.index + m[1].length;
      t = t.slice(0, ini) + '\u0000' + achados.length + '\u0001' + t.slice(ini + m[2].length); achados.push(en);
    }
  }
  const resto = t.replace(/\u0000\d+\u0001/g, '').replace(/\b(com|de|da|do|e|na|no|numa|num|em|a|o|as|os|uma|um|estilo)\b/gi, '').replace(/[\s,.;]+/g, '');
  return {texto: t.replace(/\u0000(\d+)\u0001/g, (_, i) => achados[+i]), inteiro: achados.length > 0 && !resto, achados};
}
/** Tradução por trechos (entre vírgulas), com o glossário antes do tradutor. */
export async function traduzirComGlossario(t: Tradutor, texto: string) {
  const saida: string[] = [];
  for (const f of frases(texto)) {
    const partes: string[] = [];
    for (const trecho of f.split(/\s*,\s*/).map(x => x.trim()).filter(Boolean)) {
      const g = aplicarGlossario(trecho.replace(/[.;!?]+$/, ''));
      let en = g.inteiro ? g.texto : (await traduzirFrase(t, g.texto)).replace(/[.;]+$/, '');
      // O tradutor às vezes some com um termo já trocado ("trousers" sumiu no run 51665151180): devolve o que faltou.
      const faltou = g.achados.filter(x => !en.toLowerCase().includes(x.toLowerCase()));
      if (faltou.length) en += ', ' + faltou.join(', ');
      partes.push(en);
    }
    saida.push(partes.join(', '));
  }
  return saida.join('. ');
}
