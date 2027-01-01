import {maoDescrita} from './tiposDeMaoERosto.ts';
// Geração de imagem com Z-Image Turbo (LiteRT 4 bits, lightbyte/z-image-turbo-litert-int4, Apache-2.0)
// no próprio aparelho. Esta parte é TypeScript puro: o "motor" que roda cada arquivo .tflite é injetado
// (react-native-fast-tflite no celular; um intérprete TFLite 2.17 no teste do computador).
// Ordem das partes e cronograma de ruído iguais ao run.py de referência. Cada parte é carregada,
// usada e liberada antes da próxima, para caber na memória de um iPhone 14.
import {aparenciaDaClasse, classePedida, comClasseMedia} from './classeSocial.ts';
import {anatomia, sexoPedido} from './corpoHumano.ts';
import {tracosDaPessoa, pessoaSorteada, colarNaPessoa, epocaPedida, grisalho} from './variedadeHumana.ts';
import {TokenizadorQwen} from './zimageTokenizer.ts';
import {gradePara, FICHAS, PX, type Grade} from './zimageGrade.ts';

export const TEXTO = 160;          // fichas que o leitor de texto recebe, com as marcas de conversa
export const LADO = 20;            // 20 x 20 blocos latentes -> 320 px
export const PIXELS = 320;
export const CANAIS_LATENTES = 64;
export const LARGURA_TEXTO = 2560; // largura da tabela de palavras do Qwen3 4B
const INICIO = 151644, FIM = 151645, VAZIO = 151643;

export type Tensor = {nome: string; forma: number[]};
export interface Parte {
  entradas: Tensor[];
  saidas: Tensor[];
  /** Entradas na ordem de índice do arquivo (a mesma do react-native-fast-tflite). */
  rodar(entradas: Float32Array[]): Promise<Float32Array[]>;
  liberar(): void;
}
export interface Motor {
  carregar(nome: string): Promise<Parte>;
  /** Linhas int8 [ids.length x 2560] e escalas float32 de embed_i8.bin / embed_scale.bin. */
  lerPalavras(ids: number[]): Promise<{linhas: Int8Array; escalas: Float32Array}>;
  /** Deixa as partes com o número de fichas (400 ou 2304, zimageRemendo) e as posições da grade (zimageGrade).
   *  Sem isto, só o quadrado de 20 colunas. */
  prepararGrade?(colunas: number, fichas: number): Promise<void>;
}
export type Etapa = {fase: 'texto' | 'passo' | 'decodificar' | 'pronto'; parte: string; feito: number; total: number; passo?: number; passos?: number};

const tamanho = (f: number[]) => f.reduce((a, b) => a * Math.max(1, b), 1);
const igual = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i] || x === -1 || b[i] === -1);
const sufixo = (nome: string) => { const m = /(\d+)(?::\d+)?$/.exec(nome); return m ? Number(m[1]) : -1; };

/**
 * Liga os valores às entradas do arquivo. Primeiro pela forma (única em todas as partes do Z-Image);
 * se duas entradas tiverem a mesma forma, pelo número no fim do nome, como o run.py faz.
 */
export function ordenarEntradas(entradas: Tensor[], valores: {forma: number[]; dados: Float32Array}[]): Float32Array[] {
  if (entradas.length !== valores.length) throw Error('Número de entradas diferente do esperado: ' + entradas.length + ' x ' + valores.length);
  const livres = valores.map((v, i) => i), saida: Float32Array[] = new Array(entradas.length);
  const porSufixo = entradas.map((e, i) => ({e, i})).sort((a, b) => sufixo(a.e.nome) - sufixo(b.e.nome));
  const posicaoNome = new Map(porSufixo.map((x, k) => [x.i, k]));
  entradas.forEach((e, i) => {
    const candidatos = livres.filter(k => igual(e.forma, valores[k].forma));
    let k = candidatos.length === 1 ? candidatos[0] : candidatos.find(c => c === posicaoNome.get(i));
    if (k === undefined) throw Error('Entrada sem par: ' + e.nome + ' [' + e.forma.join(',') + ']');
    if (valores[k].dados.length !== tamanho(e.forma)) throw Error('Tamanho errado para ' + e.nome);
    saida[i] = valores[k].dados;
    livres.splice(livres.indexOf(k), 1);
  });
  return saida;
}

/** Saídas na ordem do número no fim do nome (output_0, output_1...). */
export function ordenarSaidas(saidas: Tensor[], dados: Float32Array[]) {
  return saidas.map((s, i) => ({s, d: dados[i], i})).sort((a, b) => sufixo(a.s.nome) - sufixo(b.s.nome) || a.i - b.i);
}

async function usar(motor: Motor, nome: string, valores: {forma: number[]; dados: Float32Array}[]) {
  const parte = await motor.carregar(nome);
  try {
    const saidas = await parte.rodar(ordenarEntradas(parte.entradas, valores));
    return ordenarSaidas(parte.saidas, saidas).map(x => ({forma: x.s.forma, dados: x.d}));
  } finally { parte.liberar(); }
}

/** Pedido como mensagem de conversa, do jeito que o leitor de texto foi treinado. */
export function fichas(tok: TokenizadorQwen, pedido: string) {
  const cabeca = [INICIO, ...tok.codificar('user\n')], cauda = [FIM, ...tok.codificar('\n'), INICIO, ...tok.codificar('assistant\n')];
  const palavras = tok.codificar(pedido), espaco = TEXTO - cabeca.length - cauda.length;
  const usadas = [...cabeca, ...palavras.slice(0, espaco), ...cauda];
  const ids = [...usadas, ...new Array(TEXTO - usadas.length).fill(VAZIO)];
  return {ids, usadas: usadas.length, cortadas: Math.max(0, palavras.length - espaco)};
}

