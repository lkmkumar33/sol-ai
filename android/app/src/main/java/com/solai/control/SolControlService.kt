package com.solai.control

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Color
import android.media.AudioManager
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.Rect
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Reads the visible screen and acts on it, only while a task the user started
 * is running. It keeps nothing and sends nothing by itself.
 */
class SolControlService : AccessibilityService() {

  data class Item(
    val node: AccessibilityNodeInfo,
    val label: String,
    val viewId: String,
    val role: String,
    val clickable: Boolean,
    val editable: Boolean,
    val password: Boolean,
  )

  data class Snapshot(val id: Int, val packageName: String, val items: List<Item>)

  companion object {
    @Volatile var instance: SolControlService? = null
    private const val MAX_ITEMS = 80
    private const val MAX_LABEL = 200
  }

  private var snapshot: Snapshot? = null
  private var snapshotCounter = 0
  private var stopBar: View? = null
  private var confirmView: View? = null
  private var callBar: View? = null
  private var pendingAnswer: ((Boolean) -> Unit)? = null
  val main = Handler(Looper.getMainLooper())

  override fun onServiceConnected() {
    instance = this
  }

  // Events are not used: the screen is read only when a task asks for it.
  override fun onAccessibilityEvent(event: AccessibilityEvent?) {}

  override fun onInterrupt() {}

  override fun onDestroy() {
    hideOverlays()
    hideCallBar()
    instance = null
    super.onDestroy()
  }

  fun readScreen(): Snapshot {
    val items = mutableListOf<Item>()
    val root = rootInActiveWindow
    if (root != null) {
      collect(root, items)
    }
    snapshotCounter += 1
    return Snapshot(snapshotCounter, root?.packageName?.toString() ?: "", items)
      .also { snapshot = it }
  }

  private fun collect(node: AccessibilityNodeInfo, out: MutableList<Item>) {
    if (out.size >= MAX_ITEMS) return
    if (node.isVisibleToUser) {
      val useful = node.isClickable || node.isEditable || node.isScrollable ||
        !node.text.isNullOrBlank() || !node.contentDescription.isNullOrBlank()
      if (useful) out.add(describe(node))
    }
    for (i in 0 until node.childCount) {
      node.getChild(i)?.let { collect(it, out) }
    }
  }

  private fun describe(node: AccessibilityNodeInfo): Item {
    // A button often has no text of its own, only its children do.
    val label = if (node.isPassword) {
      "(password field)"
    } else {
      ownLabel(node).ifBlank { if (node.isClickable) childLabel(node, 0) else "" }
    }
    return Item(
      node = node,
      label = label.replace('\n', ' ').take(MAX_LABEL),
      viewId = node.viewIdResourceName?.substringAfter('/') ?: "",
      role = node.className?.toString()?.substringAfterLast('.') ?: "",
      clickable = node.isClickable,
      editable = node.isEditable,
      password = node.isPassword,
    )
  }

  private fun ownLabel(node: AccessibilityNodeInfo): String {
    val text = node.text?.toString().orEmpty()
    val description = node.contentDescription?.toString().orEmpty()
    return listOf(text, description).filter { it.isNotBlank() }.distinct().joinToString(" ")
  }

  private fun childLabel(node: AccessibilityNodeInfo, depth: Int): String {
    if (depth > 3) return ""
    val parts = mutableListOf<String>()
    for (i in 0 until node.childCount) {
      val child = node.getChild(i) ?: continue
      if (child.isPassword) continue
      val label = ownLabel(child).ifBlank { childLabel(child, depth + 1) }
      if (label.isNotBlank()) parts.add(label)
    }
    return parts.joinToString(" ")
  }

  /** The item, only if the screen still shows what was read. */
  private fun current(snapshotId: Int, index: Int): Item? {
    val shot = snapshot?.takeIf { it.id == snapshotId } ?: return null
    val item = shot.items.getOrNull(index) ?: return null
    if (!item.node.refresh() || !item.node.isVisibleToUser) return null
    if (rootInActiveWindow?.packageName?.toString() != shot.packageName) return null
    return item.takeIf { describe(item.node).label == item.label }
  }

  fun tap(snapshotId: Int, index: Int): Boolean {
    val item = current(snapshotId, index) ?: return false
    if (item.clickable && item.node.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
      return true
    }
    // Plain text rows: touch the middle of the text.
    val box = Rect().also { item.node.getBoundsInScreen(it) }
    if (box.isEmpty) return false
    val path = Path().apply { moveTo(box.exactCenterX(), box.exactCenterY()) }
    return gesture(path, 60)
  }

