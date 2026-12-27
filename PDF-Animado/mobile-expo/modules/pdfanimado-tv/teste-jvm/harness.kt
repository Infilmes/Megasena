import expo.modules.kotlin.modules.Registro
import expo.modules.pdfanimadotv.PdfAnimadoTvModule
import java.io.File
import java.net.*
import com.sun.net.httpserver.HttpServer

fun check(c: Boolean, m: String) { if (!c) { System.err.println("FALHOU: $m"); kotlin.system.exitProcess(1) } else println("ok: $m") }

@Suppress("UNCHECKED_CAST")
fun main() {
  val mod = PdfAnimadoTvModule(); mod.definition()
  // 1) http(): POST SOAP para um servidor na própria máquina, resposta em pedaços (chunked) e com Content-Length
  val srv = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
  var recebido = ""; var acao = ""
  srv.createContext("/ctl") { ex -> recebido = ex.requestBody.readBytes().toString(Charsets.UTF_8); acao = ex.requestHeaders.getFirst("SOAPACTION") ?: ""
    val r = "<s:Envelope><s:Body><u:PlayResponse/></s:Body></s:Envelope>".toByteArray(); ex.sendResponseHeaders(200, 0); ex.responseBody.write(r); ex.close() }
  srv.createContext("/dmr") { ex -> val r = "<root><friendlyName>TV</friendlyName></root>".toByteArray(); ex.sendResponseHeaders(200, r.size.toLong()); ex.responseBody.write(r); ex.close() }
  srv.start(); val porta = srv.address.port
  val http = Registro.f["http"] as (String, String, Map<String, String>, String) -> Map<String, Any>
  val r1 = http("POST", "http://127.0.0.1:$porta/ctl", mapOf("SOAPACTION" to "\"urn:x#Play\"", "Content-Type" to "text/xml"), "<corpo>á</corpo>")
  check(r1["status"] == 200 && (r1["corpo"] as String).contains("PlayResponse"), "http POST com resposta chunked")
  check(recebido == "<corpo>á</corpo>" && acao == "\"urn:x#Play\"", "corpo UTF-8 e SOAPACTION chegaram")
  val r2 = http("GET", "http://127.0.0.1:$porta/dmr", emptyMap(), "")
  check(r2["status"] == 200 && r2["corpo"] == "<root><friendlyName>TV</friendlyName></root>", "http GET com Content-Length")
  val recusou = try { http("GET", "http://93.184.216.34/x", emptyMap(), ""); false } catch (e: Exception) { e.message!!.contains("rede local") }
  check(recusou, "recusa endereço fora da rede local")
  srv.stop(0)
  // 2) servidor do arquivo (atender) com Range, pela mesma função usada no aparelho
  val f = File.createTempFile("filme", ".mp4"); f.writeBytes(ByteArray(5000) { (it % 251).toByte() })
  val atender = PdfAnimadoTvModule::class.java.getDeclaredMethod("atender", Socket::class.java, File::class.java, String::class.java, String::class.java).apply { isAccessible = true }
  val ss = ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"))
  Thread { while (true) { val c = try { ss.accept() } catch (_: Throwable) { break }; Thread { atender.invoke(mod, c, f, "video/mp4", "/midia/abc.mp4") }.start() } }.start()
  fun pedir(caminho: String, range: String?): Pair<Int, ByteArray> { val c = URL("http://127.0.0.1:${ss.localPort}$caminho").openConnection() as HttpURLConnection; if (range != null) c.setRequestProperty("Range", range); val code = c.responseCode; val b = try { c.inputStream.readBytes() } catch (_: Exception) { ByteArray(0) }; return code to b }
  val (c1, b1) = pedir("/midia/abc.mp4", null); check(c1 == 200 && b1.contentEquals(f.readBytes()), "arquivo inteiro (200)")
  val (c2, b2) = pedir("/midia/abc.mp4", "bytes=100-199"); check(c2 == 206 && b2.contentEquals(f.readBytes().copyOfRange(100, 200)), "Range bytes=100-199 (206)")
  val (c3, b3) = pedir("/midia/abc.mp4", "bytes=-50"); check(c3 == 206 && b3.contentEquals(f.readBytes().copyOfRange(4950, 5000)), "Range sufixo bytes=-50")
  val (c4, _) = pedir("/midia/abc.mp4", "bytes=9000-"); check(c4 == 416, "Range fora do arquivo (416)")
  val (c5, _) = pedir("/midia/outro.mp4", null); check(c5 == 404, "caminho diferente do token (404)")
  ss.close(); println("TODOS OK"); kotlin.system.exitProcess(0)
}