/** Níveis de ruído do run.py: linspace(1,0) remapeado por 3l/(1+2l). */
export function niveis(passos: number, inicio = 1) {
  const l: number[] = [];
  for (let i = 0; i <= passos; i++) { const x = inicio * (1 - i / passos); l.push(3 * x / (1 + 2 * x)); }
  return l;
}

/** Gerador repetível (mulberry32) com distribuição normal por Box-Muller. */
export function ruido(semente: number, n: number) {
  let s = (semente ^ 0x9e3779b9) >>> 0;
  const prox = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((((t ^ (t >>> 14)) >>> 0)) + 0.5) / 4294967296;
  };
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 2) {
    const u = prox(), v = prox(), r = Math.sqrt(-2 * Math.log(u));
    out[i] = r * Math.cos(2 * Math.PI * v);
    if (i + 1 < n) out[i + 1] = r * Math.sin(2 * Math.PI * v);
  }
  return out;
}

function fatias(dados: Float32Array, forma: number[], de: number, ate: number) {
  const largura = tamanho(forma.slice(2));
  return {forma: [forma[0], ate - de, ...forma.slice(2)], dados: dados.slice(de * largura, ate * largura)};
}
function juntar(a: {forma: number[]; dados: Float32Array}, b: {forma: number[]; dados: Float32Array}) {
  const d = new Float32Array(a.dados.length + b.dados.length);
  d.set(a.dados); d.set(b.dados, a.dados.length);
  return {forma: [1, a.forma[1] + b.forma[1], ...a.forma.slice(2)], dados: d};
}

export type Pedido = {
  texto: string;
  passos?: number;
  semente?: number;
  /** Latente inicial (de outra imagem, pelo codificador "enc") para Editar/Variar a partir de uma imagem. */
  partida?: Float32Array;
  /** 0..1: quanto refazer a partir da imagem de partida (1 = do zero). */
  forca?: number;
  /** Ruído inicial exato (usado no teste de equivalência com o run.py). */
  ruidoInicial?: Float32Array;
  /** Forma da imagem (zimageGrade.gradePara). Padrão: quadrado de 20 x 20 fichas (320 px). */
  grade?: Grade;
};
/** rgb: largura x altura x 3 (0..1), no tamanho inteiro da grade (antes do ajuste final da proporção). */
export type Resultado = {rgb: Float32Array; largura: number; altura: number; grade: Grade; fichasUsadas: number; cortadas: number; segundos: number};

export async function lerTexto(motor: Motor, tok: TokenizadorQwen, texto: string, avisar: (e: Etapa) => void = () => {}) {
  const f = fichas(tok, texto);
  const {linhas, escalas} = await motor.lerPalavras(f.ids);
  const t = new Float32Array(TEXTO * LARGURA_TEXTO);
  for (let i = 0; i < TEXTO; i++) for (let j = 0; j < LARGURA_TEXTO; j++) t[i * LARGURA_TEXTO + j] = linhas[i * LARGURA_TEXTO + j] * escalas[i];
  let atual: {forma: number[]; dados: Float32Array} = {forma: [1, TEXTO, LARGURA_TEXTO], dados: t};
  for (let k = 0; k < 4; k++) {
    avisar({fase: 'texto', parte: 'te' + k, feito: k, total: 6});
    atual = (await usar(motor, 'te' + k, [atual]))[0];
  }
  const mascara = new Float32Array(TEXTO);
  for (let i = 0; i < f.usadas; i++) mascara[i] = 1;
  avisar({fase: 'texto', parte: 'words', feito: 4, total: 6});
  const palavras = (await usar(motor, 'words', [atual, {forma: [1, TEXTO], dados: mascara}]))[0];
  avisar({fase: 'texto', parte: 'text2', feito: 5, total: 6});
  const texto2 = (await usar(motor, 'text2', [palavras]))[0];
  return {texto: texto2, usadas: f.usadas, cortadas: f.cortadas};
}

export async function gerar(motor: Motor, tok: TokenizadorQwen, pedido: Pedido, avisar: (e: Etapa) => void = () => {}, cancelado: () => boolean = () => false): Promise<Resultado> {
  const t0 = Date.now(), passos = Math.max(1, Math.min(12, Math.round(pedido.passos ?? 4))), g = pedido.grade ?? gradePara('1:1');
  if (motor.prepararGrade) await motor.prepararGrade(g.colunas, g.fichas);
  else if (g.colunas !== LADO || g.fichas !== FICHAS) throw Error('Este motor só desenha quadrado.');
  const forca = pedido.partida ? Math.max(0.05, Math.min(1, pedido.forca ?? 0.6)) : 1;
  const parar = () => { if (cancelado()) throw Error('Geração cancelada.'); };
  const lido = await lerTexto(motor, tok, pedido.texto, avisar);
  parar();
  const n = g.fichas * CANAIS_LATENTES;
  const eps = pedido.ruidoInicial ?? ruido(pedido.semente ?? 0, n);
  if (eps.length !== n) throw Error('Ruído inicial com tamanho errado.');
  const l = niveis(passos, 1);
  // Com imagem de partida, começa no meio do caminho: x = (1-s)·imagem + s·ruído.
  const corte = pedido.partida ? niveis(passos, forca) : l;
  let imagem = new Float32Array(n);
  const s0 = corte[0];
  for (let i = 0; i < n; i++) imagem[i] = pedido.partida ? (1 - s0) * pedido.partida[i] + s0 * eps[i] : eps[i];
  const total = 6 + passos * 9 + 1;
  for (let p = 0; p < passos; p++) {
    const agora = corte[p], depois = corte[p + 1];
    parar();
    avisar({fase: 'passo', parte: 'cond', feito: 6 + p * 9, total, passo: p + 1, passos});
    const [oculto0, ajustes, ultimo] = await usar(motor, 'cond', [{forma: [1, g.fichas, CANAIS_LATENTES], dados: imagem}, {forma: [1], dados: Float32Array.of(1 - agora)}]);
    avisar({fase: 'passo', parte: 'x0', feito: 7 + p * 9, total, passo: p + 1, passos});
    const x0 = (await usar(motor, 'x0', [oculto0, fatias(ajustes.dados, ajustes.forma, 0, 8)]))[0];
    let oculto: {forma: number[]; dados: Float32Array} = juntar(x0, lido.texto);
    for (let k = 0; k < 6; k++) {
      parar();
      avisar({fase: 'passo', parte: 's' + k, feito: 8 + p * 9 + k, total, passo: p + 1, passos});
      oculto = (await usar(motor, 's' + k, [oculto, fatias(ajustes.dados, ajustes.forma, 8 + k * 20, 28 + k * 20)]))[0];
    }
    const v = (await usar(motor, 'final', [oculto, ultimo]))[0];
    const dt = agora - depois;
    const prox = new Float32Array(n);
    for (let i = 0; i < n; i++) prox[i] = imagem[i] + dt * v.dados[i];
    imagem = prox;
  }
  parar();
  avisar({fase: 'decodificar', parte: 'dec', feito: total - 1, total});
  const rgb = await decodificarGrade(motor, imagem, g);
  avisar({fase: 'pronto', parte: '', feito: total, total});
  return {rgb, largura: g.largura, altura: g.altura, grade: g, fichasUsadas: lido.usadas, cortadas: lido.cortadas, segundos: (Date.now() - t0) / 1000};
}

