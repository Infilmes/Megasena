// Legenda pela fala no iPhone/iPad (Parakeet), sem internet e sem pedir a permissão de fala da Apple.
import ExpoModulesCore

private final class Aviso { let f: (Double) -> Void; init(_ f: @escaping (Double) -> Void) { self.f = f } }

public class PdfAnimadoLegendaModule: Module {
  private let fila = DispatchQueue(label: "pdfanimado.legenda", qos: .userInitiated)
  public func definition() -> ModuleDefinition {
    Name("PdfAnimadoLegenda")
    Events("progresso")
    AsyncFunction("transcrever") { (modelo: String, wav: String, threads: Int, promise: Promise) in
      self.fila.async {
        var erro = [CChar](repeating: 0, count: 512)
        let aviso = Aviso { [weak self] f in self?.sendEvent("progresso", ["fracao": f]) }
        let t = pl_transcrever(modelo, wav, Int32(threads), { quem, f in Unmanaged<Aviso>.fromOpaque(quem!).takeUnretainedValue().f(f) }, Unmanaged.passUnretained(aviso).toOpaque(), &erro, 512)
        withExtendedLifetime(aviso) {}
        if let t { let s = String(cString: t); pl_liberar(t); promise.resolve(s) } else { promise.reject("ERR_PDFANIMADO_LEGENDA", String(cString: erro)) }
      }
    }
    Function("cancelar") { pl_cancelar() }
    OnDestroy { pl_cancelar() }
  }
}
