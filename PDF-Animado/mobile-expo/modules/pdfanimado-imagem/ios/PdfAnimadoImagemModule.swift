// Motor de imagem do Ilustrar no iPhone/iPad (mesma API C do Android). Ainda não montado num app iOS.
import ExpoModulesCore

public class PdfAnimadoImagemModule: Module {
  private var ocupado = false
  public func definition() -> ModuleDefinition {
    Name("PdfAnimadoImagem")
    Events("progresso")
    Function("versao") { String(cString: pa_versao()) }
    Function("cancelar") { pa_cancelar() }
    AsyncFunction("gerar") { (p: [String: Any], promise: Promise) in
      if self.ocupado { promise.reject("ERR_PDFANIMADO_IMAGEM", "Já há uma imagem sendo gerada."); return }
      self.ocupado = true
      // Linha própria com pilha de 16 MB: a fila do iOS só dá 512 KB, pouco para o motor.
      let linha = Thread {
        defer { self.ocupado = false }
        let s = { (k: String) -> String in (p[k] as? String) ?? "" }
        let i = { (k: String, d: Int) -> Int32 in Int32((p[k] as? NSNumber)?.intValue ?? d) }
        let t0 = Date()
        var erro = [CChar](repeating: 0, count: 1024)
        let caixa = Unmanaged.passRetained(self)
        let r: Int32 = s("dit").withCString { dit in s("llm").withCString { llm in s("vae").withCString { vae in
          s("prompt").withCString { pr in s("saida").withCString { sa in s("partida").withCString { pa in s("vaeLeve").withCString { vl in
            var q = pa_pedido(dit: dit, llm: llm, vae: vae, prompt: pr, largura: i("largura", 512), altura: i("altura", 896), passos: i("passos", 8),
                              semente: Int64((p["semente"] as? NSNumber)?.int64Value ?? 0), threads: i("threads", 0),
                              mmap: (p["mmap"] as? Bool) == false ? 0 : 1, vae_ladrilhos: (p["vaeLadrilhos"] as? Bool) == false ? 0 : 1,
                              saida_png: sa, partida_png: s("partida").isEmpty ? nil : pa, forca: Float((p["forca"] as? NSNumber)?.floatValue ?? 1), ruido: Float((p["ruido"] as? NSNumber)?.floatValue ?? 0), poros: Float((p["poros"] as? NSNumber)?.floatValue ?? 0),
                              vae_leve: s("vaeLeve").isEmpty ? nil : vl)
            return pa_gerar(&q, { etapa, feito, total, dados in
              let m = Unmanaged<PdfAnimadoImagemModule>.fromOpaque(dados!).takeUnretainedValue()
              m.sendEvent("progresso", ["etapa": String(cString: etapa!), "feito": feito, "total": total])
            }, caixa.toOpaque(), &erro, 1024)
          } } } } } } }
        caixa.release()
        if r == 0 { promise.resolve(["saida": s("saida"), "segundos": Date().timeIntervalSince(t0)]) }
        else { promise.reject("ERR_PDFANIMADO_IMAGEM", (r == 2 ? "CANCELADO: " : "") + String(cString: erro)) }
      }
      linha.stackSize = 16 << 20; linha.qualityOfService = .userInitiated; linha.start()
    }
  }
}
