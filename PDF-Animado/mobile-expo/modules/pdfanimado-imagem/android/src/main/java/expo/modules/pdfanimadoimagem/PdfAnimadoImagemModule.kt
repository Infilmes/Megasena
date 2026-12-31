// Motor de imagem do Ilustrar (stable-diffusion.cpp + Z-Image-Turbo GGUF) no Android.
// gerar() roda numa linha de execução própria; o progresso vai para o JS pelo evento "progresso".
package expo.modules.pdfanimadoimagem

import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ImagemErro(m: String) : CodedException("ERR_PDFANIMADO_IMAGEM", m, null)

object MotorNativo {
  // Escolhe a versão pelo processador: _nova (i8mm), _rapida (dotprod no ARM, AVX2 no Intel) ou a comum, que roda em todos.
  private fun versoes(): List<String> = try {
    val f = java.io.File("/proc/cpuinfo").readLines().filter { it.startsWith("Features") || it.startsWith("flags") }.map { it.substringAfter(':').trim().split(' ').toSet() }
    fun todos(vararg x: String) = f.isNotEmpty() && f.all { t -> x.all { it in t } }
    val arm = todos("asimddp", "fphp", "asimdhp")
    listOfNotNull(if (arm && todos("i8mm")) "_nova" else null, if (arm || todos("avx2", "fma", "f16c")) "_rapida" else null, "")
  } catch (e: Exception) { listOf("") }
  init {
    var erro: UnsatisfiedLinkError? = null
    val certa = versoes().firstOrNull { v -> try { System.loadLibrary("pdfanimado_imagem$v"); android.util.Log.i("PdfAnimadoImagem", "motor: pdfanimado_imagem$v"); true } catch (e: UnsatisfiedLinkError) { erro = e; false } }
    if (certa == null) throw erro!!
  }
  external fun gerar(textos: Array<String>, numeros: IntArray, semente: Long, forca: Float, ouvinte: Any): String?
  external fun cancelar()
  external fun versao(): String
}

class PdfAnimadoImagemModule : Module() {
  @Volatile private var ocupado = false

  inner class Ouvinte {
    @Suppress("unused") fun progresso(etapa: String, feito: Long, total: Long) {
      sendEvent("progresso", mapOf("etapa" to etapa, "feito" to feito, "total" to total))
    }
  }

  override fun definition() = ModuleDefinition {
    Name("PdfAnimadoImagem")
    Events("progresso")
    Function("versao") { MotorNativo.versao() }
    Function("cancelar") { MotorNativo.cancelar() }
    AsyncFunction("gerar") { p: Map<String, Any?>, promise: Promise ->
      if (ocupado) { promise.reject(ImagemErro("Já há uma imagem sendo gerada.")); return@AsyncFunction }
      ocupado = true
      Thread(null, {
        try {
          fun s(k: String) = (p[k] as? String) ?: ""
          fun i(k: String, d: Int) = (p[k] as? Number)?.toInt() ?: d
          val textos = arrayOf(s("dit"), s("llm"), s("vae"), s("prompt"), s("saida"), s("partida"), s("vaeLeve"))
          val nums = intArrayOf(i("largura", 512), i("altura", 896), i("passos", 8), i("threads", 0), if (p["mmap"] == false) 0 else 1, if (p["vaeLadrilhos"] == false) 0 else 1, (((p["ruido"] as? Number)?.toDouble() ?: 0.0) * 1000).toInt(), (((p["poros"] as? Number)?.toDouble() ?: 0.0) * 1000).toInt())
          val t0 = System.currentTimeMillis()
          val erro = MotorNativo.gerar(textos, nums, (p["semente"] as? Number)?.toLong() ?: 0L, (p["forca"] as? Number)?.toFloat() ?: 1f, Ouvinte())
          if (erro == null) promise.resolve(mapOf("saida" to s("saida"), "segundos" to (System.currentTimeMillis() - t0) / 1000.0))
          else promise.reject(ImagemErro(erro))
        } catch (e: Throwable) {
          promise.reject(ImagemErro(e.message ?: e.toString()))
        } finally { ocupado = false }
      }, "pdfanimado-imagem", 16L shl 20).start() // pilha de 16 MB: o motor usa bem mais que o 1 MB padrão
    }
  }
}