const espelhar = (i: number, n: number) => { if (n === 1) return 0; const p = 2 * (n - 1); const k = ((i % p) + p) % p; return k < n ? k : p - k; };

/** Começos das janelas de 20 fichas ao longo de um eixo de n fichas (n <= 20: uma janela centrada, bordas espelhadas). */
export function janelas(n: number, lado = LADO, passo = 12) {
  if (n <= lado) return [-Math.floor((lado - n) / 2)];
  const k = Math.ceil((n - lado) / passo) + 1;
  return Array.from({length: k}, (_, i) => Math.round(i * (n - lado) / (k - 1)));
}
/** Peso de cada janela em cada ponto do eixo: 1 no miolo, rampa linear onde duas janelas se sobrepõem (somam 1). */
export function pesosEixo(n: number, inicios: number[]) {
  const P = n * PX, pesos = inicios.map(() => new Float32Array(P));
  const rampa = (p: number, a: number, b: number) => Math.max(0, Math.min(1, (p + 0.5 - a) / Math.max(1, b - a)));
  inicios.forEach((s, i) => {
    for (let p = 0; p < P; p++) {
      let w = 1;
      if (i > 0) w *= rampa(p, s * PX, (inicios[i - 1] + LADO) * PX);
      if (i < inicios.length - 1) w *= 1 - rampa(p, inicios[i + 1] * PX, (s + LADO) * PX);
      pesos[i][p] = w;
    }
  });
  // Com 3 janelas sobrepostas as rampas não somam 1 sozinhas: normaliza para a soma ser exatamente 1.
  for (let p = 0; p < P; p++) { let t = 0; for (const w of pesos) t += w[p]; if (t > 0) for (const w of pesos) w[p] /= t; }
  return pesos;
}

/**
 * Latente da grade (400 fichas, linha a linha) -> imagem (colunas·16) x (linhas·16). O "dec" que o aparelho roda só
 * aceita 20 x 20 fichas (320 px): a grade é coberta por janelas de 20 x 20 (bordas espelhadas onde falta) e as
 * janelas se juntam com rampas nas sobreposições. A linha extra incompleta da grade fica de fora.
 */
export async function decodificarGrade(motor: Motor, lat: Float32Array, g: Grade) {
  if (lat.length !== g.fichas * CANAIS_LATENTES) throw Error('Latente com tamanho errado.');
  const jy = janelas(g.linhas), jx = janelas(g.colunas), py = pesosEixo(g.linhas, jy), px = pesosEixo(g.colunas, jx);
  const W = g.largura, H = g.altura, out = new Float32Array(W * H * 3), janela = new Float32Array(LADO * LADO * CANAIS_LATENTES);
  for (let a = 0; a < jy.length; a++) for (let b = 0; b < jx.length; b++) {
    const oy = jy[a], ox = jx[b];
    for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) {
      const r = espelhar(oy + y, g.linhas), c = espelhar(ox + x, g.colunas);
      janela.set(lat.subarray((r * g.colunas + c) * CANAIS_LATENTES, (r * g.colunas + c + 1) * CANAIS_LATENTES), (y * LADO + x) * CANAIS_LATENTES);
    }
    const rgb = (await usar(motor, 'dec', [{forma: [1, LADO * LADO, CANAIS_LATENTES], dados: janela}]))[0].dados;
    if (rgb.length !== PIXELS * PIXELS * 3) throw Error('Decodificador devolveu tamanho inesperado.');
    for (let y = 0; y < H; y++) {
      const wy = py[a][y], sy = y - oy * PX; if (!wy || sy < 0 || sy >= PIXELS) continue;
      for (let x = 0; x < W; x++) {
        const w = wy * px[b][x], sx = x - ox * PX; if (!w || sx < 0 || sx >= PIXELS) continue;
        const o = (y * W + x) * 3, i = (sy * PIXELS + sx) * 3;
        out[o] += w * rgb[i]; out[o + 1] += w * rgb[i + 1]; out[o + 2] += w * rgb[i + 2];
      }
    }
  }
  return out;
}

/** Ajuste final para a proporção exata (tira no máximo uns pixels das bordas da grade) e passa para bytes. */
export function ajustar(rgb: Float32Array, g: Grade) {
  const {largura: w, altura: h, x: x0, y: y0} = g.final, out = new Uint8Array(w * h * 3);
  if (rgb.length !== g.largura * g.altura * 3) throw Error('Imagem com tamanho errado para a grade.');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++)
    out[(y * w + x) * 3 + c] = Math.round(Math.max(0, Math.min(1, rgb[((y0 + y) * g.largura + x0 + x) * 3 + c])) * 255);
  return {largura: w, altura: h, rgb: out};
}

