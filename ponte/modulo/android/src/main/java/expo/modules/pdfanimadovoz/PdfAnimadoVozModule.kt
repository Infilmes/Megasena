// Vozes no aparelho (ZONOS3-Mini) no Android. As chamadas correm uma por vez numa linha própria, fora da tela.
package expo.modules.pdfanimadovoz

import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors

class VozErro(m: String) : CodedException("ERR_PDFANIMADO_VOZ", m, null)

object VozNativa {
  // Aparelho com as instruções novas (quase todos desde 2018) usa a versão ~2x mais rápida; os antigos, a comum.
  private fun novo(): Boolean = try {
    val f = java.io.File("/proc/cpuinfo").readLines().filter { it.startsWith("Features") }
    f.isNotEmpty() && f.all { l -> val t = l.substringAfter(':').trim().split(' '); "asimddp" in t && "fphp" in t && "asimdhp" in t }
  } catch (e: Exception) { false }
  init {
    val rapida = novo() && try { System.loadLibrary("pdfanimado_voz_rapida"); true } catch (e: UnsatisfiedLinkError) { false }
    if (!rapida) System.loadLibrary("pdfanimado_voz")
  }
  external fun abrir(motor: ByteArray, decodificador: ByteArray, threads: Int, economia: Boolean): ByteArray?
  external fun falar(texto: ByteArray, voz: ByteArray, semente: Int, ritmo: Double, saida: ByteArray, segundos: DoubleArray): ByteArray?
  external fun cancelar()
  external fun fechar()
  external fun aberto(): Boolean
}

class PdfAnimadoVozModule : Module() {
  private val fila = Executors.newSingleThreadExecutor()
  private fun correr(promise: Promise, f: () -> Any?) = fila.execute {
    try { promise.resolve(f()) } catch (e: CodedException) { promise.reject(e) } catch (e: Throwable) { promise.reject(VozErro(e.message ?: e.toString())) }
  }
  private fun ok(erro: ByteArray?) { if (erro != null) throw VozErro(String(erro, Charsets.UTF_8)) }

  override fun definition() = ModuleDefinition {
    Name("PdfAnimadoVoz")
    AsyncFunction("abrir") { motor: String, decodificador: String, threads: Int, economia: Boolean, promise: Promise ->
      correr(promise) { ok(VozNativa.abrir(motor.toByteArray(), decodificador.toByteArray(), threads, economia)); null }
    }
    AsyncFunction("falar") { texto: String, voz: String, semente: Int, ritmo: Double, saida: String, promise: Promise ->
      correr(promise) {
        val s = DoubleArray(1); val t0 = System.nanoTime()
        ok(VozNativa.falar(texto.toByteArray(), voz.toByteArray(), semente, ritmo, saida.toByteArray(), s))
        mapOf("segundosDeFala" to s[0], "segundosGerando" to (System.nanoTime() - t0) / 1e9)
      }
    }
    Function("cancelar") { VozNativa.cancelar() }
    AsyncFunction("fechar") { promise: Promise -> VozNativa.cancelar(); correr(promise) { VozNativa.fechar(); null } }
    OnDestroy { VozNativa.cancelar(); fila.execute { VozNativa.fechar() }; fila.shutdown() }
  }
}
