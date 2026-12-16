// PDF Animado: exportação de vídeo MP4 no Android.
// 1) snapshotView: desenha a View da animação num Bitmap e grava JPEG.
// 2) encode: MediaCodec H.264 (entrada YUV pelo Image da entrada do codificador) + AAC;
//    os trechos de áudio são decodificados, reamostrados para 44,1 kHz estéreo e somados num
//    arquivo PCM mapeado em memória (não ocupa a RAM inteira), depois codificados em AAC.
//    MediaMuxer grava o MP4. Tudo local, sem rede.
package expo.modules.pdfanimadovideo

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import android.net.Uri
import android.view.View
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import java.io.FileOutputStream
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.ShortBuffer
import java.nio.channels.FileChannel
import kotlin.concurrent.thread
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.roundToLong

class TrechoAudio : Record {
  @Field var uri: String = ""
  @Field var inicioMs: Double = 0.0
  @Field var deMs: Double = 0.0
  @Field var ateMs: Double = 0.0
  @Field var volume: Double = 1.0
}

class TrabalhoVideo : Record {
  @Field var quadros: List<String> = emptyList()
  @Field var fps: Int = 30
  @Field var largura: Int = 720
  @Field var altura: Int = 1280
  @Field var bitrate: Int = 4_000_000
  @Field var audio: List<TrechoAudio> = emptyList()
  @Field var duracaoMs: Double = 0.0
  @Field var saida: String = ""
}

class VideoErro(mensagem: String, causa: Throwable? = null) : CodedException("ERR_PDFANIMADO_VIDEO", mensagem, causa)

private const val TAXA = 44100
private const val CANAIS = 2
private const val TIMEOUT_US = 10_000L

class PdfAnimadoVideoModule : Module() {
  @Volatile private var cancelado = false

