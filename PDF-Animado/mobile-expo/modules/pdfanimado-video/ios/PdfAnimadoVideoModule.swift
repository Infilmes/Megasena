// PDF Animado: exportação de vídeo MP4 no iPhone/iPad.
// 1) snapshotView: fotografa a área da animação (View do React Native) em JPEG.
// 2) encode: AVAssetWriter grava os quadros em H.264; se houver áudio, AVMutableComposition
//    posiciona cada trecho na linha do tempo e AVAssetExportSession gera o MP4 final (H.264 + AAC).
// Tudo local, sem rede.
import AVFoundation
import CoreMedia
import CoreVideo
import ExpoModulesCore
import UIKit

final class VideoErro: GenericException<String>, @unchecked Sendable {
  override var reason: String { param }
}

struct TrechoAudio: Record {
  @Field var uri: String = ""
  @Field var inicioMs: Double = 0
  @Field var deMs: Double = 0
  @Field var ateMs: Double = 0
  @Field var volume: Double = 1
}

struct TrabalhoVideo: Record {
  @Field var quadros: [String] = []
  @Field var fps: Int = 30
  @Field var largura: Int = 720
  @Field var altura: Int = 1280
  @Field var bitrate: Int = 4_000_000
  @Field var audio: [TrechoAudio] = []
  @Field var duracaoMs: Double = 0
  @Field var saida: String = ""
}

public final class PdfAnimadoVideoModule: Module {
  private var cancelado = false

  public func definition() -> ModuleDefinition {
    Name("PdfAnimadoVideo")
    Events("onProgress")

    AsyncFunction("snapshotView") { (viewTag: Int, saida: String, qualidade: Double) -> [String: Int] in
      guard let view = self.appContext?.findView(withTag: viewTag, ofType: UIView.self) else {
        throw VideoErro("Área da animação não encontrada.")
      }
      guard let destino = URL(string: saida), destino.isFileURL else { throw VideoErro("Destino do quadro inválido.") }
      let limites = view.bounds
      if limites.width < 1 || limites.height < 1 { throw VideoErro("Área da animação sem tamanho.") }
      let formato = UIGraphicsImageRendererFormat()
      formato.scale = view.window?.screen.scale ?? view.traitCollection.displayScale
      formato.opaque = true
      let imagem = UIGraphicsImageRenderer(bounds: limites, format: formato).image { _ in
        _ = view.drawHierarchy(in: limites, afterScreenUpdates: true)
      }
      guard let dados = imagem.jpegData(compressionQuality: CGFloat(min(1, max(0.5, qualidade)))) else {
        throw VideoErro("Não foi possível gravar o quadro.")
      }
      try dados.write(to: destino, options: .atomic)
      return ["largura": Int(imagem.size.width * imagem.scale), "altura": Int(imagem.size.height * imagem.scale)]
    }
    .runOnQueue(.main)

    AsyncFunction("encode") { (job: TrabalhoVideo) async throws -> [String: Any] in
      self.cancelado = false
      guard let saida = URL(string: job.saida), saida.isFileURL else { throw VideoErro("Destino do vídeo inválido.") }
      if job.quadros.isEmpty { throw VideoErro("Nenhum quadro para o vídeo.") }
      if job.largura % 2 != 0 || job.altura % 2 != 0 { throw VideoErro("Tamanho do vídeo precisa ser par.") }
      let fm = FileManager.default
      if fm.fileExists(atPath: saida.path) { try fm.removeItem(at: saida) }
      let soVideo = job.audio.isEmpty
        ? saida
        : fm.temporaryDirectory.appendingPathComponent("pdfanimado-video-\(UUID().uuidString).mp4")
      do {
        try await self.gravarQuadros(job, em: soVideo)
        if !job.audio.isEmpty {
          try await self.juntarAudio(job, video: soVideo, saida: saida)
          try? fm.removeItem(at: soVideo)
        }
      } catch {
        try? fm.removeItem(at: saida)
        if soVideo != saida { try? fm.removeItem(at: soVideo) }
        throw error
      }
      let bytes = (try? fm.attributesOfItem(atPath: saida.path)[.size] as? NSNumber)?.intValue ?? 0
      if bytes <= 0 { throw VideoErro("O vídeo ficou vazio.") }
      return ["uri": saida.absoluteString, "bytes": bytes, "duracaoMs": job.duracaoMs]
    }

    Function("cancel") {
      self.cancelado = true
    }
  }

