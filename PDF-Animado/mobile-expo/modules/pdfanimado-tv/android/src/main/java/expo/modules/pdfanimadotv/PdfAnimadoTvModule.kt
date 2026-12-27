// PDF Animado: primitivas de rede para enviar áudio e vídeo à Smart TV por DLNA/UPnP (tvDlna.ts faz o protocolo).
// - buscar: M-SEARCH SSDP por multicast (239.255.255.250:1900) com MulticastLock da Wi-Fi.
// - http: pedido HTTP/1.1 simples por Socket (descrição XML e SOAP da TV na rede local).
// - servir: servidor HTTP mínimo só para UM arquivo, num caminho aleatório, no IP da Wi-Fi, com Range (TVs pulam no vídeo).
// Tudo na rede local, sem internet, sem serviço do Google.
package expo.modules.pdfanimadotv

import android.content.Context
import android.net.Uri
import android.net.wifi.WifiManager
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.io.RandomAccessFile
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketTimeoutException
import java.net.URL
import java.security.SecureRandom
import kotlin.concurrent.thread

class TvErro(mensagem: String, causa: Throwable? = null) : CodedException("ERR_PDFANIMADO_TV", mensagem, causa)

private const val LIMITE_RESPOSTA = 2 * 1024 * 1024

class PdfAnimadoTvModule : Module() {
  @Volatile private var servidor: ServerSocket? = null

  private val contexto: Context
    get() = appContext.reactContext ?: throw TvErro("App sem contexto.")

  override fun definition() = ModuleDefinition {
    Name("PdfAnimadoTv")

    AsyncFunction("buscar") { mensagem: String, tempoMs: Int ->
      val wifi = contexto.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
      val trava = wifi.createMulticastLock("pdfanimado-tv").apply { setReferenceCounted(false); acquire() }
      val respostas = mutableListOf<String>()
      try {
        DatagramSocket(null).use { s ->
          s.reuseAddress = true
          s.bind(InetSocketAddress(ipWifi(), 0))
          val grupo = InetAddress.getByName("239.255.255.250")
          val dados = mensagem.toByteArray(Charsets.UTF_8)
          // Duas vezes: UDP pode perder o primeiro pacote.
          repeat(2) { s.send(DatagramPacket(dados, dados.size, grupo, 1900)) }
          val fim = System.currentTimeMillis() + tempoMs.coerceIn(500, 10000)
          val buf = ByteArray(8192)
          while (true) {
            val falta = fim - System.currentTimeMillis()
            if (falta <= 0 || respostas.size >= 64) break
            s.soTimeout = falta.toInt().coerceAtLeast(1)
            val p = DatagramPacket(buf, buf.size)
            try { s.receive(p) } catch (_: SocketTimeoutException) { break }
            respostas.add(String(p.data, 0, p.length, Charsets.UTF_8))
          }
        }
      } finally {
        trava.release()
      }
      respostas
    }

    AsyncFunction("http") { metodo: String, url: String, cabecalhos: Map<String, String>, corpo: String ->
      if (metodo != "GET" && metodo != "POST") throw TvErro("Método inválido.")
      val u = URL(url)
      if (u.protocol != "http") throw TvErro("Só http na rede local.")
      val endereco = InetAddress.getByName(u.host)
      if (!(endereco.isSiteLocalAddress || endereco.isLinkLocalAddress || endereco.isLoopbackAddress)) throw TvErro("A TV precisa estar na rede local.")
      Socket().use { s ->
        s.connect(InetSocketAddress(endereco, if (u.port > 0) u.port else 80), 4000)
        s.soTimeout = 8000
        val bytes = corpo.toByteArray(Charsets.UTF_8)
        val caminho = (if (u.path.isNullOrEmpty()) "/" else u.path) + (u.query?.let { "?$it" } ?: "")
        val pedido = StringBuilder("$metodo $caminho HTTP/1.1\r\nHost: ${u.host}:${if (u.port > 0) u.port else 80}\r\nConnection: close\r\nUser-Agent: PDFAnimado/1.0 UPnP/1.1\r\n")
        for ((k, v) in cabecalhos) { if (k.any { it == '\r' || it == '\n' } || v.any { it == '\r' || it == '\n' }) throw TvErro("Cabeçalho inválido."); pedido.append("$k: $v\r\n") }
        if (metodo == "POST") pedido.append("Content-Length: ${bytes.size}\r\n")
        pedido.append("\r\n")
        val saida = s.getOutputStream()
        saida.write(pedido.toString().toByteArray(Charsets.UTF_8)); if (metodo == "POST") saida.write(bytes); saida.flush()
        val entrada = BufferedInputStream(s.getInputStream())
        val status = linha(entrada).split(" ").getOrNull(1)?.toIntOrNull() ?: throw TvErro("Resposta da TV inválida.")
        val h = cabecalhosDe(entrada)
        val dados = when {
          h["transfer-encoding"]?.contains("chunked", true) == true -> pedacos(entrada)
          h["content-length"] != null -> lerN(entrada, h["content-length"]!!.trim().toInt().coerceIn(0, LIMITE_RESPOSTA))
          else -> ateFim(entrada)
        }
        mapOf("status" to status, "corpo" to String(dados, Charsets.UTF_8))
      }
    }

    AsyncFunction("servir") { arquivo: String, mime: String ->
      pararServidor()
      val f = File(Uri.parse(arquivo).path ?: throw TvErro("Arquivo inválido."))
      if (!f.isFile || !f.canRead()) throw TvErro("Arquivo não encontrado.")
      if (!(mime.startsWith("video/") || mime.startsWith("audio/")) || mime.any { it == '\r' || it == '\n' }) throw TvErro("Tipo de mídia inválido.")
      val ip = ipWifi()
      val token = ByteArray(16).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
      val ext = f.extension.lowercase().filter { it.isLetterOrDigit() }.take(5).ifEmpty { "bin" }
      val caminho = "/midia/$token.$ext"
      val ss = ServerSocket(0, 16, ip)
      servidor = ss
      thread(name = "pdfanimado-tv-servidor", isDaemon = true) {
        while (!ss.isClosed) {
          val c = try { ss.accept() } catch (_: Throwable) { break }
          thread(name = "pdfanimado-tv-cliente", isDaemon = true) { atender(c, f, mime, caminho) }
        }
      }
      "http://${ip.hostAddress}:${ss.localPort}$caminho"
    }

    AsyncFunction("pararServir") { pararServidor() }

    OnDestroy { pararServidor() }
  }

