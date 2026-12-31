package com.solai.control

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.telecom.TelecomManager
import android.widget.Toast
import com.solai.R

/**
 * Answering and ending calls, plus lock screen buttons for both. The buttons
 * do only what the phone's own call screen does without unlocking.
 */
object SolCalls {
  const val ANSWER = "com.solai.control.ANSWER"
  const val END = "com.solai.control.END"
  private const val CHANNEL = "sol_call_controls"
  private const val NOTIFICATION = 7301

  private fun telecom(context: Context): TelecomManager? {
    val permission = context.checkSelfPermission(Manifest.permission.ANSWER_PHONE_CALLS)
    if (permission != PackageManager.PERMISSION_GRANTED) return null
    return context.getSystemService(Context.TELECOM_SERVICE) as? TelecomManager
  }

  // Both calls are deprecated but remain the way for an app that is not the dialer.
  @SuppressLint("MissingPermission") // checked in telecom()
  @Suppress("DEPRECATION")
  fun answer(context: Context): Boolean {
    val phone = telecom(context) ?: return false
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
    phone.acceptRingingCall()
    return true
  }

  /** Ends the current call, or rejects a ringing one. */
  @SuppressLint("MissingPermission")
  @Suppress("DEPRECATION")
  fun end(context: Context): Boolean {
    val phone = telecom(context) ?: return false
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return false
    return phone.endCall()
  }

  fun controlsShown(context: Context): Boolean =
    context.getSystemService(NotificationManager::class.java)
      .activeNotifications.any { it.id == NOTIFICATION }

  fun showControls(context: Context, show: Boolean): Boolean {
    val manager = context.getSystemService(NotificationManager::class.java)
    if (!show) {
      manager.cancel(NOTIFICATION)
      return true
    }
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
    if (!manager.areNotificationsEnabled()) return false
    manager.createNotificationChannel(
      NotificationChannel(CHANNEL, "Call buttons", NotificationManager.IMPORTANCE_LOW),
    )
    val notification = Notification.Builder(context, CHANNEL)
      .setSmallIcon(R.mipmap.ic_launcher)
      .setContentTitle("Sol call buttons")
      .setContentText("Answer or end a call")
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .addAction(button(context, "Answer", ANSWER, 1))
      .addAction(button(context, "End / Reject", END, 2))
      .build()
    manager.notify(NOTIFICATION, notification)
    return true
  }

  private fun button(context: Context, title: String, action: String, code: Int): Notification.Action {
    val intent = Intent(context, SolCallReceiver::class.java).setAction(action)
    val pending = PendingIntent.getBroadcast(context, code, intent, PendingIntent.FLAG_IMMUTABLE)
    return Notification.Action.Builder(null, title, pending).build()
  }
}

class SolCallReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val done = when (intent.action) {
      SolCalls.ANSWER -> SolCalls.answer(context)
      SolCalls.END -> SolCalls.end(context)
      else -> return
    }
    if (!done) {
      Toast.makeText(context, "Allow phone permission in Sol first", Toast.LENGTH_SHORT).show()
    }
  }
}