  private func progresso(_ etapa: String, _ feito: Int, _ total: Int) {
    sendEvent("onProgress", ["etapa": etapa, "feito": feito, "total": total])
  }

  // MARK: - Quadros → H.264

  private func gravarQuadros(_ job: TrabalhoVideo, em url: URL) async throws {
    let escritor = try AVAssetWriter(outputURL: url, fileType: .mp4)
    let ajustes: [String: Any] = [
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoWidthKey: job.largura,
      AVVideoHeightKey: job.altura,
      AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: job.bitrate,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoMaxKeyFrameIntervalKey: max(1, job.fps * 2),
      ],
    ]
    let entrada = AVAssetWriterInput(mediaType: .video, outputSettings: ajustes)
    entrada.expectsMediaDataInRealTime = false
    let adaptador = AVAssetWriterInputPixelBufferAdaptor(
      assetWriterInput: entrada,
      sourcePixelBufferAttributes: [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
        kCVPixelBufferWidthKey as String: job.largura,
        kCVPixelBufferHeightKey as String: job.altura,
        kCVPixelBufferCGImageCompatibilityKey as String: true,
        kCVPixelBufferCGBitmapContextCompatibilityKey as String: true,
      ])
    guard escritor.canAdd(entrada) else { throw VideoErro("O aparelho recusou o formato H.264.") }
    escritor.add(entrada)
    guard escritor.startWriting() else {
      throw VideoErro("Não foi possível iniciar o vídeo: \(escritor.error?.localizedDescription ?? "")")
    }
    escritor.startSession(atSourceTime: .zero)

