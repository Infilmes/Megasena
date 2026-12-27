package expo.modules.kotlin.modules
object Registro { val f = mutableMapOf<String, Function<*>>() }
abstract class Module { val appContext = expo.modules.kotlin.AppContext(); abstract fun definition(): ModuleDefinitionData }
fun Module.ModuleDefinition(b: ModuleDefinitionBuilder.() -> Unit): ModuleDefinitionData { ModuleDefinitionBuilder().b(); return ModuleDefinitionData() }
class ModuleDefinitionData
class ModuleDefinitionBuilder { fun Name(n: String) {}
 fun <R> AsyncFunction(n: String, body: () -> R) { Registro.f[n] = body }
 fun <P0, P1, R> AsyncFunction(n: String, body: (P0, P1) -> R) { Registro.f[n] = body }
 fun <P0, P1, P2, P3, R> AsyncFunction(n: String, body: (P0, P1, P2, P3) -> R) { Registro.f[n] = body }
 fun OnDestroy(body: () -> Unit) {} }
