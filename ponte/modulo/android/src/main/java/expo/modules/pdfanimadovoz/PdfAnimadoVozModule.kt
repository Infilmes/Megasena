// Vozes no aparelho (ZONOS3-Mini) no Android. As chamadas correm uma por vez numa linha própria, fora da tela.
package expo.modules.pdfanimadovoz

import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors

class VozErro(m: String) : CodedException("ERR_PDFANIMADO_VOZ", m, null)

object VozNativa {
  init { System.loadLibrary("pdfanimado_voz") }
  external fun abrir(motor: ByteArray, decodificador: ByteArray, threads: Int): ByteArray?
  external fun falar(texto: ByteArray, voz: ByteArray, semente: Int, saida: ByteArray, segundos: DoubleArray): ByteArray?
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
    AsyncFunction("abrir") { motor: String, decodificador: String, threads: Int, promise: Promise ->
      correr(promise) { ok(VozNativa.abrir(motor.toByteArray(), decodificador.toByteArray(), threads)); null }
    }
    AsyncFunction("falar") { texto: String, voz: String, semente: Int, saida: String, promise: Promise ->
      correr(promise) {
        val s = DoubleArray(1); val t0 = System.nanoTime()
        ok(VozNativa.falar(texto.toByteArray(), voz.toByteArray(), semente, saida.toByteArray(), s))
        mapOf("segundosDeFala" to s[0], "segundosGerando" to (System.nanoTime() - t0) / 1e9)
      }
    }
    Function("cancelar") { VozNativa.cancelar() }
    AsyncFunction("fechar") { promise: Promise -> VozNativa.cancelar(); correr(promise) { VozNativa.fechar(); null } }
    OnDestroy { VozNativa.cancelar(); fila.execute { VozNativa.fechar() }; fila.shutdown() }
  }
}
