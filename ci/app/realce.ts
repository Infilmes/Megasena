// Aprimorar do Ilustrar: amplia a imagem 4 vezes (320 -> 1280 px) com o Real-ESRGAN General x4v3
// (xinntao/Real-ESRGAN, BSD-3-Clause; arquivo TFLite exportado pela Qualcomm AI Hub, entrada fixa de 128 x 128 px).
// A imagem é dividida em blocos de 128 px com 16 px de margem espelhada, cada bloco é ampliado, e só o miolo
// de cada bloco ampliado é colado no resultado (sem emendas visíveis). TypeScript puro: o intérprete entra injetado
// (react-native-fast-tflite no celular; TF Lite no teste do computador).

export const ESCALA = 4, BLOCO = 128, MARGEM = 16;
export type Ampliador = {
  /** Entrada NHWC [1,128,128,3] float 0..1; saída NHWC [1,512,512,3] float 0..1. */
  rodar(bloco: Float32Array): Promise<Float32Array>;
};

const espelho = (i: number, n: number) => { if (n === 1) return 0; const p = 2 * (n - 1); const k = ((i % p) + p) % p; return k < n ? k : p - k; };

/** rgb: largura x altura x 3 (0..1). Devolve (4·largura) x (4·altura) x 3 em bytes 0..255. */
export async function ampliar(rgb: Float32Array, largura: number, altura: number, a: Ampliador, avisar: (feito: number, total: number) => void = () => {}, cancelado: () => boolean = () => false) {
  if (rgb.length !== largura * altura * 3) throw Error('Imagem com tamanho errado para ampliar.');
  const passo = BLOCO - 2 * MARGEM, W = largura * ESCALA, H = altura * ESCALA, out = new Uint8Array(W * H * 3);
  const nx = Math.ceil(largura / passo), ny = Math.ceil(altura / passo), total = nx * ny;
  const bloco = new Float32Array(BLOCO * BLOCO * 3);
  let feito = 0;
  for (let by = 0; by < ny; by++) for (let bx = 0; bx < nx; bx++) {
    if (cancelado()) throw Error('Cancelado.');
    const x0 = bx * passo, y0 = by * passo;
    for (let y = 0; y < BLOCO; y++) {
      const sy = espelho(y0 - MARGEM + y, altura);
      for (let x = 0; x < BLOCO; x++) {
        const sx = espelho(x0 - MARGEM + x, largura), o = (y * BLOCO + x) * 3, i = (sy * largura + sx) * 3;
        bloco[o] = rgb[i]; bloco[o + 1] = rgb[i + 1]; bloco[o + 2] = rgb[i + 2];
      }
    }
    const r = await a.rodar(bloco), S = BLOCO * ESCALA;
    if (r.length !== S * S * 3) throw Error('O ampliador devolveu tamanho inesperado.');
    const h = Math.min(passo, altura - y0), w = Math.min(passo, largura - x0);
    for (let y = 0; y < h * ESCALA; y++) for (let x = 0; x < w * ESCALA; x++) {
      const i = ((MARGEM * ESCALA + y) * S + MARGEM * ESCALA + x) * 3, o = ((y0 * ESCALA + y) * W + x0 * ESCALA + x) * 3;
      for (let c = 0; c < 3; c++) out[o + c] = Math.round(Math.max(0, Math.min(1, r[i + c])) * 255);
    }
    avisar(++feito, total);
  }
  return {largura: W, altura: H, rgb: out};
}