  private fun pararServidor() {
    try { servidor?.close() } catch (_: Throwable) {}
    servidor = null
  }

  /** IPv4 da Wi-Fi (ou Ethernet) da casa: interface ativa, não loopback, endereço privado. */
  private fun ipWifi(): Inet4Address {
    val todas = NetworkInterface.getNetworkInterfaces()?.toList().orEmpty().filter { it.isUp && !it.isLoopback }
    val ordem = todas.sortedBy { if (it.name.startsWith("wlan")) 0 else if (it.name.startsWith("eth")) 1 else 2 }
    for (n in ordem) for (a in n.inetAddresses.toList()) if (a is Inet4Address && a.isSiteLocalAddress) return a
    throw TvErro("Conecte o celular à Wi-Fi da mesma rede da TV.")
  }

  private fun atender(c: Socket, f: File, mime: String, caminho: String) {
    try {
      c.use { s ->
        s.soTimeout = 30000
        val entrada = BufferedInputStream(s.getInputStream())
        val partes = linha(entrada).split(" ")
        val h = cabecalhosDe(entrada)
        val saida = s.getOutputStream()
        val metodo = partes.getOrNull(0) ?: ""
        if ((metodo != "GET" && metodo != "HEAD") || partes.getOrNull(1)?.substringBefore('?') != caminho) {
          responder(saida, "404 Not Found", listOf("Content-Length: 0")); return
        }
        val tamanho = f.length()
        val faixa = faixaPedida(h["range"], tamanho)
        if (faixa == null && h["range"] != null) { responder(saida, "416 Range Not Satisfiable", listOf("Content-Range: bytes */$tamanho", "Content-Length: 0")); return }
        val (ini, fim) = faixa ?: (0L to tamanho - 1)
        val comuns = listOf("Content-Type: $mime", "Accept-Ranges: bytes", "Content-Length: ${fim - ini + 1}",
          "transferMode.dlna.org: Streaming", "contentFeatures.dlna.org: DLNA.ORG_OP=01;DLNA.ORG_FLAGS=01700000000000000000000000000000")
        if (faixa != null) responder(saida, "206 Partial Content", comuns + "Content-Range: bytes $ini-$fim/$tamanho")
        else responder(saida, "200 OK", comuns)
        if (metodo == "HEAD") return
        RandomAccessFile(f, "r").use { r ->
          r.seek(ini)
          val buf = ByteArray(64 * 1024)
          var falta = fim - ini + 1
          while (falta > 0) {
            val n = r.read(buf, 0, minOf(buf.size.toLong(), falta).toInt())
            if (n <= 0) break
            saida.write(buf, 0, n); falta -= n
          }
          saida.flush()
        }
      }
    } catch (_: Throwable) { /* TV fechou a conexão (pulou no vídeo): normal */ }
  }

