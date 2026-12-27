// Proporção de verdade no Ilustrar (sem recorte do quadrado).
// O Z-Image Turbo LiteRT tem formas fixas: sempre 400 fichas de imagem (16 x 16 px cada). A forma da imagem não está
// nas formas, e sim nas posições (RoPE) de cada ficha, que ficam em duas tabelas constantes (seno e cosseno, N x 64)
// dentro de x0.tflite (N = 400) e de s0..s5.tflite (N = 560 = 400 de imagem + 160 de texto).
// Lugares e fórmula achados e conferidos valor por valor (diferença máxima 6e-8) no teste público
// Infilmes/Megasena, ramo ilustrar-ci, run 51585258388: eixos 32/48/48, theta 256, imagem em t = 161, texto em t = 1..160.
// Para gerar em 9:16, as 400 fichas ganham posições de uma grade de 15 colunas (15 x 26 = 390 + 10 numa linha
// extra que é descartada) e o modelo desenha direto em 240 x 416 px. TypeScript puro: a leitura e a gravação
// dos arquivos entram injetadas (expo-file-system no celular; node:fs no teste do computador).

export const EIXOS = [32, 48, 48], THETA = 256, T_IMAGEM = 161, T_TEXTO = 1, FICHAS = 400, TEXTO_FICHAS = 160, LARGURA_ROPE = 64, PX = 16;

/** Onde estão as tabelas em cada arquivo (revisão bce7f448 da cópia EuMauricio80): seno em `deslocamento`, cosseno logo depois. */
export const ROPE_ZIMAGE: Record<string, {deslocamento: number; n: number}> = {
  x0: {deslocamento: 177945184, n: 400},
  s0: {deslocamento: 444858368, n: 560}, s1: {deslocamento: 444858368, n: 560}, s2: {deslocamento: 444858368, n: 560},
  s3: {deslocamento: 444858368, n: 560}, s4: {deslocamento: 444858368, n: 560}, s5: {deslocamento: 444858368, n: 560},
};
export const bytesTabela = (n: number) => n * LARGURA_ROPE * 4;

export type Grade = {proporcao: string; fichas: number; colunas: number; linhas: number; largura: number; altura: number; final: {largura: number; altura: number; x: number; y: number}};
/** Modo nítido: o mesmo motor remontado para 2304 fichas (9:16 = 576 x 1024), ver zimageRemendo.ts. */
export const FICHAS_NITIDO = 2304;

/** Grade de no máximo 400 fichas mais perto da proporção pedida (mais fichas no empate) e o ajuste final exato. */
export function gradePara(proporcao: string, fichas = FICHAS): Grade {
  const [a, b] = proporcao.split(':').map(Number);
  if (!(a > 0 && b > 0)) throw Error('Proporção inválida.');
  const alvo = a / b;
  let melhor = {c: 20, erro: Infinity, usadas: 0};
  for (let c = 8; c <= Math.floor(fichas / 8); c++) {
    const l = Math.floor(fichas / c); if (l < 8) continue;
    const erro = Math.abs(Math.log(c / l / alvo)), usadas = c * l;
    if (erro < melhor.erro - 1e-9 || (Math.abs(erro - melhor.erro) <= 1e-9 && usadas > melhor.usadas)) melhor = {c, erro, usadas};
  }
  const colunas = melhor.c, linhas = Math.floor(fichas / colunas), largura = colunas * PX, altura = linhas * PX;
  let fw = largura, fh = altura;
  if (largura / altura > alvo) fw = Math.round(altura * alvo); else fh = Math.round(largura / alvo);
  return {proporcao, fichas, colunas, linhas, largura, altura, final: {largura: fw, altura: fh, x: Math.floor((largura - fw) / 2), y: Math.floor((altura - fh) / 2)}};
}

/** Posições (t, h, w) das fichas: imagem primeiro (linha a linha), depois texto, como no arquivo. */
export function posicoes(n: number, colunas: number, fichas = FICHAS) {
  const p = new Int32Array(n * 3);
  for (let i = 0; i < n; i++) {
    if (i < fichas) { p[i * 3] = T_IMAGEM; p[i * 3 + 1] = Math.floor(i / colunas); p[i * 3 + 2] = i % colunas; }
    else p[i * 3] = T_TEXTO + (i - fichas);
  }
  return p;
}

