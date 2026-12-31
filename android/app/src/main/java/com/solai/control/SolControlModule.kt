package com.solai.control

import android.Manifest
import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.AlarmClock
import android.provider.ContactsContract
import android.provider.Settings
import android.provider.Telephony
import android.widget.Toast
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import kotlin.concurrent.thread

class SolControlModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {

  // Waits are timed here because JavaScript timers pause in the background.
  private val main = Handler(Looper.getMainLooper())
  @Volatile private var stopped = false

  override fun getName() = "SolControl"

  @ReactMethod
  fun addListener(eventName: String) {}

  @ReactMethod
  fun removeListeners(count: Double) {}

  private fun withService(promise: Promise, work: (SolControlService) -> Any?) {
    main.post {
      val service = SolControlService.instance
      if (service == null) {
        promise.reject("SERVICE_OFF", "Sol's accessibility service is off")
        return@post
      }
      val keyguard = service.getSystemService(KeyguardManager::class.java)
      if (keyguard.isKeyguardLocked) {
        promise.reject("LOCKED", "Unlock the phone first")
        return@post
      }
      try {
        promise.resolve(work(service))
      } catch (error: Exception) {
        promise.reject("CONTROL_FAILED", error.message, error)
      }
    }
  }

  @ReactMethod
  fun isEnabled(promise: Promise) {
    promise.resolve(SolControlService.instance != null)
  }

  @ReactMethod
  fun openSettings() {
    context.startActivity(
      Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    )
  }

  @ReactMethod
  fun listApps(promise: Promise) {
    val packages = context.packageManager
    val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    val apps = Arguments.createArray()
    for (entry in packages.queryIntentActivities(launcher, 0)) {
      apps.pushMap(Arguments.createMap().apply {
        putString("name", entry.loadLabel(packages).toString())
        putString("packageName", entry.activityInfo.packageName)
      })
    }
    promise.resolve(apps)
  }

