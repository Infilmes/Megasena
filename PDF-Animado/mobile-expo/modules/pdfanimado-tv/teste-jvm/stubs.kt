package android.content
open class Context { open val applicationContext: Context get() = this; open fun getSystemService(n: String): Any? = null; companion object { const val WIFI_SERVICE = "wifi" } }
