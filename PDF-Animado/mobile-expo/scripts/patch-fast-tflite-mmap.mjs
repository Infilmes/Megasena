// react-native-fast-tflite 3.0.1: o arquivo .tflite local é lido INTEIRO para a memória e depois COPIADO.
// - iOS: Data(contentsOf:) + ArrayBuffer.copy -> uma parte de 458 MB ocupa ~916 MB no pico e 458 MB "sujos"
//   enquanto está carregada (conta para o limite de memória que fecha o app).
// - Android: URL.readBytes() põe 458 MB no heap Java (limite típico 256–512 MB) -> OutOfMemoryError certo.
// Correção: para file:// o arquivo é mapeado (mmap / FileChannel.map, só leitura) e entregue ao TF Lite sem cópia.
// Páginas mapeadas de arquivo são "limpas": o sistema as descarta e relê do disco quando falta memória.
// Endereços http(s) continuam com o caminho original. Idempotente; recusa aplicar se o arquivo de origem mudou.
import {existsSync, readFileSync, writeFileSync} from 'node:fs';

const base = 'node_modules/react-native-fast-tflite/';
const MARCA = 'PDF Animado: mmap';

function trocar(arquivo, antes, depois) {
  const p = base + arquivo;
  if (!existsSync(p)) { console.log('fast-tflite: falta ' + arquivo + ' (nada a corrigir)'); return; }
  const s = readFileSync(p, 'utf8');
  if (s.includes(MARCA)) { console.log('fast-tflite: ' + arquivo + ' já corrigido'); return; }
  if (s.split(antes).length !== 2) throw Error('fast-tflite: ' + arquivo + ' inesperado; correção recusada');
  writeFileSync(p, s.replace(antes, depois));
  console.log('fast-tflite: ' + arquivo + ' lê arquivo local por mmap, sem cópia');
}

trocar('ios/HybridAssetLoader.swift',
`      let data = try Data(contentsOf: url)
      return try ArrayBuffer.copy(data: data)`,
`      if url.isFileURL {
        // ${MARCA} — arquivo local mapeado só para leitura, sem cópia (partes de até 458 MB do Z-Image).
        let fd = open(url.path, O_RDONLY)
        if fd < 0 {
          throw NSError(domain: "AssetLoader", code: 2,
                        userInfo: [NSLocalizedDescriptionKey: "Cannot open file: \\(url.path)"])
        }
        defer { close(fd) }
        var info = stat()
        guard fstat(fd, &info) == 0, info.st_size > 0 else {
          throw NSError(domain: "AssetLoader", code: 3,
                        userInfo: [NSLocalizedDescriptionKey: "Empty or unreadable file: \\(url.path)"])
        }
        let size = Int(info.st_size)
        let mapped = mmap(nil, size, PROT_READ, MAP_PRIVATE, fd, 0)
        guard let pointer = mapped, pointer != UnsafeMutableRawPointer(bitPattern: -1) else {
          throw NSError(domain: "AssetLoader", code: 4,
                        userInfo: [NSLocalizedDescriptionKey: "mmap failed (errno \\(errno)): \\(url.path)"])
        }
        return ArrayBuffer.wrap(dataWithoutCopy: pointer, size: size, onDelete: { _ = munmap(pointer, size) })
      }
      let data = try Data(contentsOf: url)
      return try ArrayBuffer.copy(data: data)`);

trocar('android/src/main/java/com/margelo/nitro/tflite/HybridAssetLoader.kt',
`      val bytes = URL(path).readBytes()
      return@async ArrayBuffer.copy(bytes)`,
`      if (path.startsWith("file:")) {
        // ${MARCA} — arquivo local mapeado só para leitura, fora do heap Java e sem cópia.
        java.io.RandomAccessFile(java.io.File(java.net.URI(path)), "r").use { arquivo ->
          val mapeado = arquivo.channel.map(java.nio.channels.FileChannel.MapMode.READ_ONLY, 0, arquivo.length())
          return@async ArrayBuffer.wrap(mapeado)
        }
      }
      val bytes = URL(path).readBytes()
      return@async ArrayBuffer.copy(bytes)`);