    let total = job.quadros.count
    for (i, caminho) in job.quadros.enumerated() {
      if cancelado {
        escritor.cancelWriting()
        throw VideoErro("Exportação cancelada.")
      }
      while !entrada.isReadyForMoreMediaData {
        try await Task.sleep(nanoseconds: 3_000_000)
      }
      let buffer = try autoreleasepool { try self.quadro(caminho, job: job, pool: adaptador.pixelBufferPool) }
      let tempo = CMTime(value: CMTimeValue(i), timescale: CMTimeScale(job.fps))
      if !adaptador.append(buffer, withPresentationTime: tempo) {
        throw VideoErro("Falha ao gravar o quadro \(i + 1): \(escritor.error?.localizedDescription ?? "")")
      }
      if i % 5 == 0 || i == total - 1 { progresso("video", i + 1, total) }
    }
    entrada.markAsFinished()
    escritor.endSession(atSourceTime: CMTime(value: CMTimeValue(job.duracaoMs.rounded()), timescale: 1000))
    await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
      escritor.finishWriting { c.resume() }
    }
    if escritor.status != .completed {
      throw VideoErro("O vídeo não terminou: \(escritor.error?.localizedDescription ?? "erro desconhecido")")
    }
  }

  private func quadro(_ caminho: String, job: TrabalhoVideo, pool: CVPixelBufferPool?) throws -> CVPixelBuffer {
    guard let url = URL(string: caminho), url.isFileURL,
          let imagem = UIImage(contentsOfFile: url.path)?.cgImage else {
      throw VideoErro("Quadro ausente: \(caminho)")
    }
    var saida: CVPixelBuffer?
    if let pool {
      CVPixelBufferPoolCreatePixelBuffer(nil, pool, &saida)
    } else {
      CVPixelBufferCreate(nil, job.largura, job.altura, kCVPixelFormatType_32BGRA, nil, &saida)
    }
    guard let buffer = saida else { throw VideoErro("Sem memória para o quadro.") }
    CVPixelBufferLockBaseAddress(buffer, [])
    defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
    guard let contexto = CGContext(
      data: CVPixelBufferGetBaseAddress(buffer),
      width: job.largura,
      height: job.altura,
      bitsPerComponent: 8,
      bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
      space: CGColorSpaceCreateDeviceRGB(),
      bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
    ) else { throw VideoErro("Sem contexto de desenho.") }
    contexto.setFillColor(UIColor.black.cgColor)
    contexto.fill(CGRect(x: 0, y: 0, width: job.largura, height: job.altura))
    contexto.interpolationQuality = .high
    // Preenche a área mantendo a proporção da captura (o plano já escolhe tamanhos com a mesma proporção).
    let escala = max(CGFloat(job.largura) / CGFloat(imagem.width), CGFloat(job.altura) / CGFloat(imagem.height))
    let w = CGFloat(imagem.width) * escala, h = CGFloat(imagem.height) * escala
    contexto.draw(imagem, in: CGRect(x: (CGFloat(job.largura) - w) / 2, y: (CGFloat(job.altura) - h) / 2, width: w, height: h))
    return buffer
  }

  // MARK: - Áudio (trechos posicionados) + vídeo → MP4 H.264/AAC

  private func juntarAudio(_ job: TrabalhoVideo, video: URL, saida: URL) async throws {
    progresso("audio", 0, 1)
    let composicao = AVMutableComposition()
    let ativoVideo = AVURLAsset(url: video)
    guard let pistaVideo = try await ativoVideo.loadTracks(withMediaType: .video).first,
          let destinoVideo = composicao.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)
    else { throw VideoErro("Vídeo intermediário sem imagem.") }
    let duracaoVideo = try await ativoVideo.load(.duration)
    let total = CMTime(value: CMTimeValue(job.duracaoMs.rounded()), timescale: 1000)
    try destinoVideo.insertTimeRange(CMTimeRange(start: .zero, duration: CMTimeMinimum(total, duracaoVideo)), of: pistaVideo, at: .zero)

    var parametros: [AVMutableAudioMixInputParameters] = []
    for trecho in job.audio {
      guard let url = URL(string: trecho.uri), url.isFileURL, FileManager.default.fileExists(atPath: url.path) else { continue }
      let ativo = AVURLAsset(url: url)
      guard let pista = try await ativo.loadTracks(withMediaType: .audio).first else { continue }
      let duracao = try await ativo.load(.duration)
      let de = CMTime(value: CMTimeValue(trecho.deMs.rounded()), timescale: 1000)
      var tamanho = CMTime(value: CMTimeValue((trecho.ateMs - trecho.deMs).rounded()), timescale: 1000)
      if CMTimeCompare(CMTimeAdd(de, tamanho), duracao) > 0 { tamanho = CMTimeSubtract(duracao, de) }
      if CMTimeCompare(tamanho, .zero) <= 0 { continue }
      guard let destino = composicao.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) else { continue }
      try destino.insertTimeRange(CMTimeRange(start: de, duration: tamanho), of: pista,
                                  at: CMTime(value: CMTimeValue(trecho.inicioMs.rounded()), timescale: 1000))
      let p = AVMutableAudioMixInputParameters(track: destino)
      p.setVolume(Float(min(1, max(0, trecho.volume))), at: .zero)
      parametros.append(p)
    }
    if parametros.isEmpty {
      // Nenhuma faixa com som de verdade: o vídeo sem áudio já é o resultado.
      try FileManager.default.copyItem(at: video, to: saida)
      progresso("audio", 1, 1)
      return
    }
    guard let exportacao = AVAssetExportSession(asset: composicao, presetName: AVAssetExportPresetHighestQuality) else {
      throw VideoErro("O aparelho não conseguiu preparar o MP4.")
    }
    let mistura = AVMutableAudioMix()
    mistura.inputParameters = parametros
    exportacao.audioMix = mistura
    exportacao.timeRange = CMTimeRange(start: .zero, duration: total)
    exportacao.shouldOptimizeForNetworkUse = true
    if #available(iOS 18.0, *) {
      try await exportacao.export(to: saida, as: .mp4)
    } else {
      exportacao.outputURL = saida
      exportacao.outputFileType = .mp4
      await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
        exportacao.exportAsynchronously { c.resume() }
      }
      if exportacao.status != .completed {
        throw VideoErro("Falha ao juntar o som: \(exportacao.error?.localizedDescription ?? "erro desconhecido")")
      }
    }
    progresso("audio", 1, 1)
  }
}