/** Lado de entrada do codificador "enc" (TAEF1, MIT): o arquivo só tem a entrada de 576 x 576 px (saída 36 x 36 blocos). */
export const LADO_ENC = 576, BLOCOS_ENC = 36, DESLOCAMENTO_ENC = 128;

/** Deslocamento (px, múltiplo de 16) da imagem da grade dentro da tela de 576 do "enc", contando a linha extra. */
export function deslocamentoEnc(g: Grade) {
  const linhasTotal = Math.ceil(g.fichas / g.colunas);
  return {x: PX * Math.floor((BLOCOS_ENC - g.colunas) / 2), y: PX * Math.floor((BLOCOS_ENC - linhasTotal) / 2)};
}

/** Põe a imagem (largura x altura, RGB 0..1) numa tela de 576x576, com as bordas espelhadas (como numpy.pad 'reflect'). */
export function telaParaCodificar(rgb: Float32Array, d: number | {x: number; y: number} = DESLOCAMENTO_ENC, largura = PIXELS, altura = PIXELS) {
  if (rgb.length !== largura * altura * 3) throw Error('A imagem precisa ter ' + largura + ' x ' + altura + ' pontos.');
  const dx = typeof d === 'number' ? d : d.x, dy = typeof d === 'number' ? d : d.y, out = new Float32Array(LADO_ENC * LADO_ENC * 3);
  for (let y = 0; y < LADO_ENC; y++) {
    const sy = espelhar(y - dy, altura);
    for (let x = 0; x < LADO_ENC; x++) {
      const sx = espelhar(x - dx, largura), o = (y * LADO_ENC + x) * 3, i = (sy * largura + sx) * 3;
      out[o] = rgb[i]; out[o + 1] = rgb[i + 1]; out[o + 2] = rgb[i + 2];
    }
  }
  return out;
}
/** Dos 36x36 blocos latentes da tela de 576, pega as 400 fichas da grade (linha a linha, com a linha extra). */
export function recortarLatente(lat: Float32Array, d: number | {x: number; y: number} = DESLOCAMENTO_ENC, colunas = LADO) {
  if (lat.length !== BLOCOS_ENC * BLOCOS_ENC * CANAIS_LATENTES) throw Error('Codificador devolveu tamanho inesperado.');
  const bx = (typeof d === 'number' ? d : d.x) / PX, by = (typeof d === 'number' ? d : d.y) / PX, out = new Float32Array(FICHAS * CANAIS_LATENTES);
  for (let i = 0; i < FICHAS; i++) {
    const r = Math.floor(i / colunas) + by, c = (i % colunas) + bx, k = (r * BLOCOS_ENC + c) * CANAIS_LATENTES;
    out.set(lat.subarray(k, k + CANAIS_LATENTES), i * CANAIS_LATENTES);
  }
  return out;
}
/** Imagem da grade (largura x altura da grade, RGB 0..1) -> latente [400 x 64] pelo codificador "enc" (entrada principal
 *  de 576 px, que o react-native-fast-tflite consegue rodar). Usado por Editar, Variar e Imagem de referência. */
export async function codificarImagem(motor: Motor, rgb: Float32Array, g: Grade = gradePara('1:1')) {
  if (g.fichas !== FICHAS || g.colunas > BLOCOS_ENC || Math.ceil(g.fichas / g.colunas) > BLOCOS_ENC) return codificarPorJanelas(motor, rgb, g);
  const d = deslocamentoEnc(g);
  const tela = telaParaCodificar(rgb, d, g.largura, g.altura);
  const lat = (await usar(motor, 'enc', [{forma: [1, LADO_ENC, LADO_ENC, 3], dados: tela}]))[0];
  return recortarLatente(lat.dados, d, g.colunas);
}

/** Grade maior que a tela de 576 do "enc" (modo nítido): codifica por janelas de 36 x 36 fichas e cada ficha vem
 *  da janela em que ela fica mais longe da borda. */
export async function codificarPorJanelas(motor: Motor, rgb: Float32Array, g: Grade) {
  if (rgb.length !== g.largura * g.altura * 3) throw Error('A imagem precisa ter ' + g.largura + ' x ' + g.altura + ' pontos.');
  const R = Math.ceil(g.fichas / g.colunas), C = g.colunas, out = new Float32Array(g.fichas * CANAIS_LATENTES), melhor = new Float32Array(g.fichas).fill(-1);
  const tela = new Float32Array(LADO_ENC * LADO_ENC * 3);
  for (const oy of janelas(R, BLOCOS_ENC, 20)) for (const ox of janelas(C, BLOCOS_ENC, 20)) {
    for (let y = 0; y < LADO_ENC; y++) {
      const sy = espelhar(oy * PX + y, g.altura);
      for (let x = 0; x < LADO_ENC; x++) {
        const sx = espelhar(ox * PX + x, g.largura), o = (y * LADO_ENC + x) * 3, i = (sy * g.largura + sx) * 3;
        tela[o] = rgb[i]; tela[o + 1] = rgb[i + 1]; tela[o + 2] = rgb[i + 2];
      }
    }
    const lat = (await usar(motor, 'enc', [{forma: [1, LADO_ENC, LADO_ENC, 3], dados: tela}]))[0].dados;
    for (let i = 0; i < g.fichas; i++) {
      const ty = Math.floor(i / C) - oy, tx = (i % C) - ox;
      if (ty < 0 || tx < 0 || ty >= BLOCOS_ENC || tx >= BLOCOS_ENC) continue;
      const nota = Math.min(R <= BLOCOS_ENC ? 99 : Math.min(ty, BLOCOS_ENC - 1 - ty), C <= BLOCOS_ENC ? 99 : Math.min(tx, BLOCOS_ENC - 1 - tx));
      if (nota > melhor[i]) { melhor[i] = nota; const k = (ty * BLOCOS_ENC + tx) * CANAIS_LATENTES; out.set(lat.subarray(k, k + CANAIS_LATENTES), i * CANAIS_LATENTES); }
    }
  }
  return out;
}