  /** Mesmo cálculo de faixaPedida() em tvDlna.ts: bytes=a-b, a-, -n. null = inválida ou ausente. */
  private fun faixaPedida(range: String?, tamanho: Long): Pair<Long, Long>? {
    if (range == null) return null
    val m = Regex("^bytes=(\\d*)-(\\d*)$").find(range.trim()) ?: return null
    val (a, b) = m.destructured
    if (a.isEmpty() && b.isEmpty()) return null
    val ini: Long; val fim: Long
    if (a.isEmpty()) { val n = b.toLong(); if (n == 0L) return null; ini = maxOf(0L, tamanho - n); fim = tamanho - 1 }
    else { ini = a.toLong(); fim = if (b.isNotEmpty()) minOf(b.toLong(), tamanho - 1) else tamanho - 1 }
    return if (ini > fim || ini >= tamanho) null else ini to fim
  }

  private fun responder(o: OutputStream, status: String, cab: List<String>) {
    o.write(("HTTP/1.1 $status\r\nConnection: close\r\nServer: PDFAnimado/1.0 UPnP/1.1 DLNADOC/1.50\r\n" + cab.joinToString("") { "$it\r\n" } + "\r\n").toByteArray(Charsets.UTF_8))
  }

  private fun linha(i: InputStream): String {
    val b = ByteArrayOutputStream()
    while (true) {
      val c = i.read()
      if (c < 0 || c == '\n'.code) break
      if (c != '\r'.code) b.write(c)
      if (b.size() > 16384) throw TvErro("Linha HTTP longa demais.")
    }
    return b.toString("UTF-8")
  }

  private fun cabecalhosDe(i: InputStream): Map<String, String> {
    val h = mutableMapOf<String, String>()
    repeat(200) {
      val l = linha(i)
      if (l.isEmpty()) return h
      val p = l.indexOf(':')
      if (p > 0) h[l.substring(0, p).trim().lowercase()] = l.substring(p + 1).trim()
    }
    return h
  }

  private fun lerN(i: InputStream, n: Int): ByteArray {
    val b = ByteArray(n); var lido = 0
    while (lido < n) { val r = i.read(b, lido, n - lido); if (r < 0) break; lido += r }
    return b.copyOf(lido)
  }

  private fun ateFim(i: InputStream): ByteArray {
    val o = ByteArrayOutputStream(); val buf = ByteArray(8192)
    while (true) { val r = i.read(buf); if (r < 0) break; o.write(buf, 0, r); if (o.size() > LIMITE_RESPOSTA) throw TvErro("Resposta da TV grande demais.") }
    return o.toByteArray()
  }

  private fun pedacos(i: InputStream): ByteArray {
    val o = ByteArrayOutputStream()
    while (true) {
      val n = linha(i).substringBefore(';').trim().toIntOrNull(16) ?: throw TvErro("Resposta da TV inválida.")
      if (n == 0) { linha(i); break }
      o.write(lerN(i, n)); linha(i)
      if (o.size() > LIMITE_RESPOSTA) throw TvErro("Resposta da TV grande demais.")
    }
    return o.toByteArray()
  }
}
