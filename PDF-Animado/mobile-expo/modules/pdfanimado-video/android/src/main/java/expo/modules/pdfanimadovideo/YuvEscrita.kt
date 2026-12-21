package expo.modules.pdfanimadovideo

import android.media.Image

/**
 * Converte ARGB (Bitmap.getPixels) para YUV 4:2:0 (BT.601, faixa limitada) e escreve nos planos
 * do Image de entrada do codificador, respeitando rowStride/pixelStride de cada aparelho
 * (funciona tanto para I420 quanto para NV12/NV21).
 */
internal object YuvEscrita {
  fun escrever(imagem: Image, argb: IntArray, w: Int, h: Int): Int {
    val planos = imagem.planes
    val y = planos[0]
    val u = planos[1]
    val v = planos[2]
    val yBuf = y.buffer
    val uBuf = u.buffer
    val vBuf = v.buffer
    for (linha in 0 until h) {
      val base = linha * y.rowStride
      for (col in 0 until w) {
        val c = argb[linha * w + col]
        val r = (c shr 16) and 0xff
        val g = (c shr 8) and 0xff
        val b = c and 0xff
        yBuf.put(base + col * y.pixelStride, luma(r, g, b).toByte())
      }
    }
    for (linha in 0 until h / 2) {
      for (col in 0 until w / 2) {
        // Média do bloco 2×2 para a crominância.
        var r = 0
        var g = 0
        var b = 0
        for (dy in 0..1) for (dx in 0..1) {
          val c = argb[(linha * 2 + dy) * w + col * 2 + dx]
          r += (c shr 16) and 0xff
          g += (c shr 8) and 0xff
          b += c and 0xff
        }
        r /= 4
        g /= 4
        b /= 4
        uBuf.put(linha * u.rowStride + col * u.pixelStride, cb(r, g, b).toByte())
        vBuf.put(linha * v.rowStride + col * v.pixelStride, cr(r, g, b).toByte())
      }
    }
    return w * h * 3 / 2
  }

  fun luma(r: Int, g: Int, b: Int) = (((66 * r + 129 * g + 25 * b + 128) shr 8) + 16).coerceIn(0, 255)
  fun cb(r: Int, g: Int, b: Int) = (((-38 * r - 74 * g + 112 * b + 128) shr 8) + 128).coerceIn(0, 255)
  fun cr(r: Int, g: Int, b: Int) = (((112 * r - 94 * g - 18 * b + 128) shr 8) + 128).coerceIn(0, 255)
}
