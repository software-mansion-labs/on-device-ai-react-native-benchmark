package expo.modules.benchmemory

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.os.Debug
import android.os.PowerManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Reports PSS (proportional set size) of this process, the number `dumpsys meminfo` and
 * Android Studio's profiler show. This is the metric work item A3 asks for on Android.
 */
class BenchMemoryModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BenchMemory")

    Function("getMemoryInfo") {
      val context = appContext.reactContext ?: throw IllegalStateException("no react context")
      val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      // C6 f: Debug.getMemoryInfo reads this process's smaps directly. ActivityManager.getProcessMemoryInfo is
      // rate-limited (Android 10+: one fresh sample per ~5 min per caller, cached values otherwise), so every sample on
      // the S23 equalled the baseline.
      val mi = Debug.MemoryInfo().also { Debug.getMemoryInfo(it) }
      val sys = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
      mapOf(
        "footprintBytes" to mi.totalPss.toDouble() * 1024.0,
        "secondaryBytes" to mi.totalPrivateDirty.toDouble() * 1024.0,
        "metric" to "pss",
        "lowMemory" to sys.lowMemory,
      )
    }

    // C7 thermal gate: PowerManager thermal status (API 29+) and headroom (API 30+), recorded at plan start/end.
    Function("getThermalState") {
      val context = appContext.reactContext ?: throw IllegalStateException("no react context")
      val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
      val level = if (Build.VERSION.SDK_INT >= 29) pm.currentThermalStatus else -1
      val names = listOf("none", "light", "moderate", "severe", "critical", "emergency", "shutdown")
      val headroom = if (Build.VERSION.SDK_INT >= 30) pm.getThermalHeadroom(0).toDouble() else Double.NaN
      mapOf(
        "state" to (names.getOrNull(level) ?: "unknown"),
        "level" to level,
        "headroom" to headroom,
      )
    }
  }
}
