// Legenda pela fala no aparelho (Parakeet) no Android: funciona sem internet e sem o serviço de fala do sistema.
package expo.modules.pdfanimadolegenda

import androidx.core.os.bundleOf
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors

class LegendaErro(m: String) : CodedException("ERR_PDFANIMADO_LEGENDA", m, null)

interface AvisoProgresso { fun progresso(fracao: Double) }

object LegendaNativa {
  // Mesma escolha das vozes: aparelho com as instruções novas usa a versão mais rápida.
  private fun novo(): Boolean = try {
    val f = java.io.File("/proc/cpuinfo").readLines().filter { it.startsWith("Features") }
    f.isNotEmpty() && f.all { l -> val t = l.substringAfter(':').trim().split(' '); "asimddp" in t && "fphp" in t && "asimdhp" in t }
  } catch (e: Exception) { false }
  init {
    val rapida = novo() && try { System.loadLibrary("pdfanimado_legenda_rapida"); true } catch (e: UnsatisfiedLinkError) { false }
    if (!rapida) System.loadLibrary("pdfanimado_legenda")
  }
  external fun transcrever(modelo: ByteArray, wav: ByteArray, threads: Int, aviso: AvisoProgresso): ByteArray
  external fun cancelar()
}

class PdfAnimadoLegendaModule : Module() {
  private val fila = Executors.newSingleThreadExecutor()
  override fun definition() = ModuleDefinition {
    Name("PdfAnimadoLegenda")
    Events("progresso")
    AsyncFunction("transcrever") { modelo: String, wav: String, threads: Int, promise: Promise ->
      fila.execute {
        try {
          val r = LegendaNativa.transcrever(modelo.toByteArray(), wav.toByteArray(), threads, object : AvisoProgresso {
            override fun progresso(fracao: Double) { sendEvent("progresso", bundleOf("fracao" to fracao)) }
          })
          val t = String(r, 1, r.size - 1, Charsets.UTF_8)
          if (r[0] == 1.toByte()) promise.resolve(t) else promise.reject(LegendaErro(t))
        } catch (e: Throwable) { promise.reject(LegendaErro(e.message ?: e.toString())) }
      }
      Unit
    }
    Function("cancelar") { LegendaNativa.cancelar() }
    OnDestroy { LegendaNativa.cancelar(); fila.shutdown() }
  }
}