/** Estilos da tela (aprovados) -> complemento em inglês, idioma em que o modelo foi ajustado. */
export const COMPLEMENTO_ESTILO: Record<string, string> = {
  // Realista: descrição fotográfica como a do ensaio do Z-Image original (luz, lente, pele, tecido, anatomia). Com o
  // complemento curto antigo, pedidos curtos saíam com pele de "boneca de plástico" (avaliação da proprietária, 24/12).
  // 31/12: com o mesmo motor e os mesmos 4 passos, "editorial, soft daylight, 50 mm, moderate depth of field" alisou a pele;
  // o pedido de foto comum, sem retoque, trouxe textura, brilho e dentes definidos (imagem-nativa 53002361489, a e h).
  'Realista': 'candid unretouched photograph, everyday place, true-to-life materials and fine detail, natural daylight, deep depth of field, everything in focus, visible sensor grain',
  'Cinemático': 'cinematic film still, dramatic lighting, shallow depth of field',
  '3D': '3D render, soft studio lighting, detailed materials',
  'Ilustração': 'illustration, clean lines, rich colors',
  'Arte Digital': 'digital art, vivid colors, highly detailed',
  'Arte digital': 'digital art, vivid colors, highly detailed',
  'Aquarela': 'watercolor painting, soft washes of color on paper',
  // "Ver mais": cada estilo foi gerado no teste público (Infilmes/Megasena, ramo ilustrar-v2-estilos) com o mesmo pedido
  // fictício e semente; as imagens viraram as miniaturas da lista (assets/approved/ilustrar-pecas/estilos-extra).
  'Anime': 'anime illustration, cel shading, vibrant colors, clean line art',
  'Pintura a óleo': 'oil painting with thick visible brush strokes, canvas texture',
  'Desenho a lápis': 'detailed graphite pencil sketch on white paper, black and white, cross hatching',
  'Quadrinhos': 'comic book illustration, bold black ink outlines, halftone shading',
  'Pixel art': 'pixel art, 16-bit retro video game sprite style, limited color palette',
  'Fantasia': 'epic fantasy concept art, magical glowing light, mystical atmosphere',
  'Vintage': 'vintage 1970s film photograph, film grain, faded warm colors',
  'Neon': 'neon cyberpunk style, glowing pink and cyan neon lights, dark night background',
  'Minimalista': 'minimalist flat vector illustration, simple geometric shapes, pastel colors',
  'Infantil': "children's picture book illustration, soft cute cartoon style, gentle colors",
  'Argila': 'claymation style, cute clay figure, handmade plasticine texture',
  'Papel recortado': 'layered paper cut art, craft paper layers with soft shadows',
};
export const ESTILOS_EXTRAS = ['Anime', 'Pintura a óleo', 'Desenho a lápis', 'Quadrinhos', 'Pixel art', 'Fantasia', 'Vintage', 'Neon', 'Minimalista', 'Infantil', 'Argila', 'Papel recortado'];
// Só com gente na cena: "um farol azul" saiu com duas mãos gigantes porque todo pedido Realista falava de pele, tecido e mãos.
const PESSOA = /\b((fisher|business|police|fire|crafts|sales|sports|cam?era|mail|milk|horse|frontiers?|work|noble|gentle|old)?(wo)?m[ae]n|lawyers?|engineers?|bakers?|waiters?|waitress(es)?|cooks?|drivers?|sailors?|pilots?|judges?|priests?|nuns?|monks?|artists?|musicians?|painters?|writers?|gardeners?|carpenters?|mechanics?|bricklayers?|sellers?|vendors?|hairdressers?|dentists?|scientists?|beggars?|tourists?|elderly|grand(ma|pa)|wom[ae]n|m[ae]n|girls?|boys?|persons?|people|lady|ladies|gentlem[ae]n|child|children|kids?|bab(y|ies)|toddlers?|teenagers?|she|he|her|him|his|couples?|bride|groom|(grand)?(mother|father|parents?|son|daughter)|mom|dad|brothers?|sisters?|famil(y|ies)|friends?|crowd|workers?|doctors?|nurses?|teachers?|students?|soldiers?|police\w*|chefs?|farmers?|dancers?|singers?|players?|athletes?|models?|actors?|actress(es)?|kings?|queens?|princess(es)?|princes?|knights?|warriors?|faces?|portraits?|selfies?|hands?(?!-)|smil(e|ing))\b/i;
export type Plano = 'aberto' | 'corpo' | 'medio' | 'fechado' | 'detalhe' | null;
/** Enquadramento que a pessoa pediu (o texto já chega em inglês). null = não disse; aí ninguém escolhe por ela. */
export function planoPedido(t: string): Plano {
  if (/\bextreme close[ -]?up\b|\binsert shot\b|\bmacro\b/i.test(t)) return 'detalhe';
  if (/\bmedium close[ -]?up\b|\bmedium (long )?shot\b|\bcowboy shot\b|\b(half[ -]body|waist[ -]up|from the waist up)\b|\bhead-and-shoulders\b/i.test(t)) return 'medio';
  if (/\b(wide|long|establishing|distant|master) shots?\b|\baerial view\b|\bbird's-eye view\b|\b(from|in the) (afar|distance)\b/i.test(t)) return 'aberto';
  if (/\bfull[ -](body|length)\b|\bhead to toe\b/i.test(t)) return 'corpo';
  if (/\bclose[ -]?ups?\b|\bheadshot\b|\breaction shot\b/i.test(t)) return 'fechado';
  return null;
}
/** Lente, foco e luz que a pessoa escolheu mandam: o que o estilo Realista diria em contrário sai. */
function realistaSemConflito(c: string, t: string) {
  let r = c;
  if (/\b(shallow|selective focus|bokeh|soft focus|blurred|blur|portrait lens|telephoto|macro|fisheye)\b/i.test(t)) r = r.replace(', deep depth of field, everything in focus', '');
  if (/\b(key light|fill light|rim light|soft light|hard light|natural light|window light|golden hour|blue hour|lighting|backlight|underlighting|silhouette|night|sunset|sunrise|dusk|dawn|evening|twilight|neon|candle\w*|moon\w*|in the dark)\b/i.test(t)) r = r.replace(', natural daylight', '');
  // Foto de verdade tem a luz do lugar: à noite ou dentro de casa não existe "luz do dia" perfeita (fotos reais que a
  // proprietária mostrou em 31/12: luz de lâmpada, sombra em um lado do rosto, granulado leve).
  if (/\b(night|in the dark|bar|nightclub|bedroom|living room|office|inside|indoors?|auditorium|stage|theater|church|lobby|shopping mall|restaurant|kitchen|bakery|car interior|inside a car)\b/i.test(t) && !/\b(sun\w*|daylight|window|studio|high-key|lighting)\b/i.test(t)) r = r.replace(', natural daylight', '') + ', uneven available light from the place itself, soft uneven shadows, light camera grain';
  return r;
}
const DEZENAS: Record<string, number> = {twenties: 25, thirties: 35, forties: 45, fifties: 55, sixties: 65, seventies: 75, eighties: 85, nineties: 95};
/** Idade escrita no pedido ("40-year-old", "40 years old", "aged 40", "in her forties"). */
export function idadePedida(t: string): number | null {
  const m = /\b(\d{1,3})[ -]?(?:years?|yrs?)[ -]?old\b|\baged? (?:of )?(\d{1,3})\b/i.exec(t);
  if (m) { const n = +(m[1] ?? m[2]); return n <= 110 ? n : null; }
  const d = /\b(twenties|thirties|forties|fifties|sixties|seventies|eighties|nineties)\b/i.exec(t);
  return d && /\bin (his|her|their)\b/i.test(t) ? DEZENAS[d[1].toLowerCase()] : null;
}
/** Idade que o motor precisa ouvir para a pessoa aparentar a idade certa. Medido com a proprietária em 31/12 (só as idades que ela deu valem, nunca o olho do Claude: ouviu 33 e saiu 41; 37 e saiu 30; 57 e saiu 70; runs 53012637776
 *  e 53024232123): homem salta (ouve 35 e desenha uns 32; ouve 40 e desenha quase 50; ouve 62 e desenha 79); mulher vai mais de perto. */
const CURVA: Record<'homem' | 'mulher', [number, number][]> = {
  homem: [[29, 29], [38, 31], [45, 36], [50, 40], [60, 47], [70, 54], [80, 66], [95, 88]],
  mulher: [[29, 29], [40, 40], [50, 46], [60, 51], [70, 64], [95, 95]],
};
export function idadeAparente(n: number, sexo: 'homem' | 'mulher' = 'homem') {
  const c = CURVA[sexo]; if (n <= c[0][0]) return n;
  for (let i = 1; i < c.length; i++) if (n <= c[i][0]) { const [a, x] = c[i - 1], [b, y] = c[i]; return Math.round(x + (y - x) * (n - a) / (b - a)); }
  return n;
}
/** Sol e vida dura envelhecem a pele (explicação da proprietária, 31/12). Só vale quando o pedido diz isso ou diz um trabalho
 *  ao sol; nunca por origem, região ou cor de pele. */
export const peleCastigada = (t: string) => /\bsun-?(weathered|damaged|burnt|worn|beaten)\b|\bweathered\b|\bhard life\b|\b(farm ?workers?|farmers?|fisherm[ae]n|farmhands?|ranch hands?|construction workers?|bricklayers?|sailors?|field workers?|shepherds?)\b/i.test(t);
const HOMEM = /\b(man|men|male|gentlem[ae]n|father|grandfather|dad|husband|groom|brother|son|uncle|fisherman|businessman|he|his|him)\b/i, MULHER = /\b(wom[ae]n|female|lady|ladies|mother|grandmother|mom|wife|bride|sister|daughter|aunt|actress|she|her)\b/i;
export function comIdadeAparente(t: string) {
  const mulher = MULHER.test(t), homem = HOMEM.test(t);
  // Homem e mulher juntos: uma conta só erraria um dos dois. Trabalho ao sol antes dos 60 já sai na idade (lavrador de 45).
  if (mulher === homem || homem && peleCastigada(t) && (idadePedida(t) ?? 0) < 60) return t;
  const s = mulher ? 'mulher' : 'homem', rico = classePedida(t) === 'alta',
    // Notas dela (31/12): rico bem cuidado já aparenta menos (mulher de 45 saiu com 36, homem de 52 com 45). É o certo: rico parece mais novo.
    // A mulher rica já sai mais nova sem desconto; o homem rico precisa do desconto normal (52 ouvido como 42 saiu com 45).
    f = (x: string) => String(rico && mulher ? +x : idadeAparente(+x, s));
  return t.replace(/\b(\d{2})(?=[ -]?(?:years?|yrs?)[ -]?old\b)/gi, f).replace(/\b(aged? (?:of )?)(\d{2})\b/gi, (_, a, x) => a + f(x))
    .replace(/\bin (his|her|their) (?:(?:early|mid|late)[ -])?(thirties|forties|fifties)\b/gi, (_, p, d) => 'in ' + p + ' ' + (mulher ? {thirties: 'early thirties', forties: 'early forties', fifties: 'early fifties'} : {thirties: 'early thirties', forties: 'mid thirties', fifties: 'early forties'} as Record<string, string>)[d.toLowerCase() as 'thirties']);
}
/** Adulto sem idade no pedido: sem número, "a woman" saiu com cara de adolescente duas vezes (31/12). Sorteia de 27 a 45. */
export function comIdadeSorteada(t: string, semente: number) {
  if (idadePedida(t) !== null || /\b(young|old|older|elderly|senior|aged|middle-aged|teen\w*|mature|grand\w+|baby|girl|boy|child|kid)\b/i.test(t)) return t;
  return t.replace(/\b(an?) ((?:[\w-]+ ){0,5}?)(woman|man)\b/i, (_, _a, adj, n) => (adj ? _a + ' ' + adj : 'a ') + (27 + Math.abs(semente * 7 + 3) % 19) + '-year-old ' + n);
}
/** Pele de cada idade. Regra da proprietária (31/12): hoje as pessoas aparentam menos idade do que têm (40 parece 30),
 *  mas a pele continua sendo de gente: com poros e expressão, nunca de plástico. */
export function peleDaIdade(n: number | null) {
  // Todo mundo tem poros, do bebê ao idoso (ela, 31/12/2026).
  if (n !== null && n < 3) return "real baby skin with very fine pores, soft down hair, slightly uneven pink tone, age-appropriate features";
  if (n !== null && n < 13) return "real child's skin with fine visible pores, soft peach fuzz, slightly uneven tone, age-appropriate features";
  if (n !== null && n < 18) return 'real teenage skin with visible pores, slightly uneven tone, a small blemish and a little natural shine, age-appropriate features';
  // Palavras da foto aprovada por ela (h-cru). "Healthy skin", dito de leve no fim, saiu "cara de Photoshop, sem poros" (U e V, 31/12).
  const poros = 'bare skin with clearly visible pores on the nose, cheeks and neck, slightly uneven skin tone, small moles, peach fuzz and a little oily shine on the forehead';
  if (n === null || n < 30) return poros;
  if (n < 45) return poros + ', a few fine lines around the eyes';
  if (n < 60) return poros + ', soft expression lines around the eyes and mouth';
  return 'older skin with soft natural wrinkles, clearly visible pores, slightly uneven tone';
}
/** Textura de pele na ampliação (modules/pdfanimado-imagem/cpp/poros.h): só com gente, fora da maquiagem e da câmera distante.
 *  Bebê e criança têm poros bem mais finos. Recebe o pedido já montado. */
export function forcaDosPoros(pedido: string) {
  if (!PESSOA.test(pedido) || !/\bpores\b/.test(pedido) || /\bfoundation makeup\b/i.test(pedido) || /^full-length photo/.test(pedido)) return 0;
  return /\breal (baby|child's) skin\b/i.test(pedido) ? 2.5 : 6;
}
const MAOS_PEDIDO = 'natural well-formed hands with five straight fingers and natural fingernails';
/** Só fala de mão quando a mão faz parte da cena. Descrever dedo e unha em toda foto jogou as mãos para a frente da câmera e
 *  deformou uma delas (run 53012366172, selfie à noite). */
const MAO_EM_CENA = /\b(hands?|fingers?|nails?|palms?|wav(e|es|ing)|hold(s|ing)?|thumbs?[ -]up|pointing|clapping|resting|writing|playing (the )?(guitar|piano|violin)|cooking|kneading|sewing|gestur\w*)\b/i;
/** semente: traços próprios para cada pessoa nova. Sem semente (edição, variação ou imagem de referência) é a mesma pessoa. */
export function montarPedido(texto: string, estilo: string, semente?: number) {
  const t = texto.trim().replace(/\s+/g, ' ');
  if (!t) throw Error('Escreva o que a imagem deve mostrar.');
  const real = estilo === 'Realista', plano = planoPedido(t), gente = PESSOA.test(t);
  const c = real ? realistaSemConflito(COMPLEMENTO_ESTILO.Realista, t) : COMPLEMENTO_ESTILO[estilo];
  const costas = /\bseen from behind\b|\brear view\b|\bfrom the back\b/i.test(t), semRosto = costas || /\b(point-of-view|top-down|ground-level) shot\b|\bsilhouette\b/i.test(t);
  let classe = '';
  const extra: string[] = [], maos = plano !== 'fechado' && MAO_EM_CENA.test(t);
  if (plano === 'aberto') {
    // Plano aberto é do cenário: falar de poro ou de rosto puxava a câmera para a cara da pessoa.
    extra.push('the whole scene and surroundings visible');
    if (gente) extra.push('the people are small in the frame and seen from head to toe, natural human proportions');
  } else if (gente && plano === 'detalhe') { if (real) extra.push('unretouched real skin texture'); }
  else if (gente) {
    if (real) extra.push(semRosto || peleCastigada(t) && !/\b(child|son|daughter|kid|boy|girl)\b/i.test(t) ? 'unretouched natural skin' : '', ...(plano === 'fechado' ? [] : ['natural fabric folds', ...(maos ? [MAOS_PEDIDO] : [])]));
    if (plano === 'corpo') extra.push('the whole body inside the frame, with empty space above the head and empty floor below the shoes or feet');
    else if (!semRosto) extra.push('the whole head and face fully inside the frame');
  }
  const idade = idadePedida(t), adulto = !(idade !== null && idade < 18) && !/\b(child|children|kids?|bab(y|ies)|toddlers?|teenagers?|girls?|boys?)\b/i.test(t);
  const novaPessoa = real && gente && adulto && semente !== undefined && !semRosto && plano !== 'aberto' && plano !== 'detalhe';
  if (novaPessoa) extra.push(...tracosDaPessoa(t, semente, maos));
  // Corpo, cabelo, mãos e pés de cada fase da vida, de homem e de mulher.
  if (real && gente && plano !== 'aberto' && plano !== 'detalhe') extra.push(...anatomia(t, idade, {maos, rosto: !semRosto, cabelo: novaPessoa ? grisalho(idade, semente!, ['pobre', 'baixa'].includes(classePedida(t) ?? '')) : ''}));
  const castigada = real && gente && adulto && !semRosto && plano !== 'aberto' && peleCastigada(t);
  if (castigada && !(idade !== null && idade >= 60)) extra.push('looks a little older than their age, tanned sun-marked skin with visible pores, expression lines and a few sun spots');
  if (real && adulto && !castigada && MULHER.test(t) && !semRosto && plano !== 'aberto' && plano !== 'detalhe') extra.push(idade === null || idade < 30 ? 'clearly an adult woman with adult facial features' : 'clearly an adult woman');
  const epoca = epocaPedida(t);
  if (real && gente && plano !== 'detalhe' && plano !== 'aberto') { const c = aparenciaDaClasse(t, epoca, semente); classe = c; }
  if (epoca) extra.push('clothing, buildings and objects accurate to ' + epoca + ', nothing modern');
  // Calçado pedido precisa aparecer (run 51665151180 saiu descalça), menos quando a própria pessoa escolheu o plano.
  if (!plano && /\b(shoes?|pumps|heels|high-heels?|sneakers|boots|sandals|scarpins?|loafers|slippers)\b/i.test(t)) extra.push('full body shot showing the legs, feet and the shoes clearly');
  let base = real ? comIdadeAparente(t) : t;
  if (novaPessoa) base = comIdadeSorteada(base, semente!);
  // A pele segue a idade que a pessoa vai aparentar, também quando ela foi sorteada.
  const idadeDaPele = idade ?? (novaPessoa ? idadePedida(base) : null);
  if (novaPessoa) base = colarNaPessoa(base, pessoaSorteada(t, semente!, sexoPedido(t) ?? (/fisherman|businessman|policeman/i.test(t) ? 'homem' : null)).filter(x => !(idade !== null && idade >= 60 && /surprised|athletic/.test(x))));
  if (real && gente && adulto && plano !== 'detalhe' && plano !== 'aberto' && !epoca && !classePedida(t)) base = comClasseMedia(base);
  // Uma frase do app nunca pode desmentir o pedido: careca sem cabelo grisalho; mão descrita pela pessoa fica só com a descrição dela.
  const careca = /\bbald\b|\bshaved head\b/i.test(base), maoDela = maoDescrita(t);
  const maoLarga = extra.some(x => /^(wide dense|square|full fleshy|short compact) hands/.test(x));
  const coerente = extra.flatMap(x => x === MAOS_PEDIDO || !/hands|knuckle|hair\b/.test(x) ? [x] : x.split(', ')).filter(x => !(careca && /\bhair\b/.test(x)) && !(maoLarga && /^narrower female hands/.test(x)) && !(maoDela && x !== MAOS_PEDIDO && /\bhands\b|knuckle|well-formed fingers/.test(x)));
  const fim = [c, ...coerente.map(x => maoDela && x === MAOS_PEDIDO ? 'natural hands with five fingers each, hands and nails clearly visible exactly as described' : x)].filter(Boolean).join(', ');
  // Pedido só no fim, os sapatos saíram cortados duas vezes (P e ricoc52, 31/12): a distância vai na frente.
  if (real && gente && plano === 'corpo') base = 'full-length photo taken from a distance, the whole person standing small in the middle of the frame from hair to shoes, wide floor in front: ' + base;
  // A pele vem logo depois da pessoa: no fim do pedido o motor quase não obedece.
  const peleForte = real && gente && plano !== 'aberto' && plano !== 'detalhe' && !semRosto && !(peleCastigada(t) && adulto && !(idade !== null && idade >= 60)) ? peleDaIdade(idadeDaPele) : '';
  // Maquiagem cobre os poros (ela, 31/12); só batom não cobre.
  const maquiada = /\b(make-?up|foundation)\b/i.test(t) && !/\b(no|without) make-?up\b/i.test(t);
  const pele = maquiada && peleForte ? 'real skin under foundation makeup, pores softened by the makeup, natural skin texture still faintly visible on the face, bare skin with visible pores on the neck' : peleForte;
  if (pele) base += '. ' + pele[0].toUpperCase() + pele.slice(1);
  // A classe também: no fim, a mulher "de classe social baixa" saiu sem nada que mostrasse isso (run 53031661137).
  if (careca) classe = classe.split(', ').filter(x => !/\bhair\b/.test(x)).join(', ');
  if (classe) base += '. ' + classe[0].toUpperCase() + classe.slice(1);
  // Só "square nails" saiu com os cantos arredondados (run 53031661137).
  base = base.replace(/\bsquare nails\b(?! cut)/i, 'square nails cut straight across with flat tips and square corners');
  return fim ? base + '. ' + fim : base;
}

/** Recorte central na proporção escolhida (o motor desenha quadrado de 320 px). */
export function recortar(rgb: Float32Array, lado: number, proporcao: string) {
  const [a, b] = proporcao.split(':').map(Number);
  if (!(a > 0 && b > 0)) throw Error('Proporção inválida.');
  const w = a >= b ? lado : Math.round(lado * a / b), h = a >= b ? Math.round(lado * b / a) : lado;
  const x0 = Math.floor((lado - w) / 2), y0 = Math.floor((lado - h) / 2), out = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    const v = rgb[((y0 + y) * lado + (x0 + x)) * 3 + c];
    out[(y * w + x) * 3 + c] = Math.round(Math.max(0, Math.min(1, v)) * 255);
  }
  return {largura: w, altura: h, rgb: out};
}

/** PNG RGB 8 bits -> 320x320 float 0..1 (para Editar uma imagem gerada). */
export function paraFloat(rgb: Uint8Array) { const f = new Float32Array(rgb.length); for (let i = 0; i < rgb.length; i++) f[i] = rgb[i] / 255; return f; }
