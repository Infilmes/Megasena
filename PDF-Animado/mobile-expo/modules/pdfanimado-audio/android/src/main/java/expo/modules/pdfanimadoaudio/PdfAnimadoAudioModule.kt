// PDF Animado: extrai o som de um arquivo local (vídeo MP4/MKV/3GP/WebM ou áudio) para WAV PCM 16 bits,
// 16 kHz, mono, no próprio aparelho Android. MediaExtractor separa a pista de som, MediaCodec decodifica
// (AAC, MP3, Opus, Vorbis, FLAC... conforme o aparelho), os canais são somados num só e a taxa é
// convertida por média de blocos. O WAV serve de entrada para o reconhecimento de fala. Tudo local, sem rede.
package expo.modules.pdfanimadoaudio

import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.concurrent.thread

class AudioErro(mensagem: String, causa: Throwable? = null) : CodedException("ERR_PDFANIMADO_AUDIO", mensagem, causa)

private const val TAXA_SAIDA = 16000
private const val TIMEOUT_US = 10_000L
private const val LIMITE_DADOS = 0xFFFF_FF00L - 44

class PdfAnimadoAudioModule : Module() {
  @Volatile private var cancelado = false

  override fun definition() = ModuleDefinition {
    Name("PdfAnimadoAudio")

    AsyncFunction("extractSpeechWav") { entrada: String, saida: String, promise: Promise ->
      cancelado = false
      thread(name = "pdfanimado-audio") {
        val origem = try { arquivo(entrada) } catch (e: Throwable) { promise.reject(AudioErro("Arquivo de origem inválido.", e)); return@thread }
        val destino = try { arquivo(saida) } catch (e: Throwable) { promise.reject(AudioErro("Destino do áudio inválido.", e)); return@thread }
        try {
          val bytesDados = extrair(origem, destino)
          promise.resolve(mapOf(
            "uri" to Uri.fromFile(destino).toString(),
            "bytes" to (bytesDados + 44).toDouble(),
            "duracaoMs" to bytesDados / 2.0 / TAXA_SAIDA * 1000.0,
          ))
        } catch (e: Throwable) {
          try { destino.delete() } catch (_: Throwable) {}
          promise.reject(if (e is CodedException) e else AudioErro(e.message ?: "Falha ao extrair o som.", e))
        }
      }
    }

    Function("cancel") { cancelado = true }
  }

  private fun arquivo(uri: String): File {
    val u = Uri.parse(uri)
    require(u.scheme == "file" && u.path != null)
    return File(u.path!!)
  }

