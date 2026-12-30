// Vozes no aparelho (ZONOS3-Mini) no iPhone/iPad: mesma API C do Android.
import ExpoModulesCore

public class PdfAnimadoVozModule: Module {
  private let fila = DispatchQueue(label: "pdfanimado.voz", qos: .userInitiated)
  public func definition() -> ModuleDefinition {
    Name("PdfAnimadoVoz")
    AsyncFunction("abrir") { (motor: String, decodificador: String, threads: Int, economia: Bool, promise: Promise) in
      self.fila.async {
        var erro = [CChar](repeating: 0, count: 512)
        pv_economia(economia ? 1 : 0)
        if pv_abrir(motor, decodificador, Int32(threads), &erro, 512) == 0 { promise.resolve(nil) }
        else { promise.reject("ERR_PDFANIMADO_VOZ", String(cString: erro)) }
      }
    }
    AsyncFunction("falar") { (texto: String, voz: String, semente: Int, ritmo: Double, saida: String, promise: Promise) in
      self.fila.async {
        var erro = [CChar](repeating: 0, count: 512); var s = 0.0; let t0 = Date()
        let c = pv_falar(texto, voz, UInt32(truncatingIfNeeded: semente), ritmo, saida, &s, &erro, 512)
        if c == 0 { promise.resolve(["segundosDeFala": s, "segundosGerando": Date().timeIntervalSince(t0)]) }
        else { promise.reject("ERR_PDFANIMADO_VOZ", (c == 2 ? "CANCELADO: " : "") + String(cString: erro)) }
      }
    }
    Function("cancelar") { pv_cancelar() }
    AsyncFunction("fechar") { (promise: Promise) in pv_cancelar(); self.fila.async { pv_fechar(); promise.resolve(nil) } }
    OnDestroy { pv_cancelar(); self.fila.async { pv_fechar() } }
  }
}
