package com.solai

import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.text.StaticLayout
import android.text.TextPaint
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager
import java.io.File
import kotlin.concurrent.thread
import org.json.JSONArray

/** PDF via Android's text engine, so Hindi and other scripts shape correctly. */
class PdfExportModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "PdfExport"

  @ReactMethod
  fun create(blocksJson: String, path: String, promise: Promise) {
    thread {
      val doc = PdfDocument()
      try {
        var number = 1
        var page = doc.startPage(PdfDocument.PageInfo.Builder(595, 842, number).create())
        var y = 40f
        val line = Paint().apply { style = Paint.Style.STROKE; strokeWidth = 0.5f }

        fun layout(text: String, width: Int, size: Float, bold: Boolean): StaticLayout {
          val paint = TextPaint(Paint.ANTI_ALIAS_FLAG)
          paint.textSize = size
          paint.typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
          return StaticLayout.Builder.obtain(text, 0, text.length, paint, width).build()
        }

        fun row(cells: List<String>, size: Float, bold: Boolean, boxed: Boolean) {
          val width = 515f / cells.size
          val pad = if (boxed) 4f else 0f
          val laid = cells.map { layout(it, (width - 2 * pad).toInt().coerceAtLeast(1), size, bold) }
          // Rows move to a new page whole; anything taller than a page continues.
          val height = laid.maxOf { it.height } + 2 * pad
          if (y + height > 802f && height <= 762f) {
            doc.finishPage(page)
            page = doc.startPage(PdfDocument.PageInfo.Builder(595, 842, ++number).create())
            y = 40f
          }
          var done = 0f
          while (done < height) {
            if (y >= 801f) {
              doc.finishPage(page)
              page = doc.startPage(PdfDocument.PageInfo.Builder(595, 842, ++number).create())
              y = 40f
            }
            val part = minOf(height - done, 802f - y)
            laid.forEachIndexed { i, text ->
              val x = 40f + i * width
              page.canvas.save()
              page.canvas.clipRect(x, y, x + width, y + part)
              page.canvas.translate(x + pad, y + pad - done)
              text.draw(page.canvas)
              page.canvas.restore()
              if (boxed) page.canvas.drawRect(x, y, x + width, y + part, line)
            }
            done += part
            y += part
          }
        }

        val blocks = JSONArray(blocksJson)
        for (i in 0 until blocks.length()) {
          val block = blocks.getJSONObject(i)
          when (block.getString("kind")) {
            "h" -> row(listOf(block.getString("text")), 16f, true, false)
            "p" -> row(listOf(block.getString("text")), 11f, false, false)
            else -> {
              val rows = block.getJSONArray("rows")
              for (r in 0 until rows.length()) {
                val cells = rows.getJSONArray(r)
                row(List(cells.length()) { cells.getString(it) }, 10f, r == 0, true)
              }
            }
          }
          y += 6f
        }
        doc.finishPage(page)
        File(path).outputStream().use { doc.writeTo(it) }
        promise.resolve(path)
      } catch (e: Exception) {
        promise.reject("pdf_failed", e.message, e)
      } finally {
        doc.close()
      }
    }
  }
}

class PdfExportPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
      listOf(PdfExportModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> =
      emptyList()
}