  private fun extrair(origem: File, destino: File): Long {
    if (!origem.exists()) throw AudioErro("Arquivo de origem não encontrado.")
    val ext = MediaExtractor()
    try {
      ext.setDataSource(origem.absolutePath)
      val pista = (0 until ext.trackCount).firstOrNull { ext.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true }
        ?: throw AudioErro("Este arquivo não tem som para gerar a legenda.")
      ext.selectTrack(pista)
      val formato = ext.getTrackFormat(pista)
      val mime = formato.getString(MediaFormat.KEY_MIME)!!
      val dec = try { MediaCodec.createDecoderByType(mime) } catch (e: Throwable) { throw AudioErro("Este aparelho não decodifica o som deste arquivo ($mime).", e) }
      destino.parentFile?.mkdirs()
      val saida = BufferedOutputStream(FileOutputStream(destino), 1 shl 16)
      var bytesDados = 0L
      try {
        saida.write(ByteArray(44)) // cabeçalho reescrito no fim
        dec.configure(formato, null, null, 0)
        dec.start()
        var taxa = formato.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        var canais = formato.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        var flutuante = false
        val info = MediaCodec.BufferInfo()
        var fimEntrada = false
        var fim = false
        // Conversão de taxa por média: cada amostra de saída é a média das amostras de origem que caem nela.
        var origemLidas = 0L
        var saidaAtual = 0L
        var soma = 0.0
        var conta = 0
        val bloco = ByteBuffer.allocate(8192).order(ByteOrder.LITTLE_ENDIAN)
        var ultimo = 0.0
        // Taxa de origem menor que 16 kHz: a amostra sem origem própria repete a anterior.
        fun emitir() {
          val v = (if (conta == 0) ultimo else soma / conta).coerceIn(-1.0, 1.0)
          ultimo = v
          bloco.putShort((v * 32767.0).toInt().toShort())
          bytesDados += 2
          if (bytesDados > LIMITE_DADOS) throw AudioErro("Som longo demais para um único arquivo WAV.")
          if (!bloco.hasRemaining()) { saida.write(bloco.array(), 0, bloco.position()); bloco.clear() }
          soma = 0.0; conta = 0
        }
        try {
          while (!fim) {
            if (cancelado) throw AudioErro("Geração da legenda cancelada.")
            if (!fimEntrada) {
              val i = dec.dequeueInputBuffer(TIMEOUT_US)
              if (i >= 0) {
                val b = dec.getInputBuffer(i)!!
                val n = ext.readSampleData(b, 0)
                if (n < 0) {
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
              flutuante = f.containsKey(MediaFormat.KEY_PCM_ENCODING) && f.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT
            } else if (o >= 0) {
              val buf = dec.getOutputBuffer(o)
              if (buf != null && info.size > 0 && taxa > 0 && canais > 0) {
                buf.position(info.offset)
                buf.limit(info.offset + info.size)
                val dados = buf.slice().order(ByteOrder.nativeOrder())
                val bytesPorAmostra = if (flutuante) 4 else 2
                val nQuadros = info.size / (bytesPorAmostra * canais)
                for (k in 0 until nQuadros) {
                  var mono = 0.0
                  for (c in 0 until canais) mono += amostra(dados, k * canais + c, flutuante)
                  mono /= canais
                  val alvo = origemLidas * TAXA_SAIDA / taxa
                  while (saidaAtual < alvo) { emitir(); saidaAtual++ }
                  soma += mono; conta++
                  origemLidas++
                }
              }
              dec.releaseOutputBuffer(o, false)
              if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) fim = true
            }
          }
          if (conta > 0) emitir()
          if (bloco.position() > 0) saida.write(bloco.array(), 0, bloco.position())
        } finally {
          try { dec.stop() } catch (_: Throwable) {}
          dec.release()
        }
      } finally {
        saida.close()
      }
      if (bytesDados <= 0) throw AudioErro("Este arquivo não tem som para gerar a legenda.")
      RandomAccessFile(destino, "rw").use { it.seek(0); it.write(cabecalhoWav(bytesDados.toInt())) }
      return bytesDados
    } finally {
      ext.release()
    }
  }

  /** Amostra normalizada em -1..1. */
  private fun amostra(b: ByteBuffer, indice: Int, flutuante: Boolean): Double =
    if (flutuante) b.getFloat(indice * 4).toDouble() else b.getShort(indice * 2) / 32768.0
}

/** Cabeçalho RIFF/WAVE de 44 bytes: PCM 16 bits, mono, 16 kHz, little-endian. */
private fun cabecalhoWav(bytesDados: Int): ByteArray {
  val b = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)
  b.put("RIFF".toByteArray(Charsets.US_ASCII)); b.putInt(36 + bytesDados)
  b.put("WAVE".toByteArray(Charsets.US_ASCII))
  b.put("fmt ".toByteArray(Charsets.US_ASCII)); b.putInt(16); b.putShort(1); b.putShort(1)
  b.putInt(TAXA_SAIDA); b.putInt(TAXA_SAIDA * 2); b.putShort(2); b.putShort(16)
  b.put("data".toByteArray(Charsets.US_ASCII)); b.putInt(bytesDados)
  return b.array()
}