  override fun definition() = ModuleDefinition {
    Name("PdfAnimadoVideo")
    Events("onProgress")

    AsyncFunction("snapshotView") { viewTag: Int, saida: String, qualidade: Double ->
      val view = appContext.findView<View>(viewTag) ?: throw VideoErro("Área da animação não encontrada.")
      if (view.width < 1 || view.height < 1) throw VideoErro("Área da animação sem tamanho.")
      val destino = arquivo(saida)
      val bmp = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
      try {
        val canvas = Canvas(bmp)
        canvas.drawColor(Color.BLACK)
        view.draw(canvas)
        FileOutputStream(destino).use { out ->
          if (!bmp.compress(Bitmap.CompressFormat.JPEG, (min(1.0, max(0.5, qualidade)) * 100).roundToInt(), out)) {
            throw VideoErro("Não foi possível gravar o quadro.")
          }
        }
        mapOf("largura" to bmp.width, "altura" to bmp.height)
      } finally {
        bmp.recycle()
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("encode") { job: TrabalhoVideo, promise: Promise ->
      cancelado = false
      thread(name = "pdfanimado-video") {
        val saida = try { arquivo(job.saida) } catch (e: Throwable) { promise.reject(VideoErro("Destino do vídeo inválido.", e)); return@thread }
        try {
          if (job.quadros.isEmpty()) throw VideoErro("Nenhum quadro para o vídeo.")
          if (job.largura % 2 != 0 || job.altura % 2 != 0) throw VideoErro("Tamanho do vídeo precisa ser par.")
          if (saida.exists()) saida.delete()
          gravar(job, saida)
          if (!saida.exists() || saida.length() <= 0) throw VideoErro("O vídeo ficou vazio.")
          promise.resolve(mapOf("uri" to Uri.fromFile(saida).toString(), "bytes" to saida.length().toDouble(), "duracaoMs" to job.duracaoMs))
        } catch (e: Throwable) {
          saida.delete()
          promise.reject(if (e is CodedException) e else VideoErro(e.message ?: "Falha ao montar o vídeo.", e))
        }
      }
    }

    Function("cancel") {
      cancelado = true
    }
  }

  private fun arquivo(uri: String): File {
    val u = Uri.parse(uri)
    if (u.scheme != "file" || u.path.isNullOrEmpty()) throw VideoErro("Caminho fora do aparelho: $uri")
    return File(u.path!!)
  }

  private fun progresso(etapa: String, feito: Int, total: Int) {
    sendEvent("onProgress", mapOf("etapa" to etapa, "feito" to feito, "total" to total))
  }

  private fun gravar(job: TrabalhoVideo, saida: File) {
    val duracaoUs = (job.duracaoMs * 1000).roundToLong()
    // Áudio primeiro (o MediaMuxer precisa conhecer todas as faixas antes de começar).
    val audio = if (job.audio.isEmpty()) null else misturarECodificar(job, duracaoUs)
    val muxer = MediaMuxer(saida.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
    var iniciado = false
    try {
      val formato = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, job.largura, job.altura).apply {
        setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
        setInteger(MediaFormat.KEY_BIT_RATE, job.bitrate)
        setInteger(MediaFormat.KEY_FRAME_RATE, job.fps)
        setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 2)
      }
      val codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC)
      codec.configure(formato, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
      codec.start()
      var pistaVideo = -1
      val info = MediaCodec.BufferInfo()
      val pixels = IntArray(job.largura * job.altura)
      val total = job.quadros.size
      var enviado = 0
      var fimEnviado = false
      var fimRecebido = false
      try {
        while (!fimRecebido) {
          if (cancelado) throw VideoErro("Exportação cancelada.")
          if (!fimEnviado) {
            val i = codec.dequeueInputBuffer(TIMEOUT_US)
            if (i >= 0) {
              if (enviado < total) {
                val pts = enviado * 1_000_000L / job.fps
                carregarQuadro(job.quadros[enviado], job.largura, job.altura, pixels)
                val imagem = codec.getInputImage(i) ?: throw VideoErro("Codificador sem entrada de imagem.")
                val tamanho = YuvEscrita.escrever(imagem, pixels, job.largura, job.altura)
                codec.queueInputBuffer(i, 0, tamanho, pts, 0)
                enviado++
                if (enviado % 5 == 0 || enviado == total) progresso("video", enviado, total)
              } else {
                codec.queueInputBuffer(i, 0, 0, max(0L, duracaoUs - 1), MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                fimEnviado = true
              }
            }
          }
          val o = codec.dequeueOutputBuffer(info, TIMEOUT_US)
          when {
            o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
              pistaVideo = muxer.addTrack(codec.outputFormat)
              val pistaAudio = audio?.let { muxer.addTrack(it.formato) }
              muxer.start()
              iniciado = true
              if (audio != null && pistaAudio != null) {
                val ai = MediaCodec.BufferInfo()
                audio.amostras.forEach { a ->
                  ai.set(0, a.dados.size, a.pts, a.flags)
                  muxer.writeSampleData(pistaAudio, ByteBuffer.wrap(a.dados), ai)
                }
              }
            }
            o >= 0 -> {
              val buf = codec.getOutputBuffer(o)
              if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) info.size = 0
              if (info.size > 0 && buf != null && iniciado) {
                buf.position(info.offset)
                buf.limit(info.offset + info.size)
                muxer.writeSampleData(pistaVideo, buf, info)
              }
              codec.releaseOutputBuffer(o, false)
              if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) fimRecebido = true
            }
          }
        }
      } finally {
        try { codec.stop() } catch (_: Throwable) {}
        codec.release()
      }
    } finally {
      if (iniciado) muxer.stop()
      muxer.release()
    }
  }

  /** Decodifica o quadro (PNG/JPEG) e preenche `pixels` (ARGB) no tamanho do vídeo, preenchendo a área sem deformar. */
  private fun carregarQuadro(caminho: String, w: Int, h: Int, pixels: IntArray) {
    val origem = BitmapFactory.decodeFile(arquivo(caminho).absolutePath) ?: throw VideoErro("Quadro ausente: $caminho")
    val destino = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    try {
      val c = Canvas(destino)
      c.drawColor(Color.BLACK)
      val escala = max(w.toFloat() / origem.width, h.toFloat() / origem.height)
      val m = Matrix()
      m.postScale(escala, escala)
      m.postTranslate((w - origem.width * escala) / 2f, (h - origem.height * escala) / 2f)
      c.drawBitmap(origem, m, Paint(Paint.FILTER_BITMAP_FLAG))
      destino.getPixels(pixels, 0, w, 0, 0, w, h)
    } finally {
      origem.recycle()
      destino.recycle()
    }
  }

  private class Amostra(val dados: ByteArray, val pts: Long, val flags: Int)
  private class AudioPronto(val formato: MediaFormat, val amostras: List<Amostra>)

  /** Mistura os trechos num PCM 16 bits estéreo 44,1 kHz (arquivo mapeado) e codifica em AAC. */
  private fun misturarECodificar(job: TrabalhoVideo, duracaoUs: Long): AudioPronto? {
    val quadrosAudio = ((duracaoUs * TAXA) / 1_000_000L).toInt()
    val temp = File.createTempFile("pdfanimado-mix", ".pcm")
    try {
      RandomAccessFile(temp, "rw").use { raf ->
        raf.setLength(quadrosAudio.toLong() * CANAIS * 2)
        val mapa = raf.channel.map(FileChannel.MapMode.READ_WRITE, 0, raf.length()).order(ByteOrder.LITTLE_ENDIAN)
        val mix = mapa.asShortBuffer()
        var algum = false
        job.audio.forEachIndexed { n, t ->
          if (cancelado) throw VideoErro("Exportação cancelada.")
          if (somarTrecho(t, mix, quadrosAudio)) algum = true
          progresso("audio", n + 1, job.audio.size + 1)
        }
        if (!algum) return null
        return codificarAAC(mix, quadrosAudio)
      }
    } finally {
      temp.delete()
    }
  }

  private fun somarTrecho(t: TrechoAudio, mix: ShortBuffer, quadrosAudio: Int): Boolean {
    val arq = try { arquivo(t.uri) } catch (_: Throwable) { return false }
    if (!arq.exists()) return false
    val ext = MediaExtractor()
    try {
      ext.setDataSource(arq.absolutePath)
      val pista = (0 until ext.trackCount).firstOrNull { ext.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true } ?: return false
      ext.selectTrack(pista)
      val formato = ext.getTrackFormat(pista)
      val deUs = (t.deMs * 1000).roundToLong()
      val ateUs = (t.ateMs * 1000).roundToLong()
      val inicioQuadro = (t.inicioMs * TAXA / 1000.0)
      ext.seekTo(deUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
      val dec = MediaCodec.createDecoderByType(formato.getString(MediaFormat.KEY_MIME)!!)
      dec.configure(formato, null, null, 0)
      dec.start()
      var taxa = formato.getInteger(MediaFormat.KEY_SAMPLE_RATE)
      var canais = formato.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
      var flutuante = false
      val info = MediaCodec.BufferInfo()
      var fimEntrada = false
      var fim = false
      val volume = t.volume.toFloat().coerceIn(0f, 1f)
      try {
        while (!fim) {
          if (cancelado) throw VideoErro("Exportação cancelada.")
          if (!fimEntrada) {
            val i = dec.dequeueInputBuffer(TIMEOUT_US)
            if (i >= 0) {
              val b = dec.getInputBuffer(i)!!
              val n = ext.readSampleData(b, 0)
              if (n < 0 || ext.sampleTime > ateUs) {
                dec.queueInputBuffer(i, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                fimEntrada = true
              } else {
                dec.queueInputBuffer(i, 0, n, ext.sampleTime, 0)
                ext.advance()
              }
            }
          }
          val o = dec.dequeueOutputBuffer(info, TIMEOUT_US)
          if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
            val f = dec.outputFormat
            taxa = f.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            canais = f.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            flutuante = f.containsKey(MediaFormat.KEY_PCM_ENCODING) && f.getInteger(MediaFormat.KEY_PCM_ENCODING) == android.media.AudioFormat.ENCODING_PCM_FLOAT
          } else if (o >= 0) {
            val buf = dec.getOutputBuffer(o)
            if (buf != null && info.size > 0) {
              buf.position(info.offset)
              buf.limit(info.offset + info.size)
              val dados = buf.slice().order(ByteOrder.nativeOrder())
              val bytesPorAmostra = if (flutuante) 4 else 2
              val nQuadros = info.size / (bytesPorAmostra * canais)
              for (k in 0 until nQuadros) {
                val ptsUs = info.presentationTimeUs + k * 1_000_000L / taxa
                if (ptsUs < deUs || ptsUs >= ateUs) continue
                val destino = (inicioQuadro + (ptsUs - deUs) * TAXA / 1_000_000.0).roundToInt()
                // Reamostragem simples: cada quadro de origem cobre TAXA/taxa quadros de destino.
                val passos = max(1, (TAXA.toDouble() / taxa).roundToInt())
                val brutoEsq = amostra(dados, k * canais, flutuante)
                val brutoDir = if (canais > 1) amostra(dados, k * canais + 1, flutuante) else brutoEsq
                val esq = brutoEsq * volume
                val dir = brutoDir * volume
                for (p in 0 until passos) {
                  val q = destino + p
                  if (q < 0 || q >= quadrosAudio) continue
                  somar(mix, q * 2, esq)
                  somar(mix, q * 2 + 1, dir)
                }
              }
            }
            dec.releaseOutputBuffer(o, false)
            if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) fim = true
          }
        }
      } finally {
        try { dec.stop() } catch (_: Throwable) {}
        dec.release()
      }
      return true
    } catch (e: VideoErro) {
      throw e
    } catch (_: Throwable) {
      return false // arquivo sem som decodificável: o vídeo segue sem essa faixa
    } finally {
      ext.release()
    }
  }

  /** Amostra normalizada em -1..1. */
  private fun amostra(b: ByteBuffer, indice: Int, flutuante: Boolean): Float =
    if (flutuante) b.getFloat(indice * 4) else b.getShort(indice * 2) / 32768f

  private fun somar(mix: ShortBuffer, i: Int, v: Float) {
    val s = mix.get(i) + (v * 32767f).roundToInt()
    mix.put(i, s.coerceIn(-32768, 32767).toShort())
  }

  private fun codificarAAC(mix: ShortBuffer, quadrosAudio: Int): AudioPronto {
    val formato = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, TAXA, CANAIS).apply {
      setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
      setInteger(MediaFormat.KEY_BIT_RATE, 160_000)
      setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384)
    }
    val enc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
    enc.configure(formato, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
    enc.start()
    val amostras = ArrayList<Amostra>()
    var saidaFormato: MediaFormat? = null
    val info = MediaCodec.BufferInfo()
    var lido = 0
    var fimEntrada = false
    var fim = false
    try {
      while (!fim) {
        if (cancelado) throw VideoErro("Exportação cancelada.")
        if (!fimEntrada) {
          val i = enc.dequeueInputBuffer(TIMEOUT_US)
          if (i >= 0) {
            val b = enc.getInputBuffer(i)!!.order(ByteOrder.LITTLE_ENDIAN)
            b.clear()
            val cabe = min(b.capacity() / (2 * CANAIS), quadrosAudio - lido)
            val pts = lido * 1_000_000L / TAXA
            if (cabe <= 0) {
              enc.queueInputBuffer(i, 0, 0, pts, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              fimEntrada = true
            } else {
              for (k in 0 until cabe * CANAIS) b.putShort(mix.get(lido * CANAIS + k))
              enc.queueInputBuffer(i, 0, cabe * CANAIS * 2, pts, 0)
              lido += cabe
            }
          }
        }
        val o = enc.dequeueOutputBuffer(info, TIMEOUT_US)
        if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
          saidaFormato = enc.outputFormat
        } else if (o >= 0) {
          val buf = enc.getOutputBuffer(o)
          if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0 && info.size > 0 && buf != null) {
            val dados = ByteArray(info.size)
            buf.position(info.offset)
            buf.get(dados, 0, info.size)
            amostras.add(Amostra(dados, info.presentationTimeUs, info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM.inv()))
          }
          enc.releaseOutputBuffer(o, false)
          if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) fim = true
        }
      }
    } finally {
      try { enc.stop() } catch (_: Throwable) {}
      enc.release()
    }
    return AudioPronto(saidaFormato ?: throw VideoErro("Codificador AAC sem formato."), amostras)
  }
}
