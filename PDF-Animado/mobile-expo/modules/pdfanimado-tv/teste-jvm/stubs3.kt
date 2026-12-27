package android.net.wifi
class WifiManager { fun createMulticastLock(t: String): MulticastLock = MulticastLock(); class MulticastLock { fun setReferenceCounted(b: Boolean) {}; fun acquire() {}; fun release() {} } }
