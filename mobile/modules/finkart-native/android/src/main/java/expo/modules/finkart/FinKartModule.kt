package expo.modules.finkart

import android.app.NotificationManager
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.view.WindowManager
import android.hardware.Sensor
import android.hardware.SensorManager
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

class FinKartModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext)
  override fun definition() = ModuleDefinition {
    Name("FinKartNative")
    AsyncFunction("getSession") { SessionStore.get(context)?.toString() }
    AsyncFunction("setSession") { json: String ->
      val session = JSONObject(json)
      require(session.getString("apiUrl").startsWith("https://")) { "HTTPS API URL required" }
      val previous = SessionStore.get(context)
      if (previous?.optString("userId") != session.getString("userId")) {
        context.stopService(Intent(context, ShakeService::class.java))
        context.getSharedPreferences("shake", 0).edit().putBoolean("enabled", false).commit()
      }
      SessionStore.set(context, json)
      Outbox.schedule(context)
    }
    AsyncFunction("logout") {
      context.stopService(Intent(context, ShakeService::class.java))
      context.getSharedPreferences("shake", 0).edit().putBoolean("enabled", false).commit()
      SessionStore.clear(context)
    }
    AsyncFunction("clearAccountData") {
      SessionStore.get(context)?.optString("userId")?.let { Outbox.get(context).clearUser(it) }
    }
    AsyncFunction("enqueue") { user: String, kind: String, payload: String -> Outbox.get(context).enqueue(context, user, kind, payload) }
    AsyncFunction("enqueueMutation") { user: String, kind: String, method: String, target: String, payload: String -> Outbox.get(context).mutation(context,user,kind,method,target,payload) }
    AsyncFunction("resolve") { id: String, keep: Boolean, revision: String ->
      SessionStore.get(context)?.optString("userId")?.let { Outbox.get(context).resolve(it,id,keep,revision) }
      Outbox.schedule(context)
    }
    AsyncFunction("status") {
      val user = SessionStore.get(context)?.optString("userId")
      JSONObject().put("entries", if (user == null) org.json.JSONArray() else Outbox.get(context).list(user, false))
        .put("syncing", Outbox.syncing)
        .put("online", (context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager).let { manager ->
          manager.getNetworkCapabilities(manager.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
        })
        .put("expired", SessionStore.expired(context))
        .put("overlayAllowed", Settings.canDrawOverlays(context))
        .put("shakeEnabled", context.getSharedPreferences("shake", 0).getBoolean("enabled", false))
        .put("hasSensor", (context.getSystemService(Context.SENSOR_SERVICE) as SensorManager).getDefaultSensor(Sensor.TYPE_ACCELEROMETER) != null).toString()
    }
    AsyncFunction("retry") {
      SessionStore.get(context)?.optString("userId")?.let { Outbox.get(context).retry(it) }
      Outbox.schedule(context)
    }
    AsyncFunction("sync") { Outbox.schedule(context) }
    AsyncFunction("discard") { id: String -> SessionStore.get(context)?.optString("userId")?.let { Outbox.get(context).discard(it, id) } }
    Function("openOverlaySettings") {
      val activity = requireNotNull(appContext.currentActivity)
      activity.startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + context.packageName)))
    }
    Function("setShake") { enabled: Boolean ->
      if (enabled) {
        require((context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).areNotificationsEnabled()) { "Allow notifications to enable shake" }
        require(Settings.canDrawOverlays(context)) { "Allow display over other apps first" }
        require(SessionStore.get(context) != null && !SessionStore.expired(context)) { "Sign in again to enable shake" }
        requireNotNull(appContext.currentActivity) { "Open FinKart to enable shake" }
        ContextCompat.startForegroundService(context, Intent(context, ShakeService::class.java))
      } else context.stopService(Intent(context, ShakeService::class.java))
      context.getSharedPreferences("shake", 0).edit().putBoolean("enabled", enabled).commit()
    }
    Function("protectScreens") {
      appContext.currentActivity?.let { activity ->
        activity.runOnUiThread { activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE) }
      }
    }
    Function("resume") {
      if (SessionStore.get(context) != null && !SessionStore.expired(context)) {
        Outbox.schedule(context)
        if (context.getSharedPreferences("shake", 0).getBoolean("enabled", false) && Settings.canDrawOverlays(context) && (context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).areNotificationsEnabled()) {
          ContextCompat.startForegroundService(context, Intent(context, ShakeService::class.java))
        }
      }
    }
  }
}
