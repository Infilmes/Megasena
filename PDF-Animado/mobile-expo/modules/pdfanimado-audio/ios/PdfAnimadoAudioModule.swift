// PDF Animado: extrai o som de um arquivo local (vídeo MP4/MOV/M4V ou áudio) para WAV PCM 16 bits,
// 16 kHz, mono, no próprio iPhone/iPad. AVAssetReader decodifica qualquer codec de áudio que o
// AVFoundation leia (AAC, ALAC, MP3, AC-3, PCM...) e converte taxa e canais na própria saída.
// O WAV serve de entrada para o reconhecimento de fala que gera a legenda. Tudo local, sem rede.
import AVFoundation
import CoreMedia
import ExpoModulesCore

final class AudioErro: GenericException<String>, @unchecked Sendable {
  override var reason: String { param }
}

private let taxaSaida = 16_000

public final class PdfAnimadoAudioModule: Module {
  private var cancelado = false

  public func definition() -> ModuleDefinition {
    Name("PdfAnimadoAudio")

    AsyncFunction("extractSpeechWav") { (entrada: String, saida: String) async throws -> [String: Any] in
      self.cancelado = false
      guard let origem = URL(string: entrada), origem.isFileURL else { throw AudioErro("Arquivo de origem inválido.") }
      guard let destino = URL(string: saida), destino.isFileURL else { throw AudioErro("Destino do áudio inválido.") }
      guard FileManager.default.fileExists(atPath: origem.path) else { throw AudioErro("Arquivo de origem não encontrado.") }
      let asset = AVURLAsset(url: origem)
      let pistas = try await asset.loadTracks(withMediaType: .audio)
      guard !pistas.isEmpty else { throw AudioErro("Este arquivo não tem som para gerar a legenda.") }
      let leitor: AVAssetReader
      do { leitor = try AVAssetReader(asset: asset) } catch { throw AudioErro("Não foi possível abrir o som deste arquivo: \(error.localizedDescription)") }
      let ajustes: [String: Any] = [
        AVFormatIDKey: kAudioFormatLinearPCM,
        AVSampleRateKey: taxaSaida,
        AVNumberOfChannelsKey: 1,
        AVLinearPCMBitDepthKey: 16,
        AVLinearPCMIsFloatKey: false,
        AVLinearPCMIsBigEndianKey: false,
        AVLinearPCMIsNonInterleaved: false,
      ]
      // Mistura todas as pistas de som num canal só (fala em pistas separadas também entra).
      let saidaAudio = AVAssetReaderAudioMixOutput(audioTracks: pistas, audioSettings: ajustes)
      saidaAudio.alwaysCopiesSampleData = false
      guard leitor.canAdd(saidaAudio) else { throw AudioErro("O som deste arquivo não pode ser convertido.") }
      leitor.add(saidaAudio)

      try? FileManager.default.removeItem(at: destino)
      guard FileManager.default.createFile(atPath: destino.path, contents: Data(count: 44)) else { throw AudioErro("Não foi possível criar o arquivo de áudio.") }
      let arquivo = try FileHandle(forWritingTo: destino)
      var bytesDados: UInt64 = 0
      var ok = false
      defer {
        try? arquivo.close()
        if !ok { try? FileManager.default.removeItem(at: destino) }
      }
      try arquivo.seekToEnd()
      guard leitor.startReading() else { throw AudioErro("Não foi possível ler o som: \(leitor.error?.localizedDescription ?? "erro desconhecido")") }
      while let amostra = saidaAudio.copyNextSampleBuffer() {
        if self.cancelado { leitor.cancelReading(); throw AudioErro("Geração da legenda cancelada.") }
        guard let bloco = CMSampleBufferGetDataBuffer(amostra) else { continue }
        let n = CMBlockBufferGetDataLength(bloco)
        if n == 0 { continue }
        var dados = Data(count: n)
        let estado = dados.withUnsafeMutableBytes { p -> OSStatus in
          CMBlockBufferCopyDataBytes(bloco, atOffset: 0, dataLength: n, destination: p.baseAddress!)
        }
        guard estado == kCMBlockBufferNoErr else { throw AudioErro("Falha ao copiar o som decodificado.") }
        try arquivo.write(contentsOf: dados)
        bytesDados += UInt64(n)
        if bytesDados > 0xFFFF_FF00 - 44 { leitor.cancelReading(); throw AudioErro("Som longo demais para um único arquivo WAV.") }
      }
      if leitor.status == .failed { throw AudioErro("Falha ao decodificar o som: \(leitor.error?.localizedDescription ?? "erro desconhecido")") }
      if leitor.status == .cancelled { throw AudioErro("Geração da legenda cancelada.") }
      guard bytesDados > 0 else { throw AudioErro("Este arquivo não tem som para gerar a legenda.") }
      try arquivo.seek(toOffset: 0)
      try arquivo.write(contentsOf: cabecalhoWav(bytesDados: UInt32(bytesDados)))
      ok = true
      let duracaoMs = Double(bytesDados) / 2.0 / Double(taxaSaida) * 1000.0
      return ["uri": destino.absoluteString, "bytes": Double(bytesDados + 44), "duracaoMs": duracaoMs]
    }

    Function("cancel") {
      self.cancelado = true
    }
  }
}

/// Cabeçalho RIFF/WAVE de 44 bytes: PCM 16 bits, mono, 16 kHz, little-endian.
private func cabecalhoWav(bytesDados: UInt32) -> Data {
  var d = Data()
  func u32(_ v: UInt32) { var x = v.littleEndian; d.append(Data(bytes: &x, count: 4)) }
  func u16(_ v: UInt16) { var x = v.littleEndian; d.append(Data(bytes: &x, count: 2)) }
  d.append(contentsOf: Array("RIFF".utf8)); u32(36 + bytesDados)
  d.append(contentsOf: Array("WAVE".utf8))
  d.append(contentsOf: Array("fmt ".utf8)); u32(16); u16(1); u16(1); u32(UInt32(taxaSaida)); u32(UInt32(taxaSaida * 2)); u16(2); u16(16)
  d.append(contentsOf: Array("data".utf8)); u32(bytesDados)
  return d
}