/** Tabelas seno e cosseno [n x 64] float32, com a mesma conta do Z-Image (ângulo em double, arredondado para float32). */
export function tabelas(n: number, colunas: number, fichas = FICHAS) {
  const pos = posicoes(n, colunas, fichas), sen = new Float32Array(n * LARGURA_ROPE), cos = new Float32Array(n * LARGURA_ROPE);
  const freq: number[] = [], eixo: number[] = [];
  EIXOS.forEach((d, e) => { for (let j = 0; j < d / 2; j++) { freq.push(1 / Math.pow(THETA, (2 * j) / d)); eixo.push(e); } });
  for (let i = 0; i < n; i++) for (let k = 0; k < LARGURA_ROPE; k++) {
    const ang = Math.fround(pos[i * 3 + eixo[k]] * freq[k]);
    sen[i * LARGURA_ROPE + k] = Math.sin(ang); cos[i * LARGURA_ROPE + k] = Math.cos(ang);
  }
  return {sen, cos};
}

/** Bytes (little-endian) das duas tabelas seguidas, como ficam no arquivo. */
export function bytesTabelas(n: number, colunas: number, fichas = FICHAS) {
  const {sen, cos} = tabelas(n, colunas, fichas), out = new Uint8Array(2 * bytesTabela(n)), v = new DataView(out.buffer);
  sen.forEach((x, i) => v.setFloat32(i * 4, x, true));
  cos.forEach((x, i) => v.setFloat32(bytesTabela(n) + i * 4, x, true));
  return out;
}

/** Qual grade (colunas) está gravada nestes bytes, entre as candidatas; null se nenhuma confere. */
export function detectarColunas(bytes: Uint8Array, n: number, candidatas: number[], fichas = FICHAS) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), total = 2 * n * LARGURA_ROPE;
  if (bytes.byteLength !== total * 4) throw Error('Tabela de posição com tamanho errado.');
  for (const c of candidatas) {
    const {sen, cos} = tabelas(n, c, fichas);
    let ok = true;
    for (let i = 0; i < total && ok; i += 3) {
      const e = i < n * LARGURA_ROPE ? sen[i] : cos[i - n * LARGURA_ROPE];
      if (Math.abs(v.getFloat32(i * 4, true) - e) > 1e-5) ok = false;
    }
    if (ok) return c;
  }
  return null;
}

export interface ArquivosRope {
  ler(parte: string, deslocamento: number, bytes: number): Promise<Uint8Array>;
  gravar(parte: string, deslocamento: number, dados: Uint8Array): Promise<void>;
  /** Cópia exata das tabelas originais (20 colunas), guardada antes da primeira troca, para voltar ao arquivo original. */
  lerCopia(parte: string): Promise<Uint8Array | null>;
  gravarCopia(parte: string, dados: Uint8Array): Promise<void>;
}

export const COLUNAS_CONHECIDAS = [20, ...new Set(['9:16', '16:9', '4:5', '3:4', '5:4', '4:3'].map(p => gradePara(p).colunas))];

/**
 * Deixa x0 e s0..s5 com as posições da grade pedida. Confere o que está gravado antes de trocar (arquivo de outra
 * versão ou estragado: erro, nada é gravado nele). Para voltar às 20 colunas usa a cópia original exata,
 * então o SHA-256 do arquivo volta a conferir.
 */
export async function prepararGrade(io: ArquivosRope, colunas: number) {
  if (colunas * Math.floor(FICHAS / colunas) < 1) throw Error('Grade inválida.');
  const candidatas = [...new Set([colunas, ...COLUNAS_CONHECIDAS])];
  let trocados = 0;
  for (const [parte, r] of Object.entries(ROPE_ZIMAGE)) {
    const tam = 2 * bytesTabela(r.n), atual = await io.ler(parte, r.deslocamento, tam), c = detectarColunas(atual, r.n, candidatas);
    if (c === null) throw Error('O arquivo ' + parte + '.tflite não tem as tabelas de posição esperadas. Baixe o motor de novo.');
    if (c === colunas) continue;
    let copia = await io.lerCopia(parte);
    if (!copia && c === 20) { await io.gravarCopia(parte, atual); copia = atual; }
    await io.gravar(parte, r.deslocamento, colunas === 20 && copia ? copia : bytesTabelas(r.n, colunas));
    trocados++;
  }
  return trocados;
}