  fun typeText(snapshotId: Int, index: Int, text: String): Boolean {
    val item = current(snapshotId, index) ?: return false
    if (!item.editable || item.password) return false
    val args = Bundle().apply {
      putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text)
    }
    return item.node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
  }

  /** "down" shows what is further down the page. */
  fun scroll(direction: String): Boolean {
    val size = resources.displayMetrics
    val x = size.widthPixels / 2f
    val top = size.heightPixels * 0.3f
    val bottom = size.heightPixels * 0.7f
    val path = Path().apply {
      moveTo(x, if (direction == "up") top else bottom)
      lineTo(x, if (direction == "up") bottom else top)
    }
    return gesture(path, 300)
  }

  private fun gesture(path: Path, millis: Long): Boolean =
    dispatchGesture(
      GestureDescription.Builder()
        .addStroke(GestureDescription.StrokeDescription(path, 0, millis))
        .build(),
      null,
      null,
    )

  // Overlays use the accessibility window type, so no extra permission is
  // needed and they stay on top of whichever app is being controlled.

  fun showStopBar(onStop: () -> Unit) {
    hideStopBar()
    val button = Button(this).apply {
      text = "■ Stop Sol"
      setOnClickListener { onStop() }
    }
    stopBar = button
    addOverlay(button, Gravity.TOP or Gravity.END, WindowManager.LayoutParams.WRAP_CONTENT)
  }

  fun askUser(message: String, answer: (Boolean) -> Unit) {
    answerPending(false)
    pendingAnswer = answer
    val box = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setBackgroundColor(Color.parseColor("#F2101828"))
      setPadding(40, 32, 40, 32)
    }
    box.addView(TextView(this).apply {
      text = message
      setTextColor(Color.WHITE)
      textSize = 16f
    })
    box.addView(Button(this).apply {
      text = "Allow once"
      // Taps passed through another app's window on top are ignored.
      filterTouchesWhenObscured = true
      setOnClickListener { answerPending(true) }
    })
    box.addView(Button(this).apply {
      text = "No, stop"
      setOnClickListener { answerPending(false) }
    })
    confirmView = box
    addOverlay(box, Gravity.BOTTOM, WindowManager.LayoutParams.MATCH_PARENT)
  }

  fun answerPending(allowed: Boolean) {
    confirmView?.let { removeOverlay(it) }
    confirmView = null
    val answer = pendingAnswer
    pendingAnswer = null
    answer?.invoke(allowed)
  }

  /** Stays after the task ends, until the call is over. */
  fun showCallBar(onEnd: () -> Unit) {
    hideCallBar()
    val button = Button(this).apply {
      text = "End call"
      setOnClickListener { onEnd() }
    }
    callBar = button
    addOverlay(button, Gravity.TOP or Gravity.START, WindowManager.LayoutParams.WRAP_CONTENT)
    watchCall(button, false, 0)
  }

  private fun watchCall(bar: View, seenCall: Boolean, checks: Int) {
    main.postDelayed({
      if (callBar !== bar) return@postDelayed
      val mode = (getSystemService(AUDIO_SERVICE) as AudioManager).mode
      val inCall = mode != AudioManager.MODE_NORMAL
      // Gone once the call ends, or if it never started.
      if ((seenCall && !inCall) || (!seenCall && checks > 20)) hideCallBar()
      else watchCall(bar, seenCall || inCall, checks + 1)
    }, 1000)
  }

  fun hideCallBar() {
    callBar?.let { removeOverlay(it) }
    callBar = null
  }

  private fun addOverlay(view: View, gravity: Int, width: Int) {
    val params = WindowManager.LayoutParams(
      width,
      WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
      PixelFormat.TRANSLUCENT,
    ).apply { this.gravity = gravity }
    (getSystemService(WINDOW_SERVICE) as WindowManager).addView(view, params)
  }

  private fun removeOverlay(view: View) {
    runCatching { (getSystemService(WINDOW_SERVICE) as WindowManager).removeView(view) }
  }

  private fun hideStopBar() {
    stopBar?.let { removeOverlay(it) }
    stopBar = null
  }

  fun hideOverlays() {
    answerPending(false)
    hideStopBar()
  }
}