  @ReactMethod
  fun openApp(packageName: String, promise: Promise) = withService(promise) { service ->
    val intent = context.packageManager.getLaunchIntentForPackage(packageName)
    if (intent != null) {
      service.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    intent != null
  }

  private fun allowed(permission: String) =
    context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

  @ReactMethod
  fun listContacts(promise: Promise) {
    if (!allowed(Manifest.permission.READ_CONTACTS)) {
      promise.reject("NO_PERMISSION", "Allow contacts for Phone Control first")
      return
    }
    // Off the UI thread: large phone books take a while.
    thread {
      try {
        val contacts = Arguments.createArray()
        val phone = ContactsContract.CommonDataKinds.Phone.CONTENT_URI
        val columns = arrayOf(
          ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
          ContactsContract.CommonDataKinds.Phone.NUMBER,
        )
        context.contentResolver.query(phone, columns, null, null, null)?.use { row ->
          while (row.moveToNext()) {
            val name = row.getString(0) ?: continue
            val number = row.getString(1) ?: continue
            contacts.pushMap(Arguments.createMap().apply {
              putString("name", name)
              putString("number", number)
            })
          }
        }
        promise.resolve(contacts)
      } catch (error: Exception) {
        promise.reject("CONTACTS_FAILED", error.message, error)
      }
    }
  }

  // Digits only: codes with * or # can change phone settings.
  private val dialable = Regex("^\\+?[0-9]{3,15}$")

  @ReactMethod
  fun call(number: String, promise: Promise) = withService(promise) { service ->
    if (!allowed(Manifest.permission.CALL_PHONE) || !dialable.matches(number)) {
      false
    } else {
      service.startActivity(
        Intent(Intent.ACTION_CALL, Uri.fromParts("tel", number, null))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
      service.showCallBar {
        if (SolCalls.end(context)) service.hideCallBar()
        else Toast.makeText(context, "Could not end the call", Toast.LENGTH_SHORT).show()
      }
      true
    }
  }

  @ReactMethod
  fun endCall(promise: Promise) = withService(promise) { service ->
    SolCalls.end(context).also { if (it) service.hideCallBar() }
  }

  @ReactMethod
  fun answerCall(promise: Promise) = withService(promise) { SolCalls.answer(context) }

  @ReactMethod
  fun callControlsShown(promise: Promise) {
    promise.resolve(SolCalls.controlsShown(context))
  }

  @ReactMethod
  fun showCallControls(show: Boolean, promise: Promise) {
    promise.resolve(SolCalls.showControls(context, show))
  }

  /** Route from the current location; Google Maps works out the distance. */
  @ReactMethod
  fun openDirections(place: String, promise: Promise) = withService(promise) { service ->
    val link = "https://www.google.com/maps/dir/?api=1&destination=${Uri.encode(place)}"
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(link))
      .setPackage("com.google.android.apps.maps")
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    runCatching { service.startActivity(intent) }.isSuccess
  }

  /** A reminder in the phone's own clock app, so it rings even if Sol is closed. */
  @ReactMethod
  fun setAlarm(hour: Int, minute: Int, label: String, promise: Promise) = withService(promise) { service ->
    startClock(
      service,
      Intent(AlarmClock.ACTION_SET_ALARM)
        .putExtra(AlarmClock.EXTRA_HOUR, hour)
        .putExtra(AlarmClock.EXTRA_MINUTES, minute)
        .putExtra(AlarmClock.EXTRA_MESSAGE, label),
    )
  }

  @ReactMethod
  fun setTimer(seconds: Int, label: String, promise: Promise) = withService(promise) { service ->
    startClock(
      service,
      Intent(AlarmClock.ACTION_SET_TIMER)
        .putExtra(AlarmClock.EXTRA_LENGTH, seconds)
        .putExtra(AlarmClock.EXTRA_MESSAGE, label),
    )
  }

  private fun startClock(service: SolControlService, intent: Intent): Boolean {
    intent.putExtra(AlarmClock.EXTRA_SKIP_UI, true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return runCatching { service.startActivity(intent) }.isSuccess
  }

  /** Opens the chat with the text filled in. Returns that app's package, or "". */
  @ReactMethod
  fun openMessage(app: String, number: String, text: String, promise: Promise) =
    withService(promise) { service ->
      if (!dialable.matches(number)) return@withService ""
      val candidates: List<String?>
      val intent: Intent
      if (app == "sms") {
        candidates = listOf(Telephony.Sms.getDefaultSmsPackage(context))
        intent = Intent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", number, null))
          .putExtra("sms_body", text)
      } else {
        candidates = listOf("com.whatsapp", "com.whatsapp.w4b")
        val link = "https://wa.me/${number.removePrefix("+")}?text=${Uri.encode(text)}"
        intent = Intent(Intent.ACTION_VIEW, Uri.parse(link))
      }
      val target = candidates.filterNotNull().firstOrNull {
        context.packageManager.getLaunchIntentForPackage(it) != null
      } ?: return@withService ""
      service.startActivity(intent.setPackage(target).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      target
    }

  @ReactMethod
  fun readScreen(promise: Promise) = withService(promise) { service ->
    val shot = service.readScreen()
    val items = Arguments.createArray()
    shot.items.forEachIndexed { index, item ->
      items.pushMap(Arguments.createMap().apply {
        putInt("index", index)
        putString("label", item.label)
        putString("viewId", item.viewId)
        putString("role", item.role)
        putBoolean("clickable", item.clickable)
        putBoolean("editable", item.editable)
        putBoolean("password", item.password)
      })
    }
    Arguments.createMap().apply {
      putInt("id", shot.id)
      putString("packageName", shot.packageName)
      putBoolean("ownApp", shot.packageName == context.packageName)
      putArray("items", items)
    }
  }

  @ReactMethod
  fun tap(snapshotId: Int, index: Int, promise: Promise) =
    withService(promise) { it.tap(snapshotId, index) }

  @ReactMethod
  fun typeText(snapshotId: Int, index: Int, text: String, promise: Promise) =
    withService(promise) { it.typeText(snapshotId, index, text) }

  @ReactMethod
  fun scroll(direction: String, promise: Promise) = withService(promise) { it.scroll(direction) }

  @ReactMethod
  fun pressBack(promise: Promise) = withService(promise) {
    it.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
  }

  @ReactMethod
  fun goHome(promise: Promise) = withService(promise) {
    it.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME)
  }

  @ReactMethod
  fun confirm(message: String, promise: Promise) {
    main.post {
      val service = SolControlService.instance
      if (service == null) promise.resolve(false)
      else service.askUser(message) { allowed -> promise.resolve(allowed) }
    }
  }

  @ReactMethod
  fun startSession(promise: Promise) = withService(promise) { service ->
    stopped = false
    service.showStopBar {
      stopped = true
      service.answerPending(false)
      context
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("SolControlStop", null)
    }
    true
  }

  @ReactMethod
  fun endSession(message: String, promise: Promise) {
    main.post {
      SolControlService.instance?.hideOverlays()
      if (message.isNotBlank()) Toast.makeText(context, message, Toast.LENGTH_LONG).show()
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun isStopped(promise: Promise) {
    promise.resolve(stopped || SolControlService.instance == null)
  }

  @ReactMethod
  fun settle(millis: Int, promise: Promise) {
    main.postDelayed({ promise.resolve(true) }, millis.toLong())
  }
}
