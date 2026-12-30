package com.solai.voice

import android.content.Context
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.NoiseSuppressor
import android.os.Build
import android.os.PowerManager
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.concurrent.atomic.AtomicBoolean

/** Native full-duplex input using VOICE_COMMUNICATION + platform AEC. */
class VoiceCaptureModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {

  @Volatile private var recorder: AudioRecord? = null
  @Volatile private var aec: AcousticEchoCanceler? = null
  @Volatile private var noiseSuppressor: NoiseSuppressor? = null
  @Volatile private var worker: Thread? = null
  private val running = AtomicBoolean(false)
  @Volatile private var listenerCount = 0

  override fun getName() = "VoiceCapture"

  /** PowerManager's thermal status; 0 below Android 10 or if unreadable. */
  @ReactMethod
  fun thermalStatus(promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
      promise.resolve(0)
      return
    }
    val power = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
    promise.resolve(power?.currentThermalStatus ?: 0)
  }

  @ReactMethod
  fun addListener(eventName: String) { listenerCount++ }

  @ReactMethod
  fun removeListeners(count: Double) { listenerCount = (listenerCount - count.toInt()).coerceAtLeast(0) }

  @ReactMethod
  @Synchronized
  fun start(sampleRate: Int, chunkBytes: Int, promise: Promise) {
    try {
      stopInternal()
      if (!AcousticEchoCanceler.isAvailable()) {
        promise.reject("AEC_UNAVAILABLE", "Android acoustic echo cancellation is unavailable")
        return
      }
      val minBytes = AudioRecord.getMinBufferSize(
        sampleRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT
      )
      if (minBytes <= 0) {
        promise.reject("MIC_CONFIG_FAILED", "Unsupported microphone format")
        return
      }
      val bufferBytes = maxOf(minBytes, chunkBytes * 2)
      val audioRecord = AudioRecord(
        MediaRecorder.AudioSource.VOICE_COMMUNICATION,
        sampleRate,
        AudioFormat.CHANNEL_IN_MONO,
        AudioFormat.ENCODING_PCM_16BIT,
        bufferBytes
      )
      if (audioRecord.state != AudioRecord.STATE_INITIALIZED) {
        audioRecord.release()
        promise.reject("MIC_INIT_FAILED", "Could not initialize voice communication microphone")
        return
      }
      val echo = AcousticEchoCanceler.create(audioRecord.audioSessionId)
      if (echo == null) {
        audioRecord.release()
        promise.reject("AEC_INIT_FAILED", "Could not attach acoustic echo cancellation")
        return
      }
      echo.enabled = true
      if (!echo.enabled) {
        echo.release()
        audioRecord.release()
        promise.reject("AEC_ENABLE_FAILED", "Acoustic echo cancellation did not enable")
        return
      }
      val ns = if (NoiseSuppressor.isAvailable()) NoiseSuppressor.create(audioRecord.audioSessionId) else null
      try { ns?.enabled = true } catch (_: Exception) { }

      recorder = audioRecord
      aec = echo
      noiseSuppressor = ns
      running.set(true)
      audioRecord.startRecording()
      if (audioRecord.recordingState != AudioRecord.RECORDSTATE_RECORDING) {
        stopInternal()
        promise.reject("MIC_START_FAILED", "Microphone did not enter recording state")
        return
      }
      val buffer = ByteArray(maxOf(chunkBytes, 320))
      worker = Thread({
        android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_AUDIO)
        while (running.get()) {
          val read = try { audioRecord.read(buffer, 0, buffer.size, AudioRecord.READ_BLOCKING) } catch (_: Exception) { -1 }
          if (read > 0 && running.get()) {
            val encoded = Base64.encodeToString(buffer.copyOf(read), Base64.NO_WRAP)
            if (context.hasActiveCatalystInstance()) {
              val payload = Arguments.createMap().apply { putString("data", encoded) }
              context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("voiceCaptureData", payload)
            }
          } else if (read < 0) {
            break
          }
        }
      }, "SolVoiceCapture").also { it.start() }
      promise.resolve(Arguments.createMap().apply {
        putBoolean("aecEnabled", true)
        putBoolean("noiseSuppressionEnabled", ns?.enabled == true)
      })
    } catch (error: Exception) {
      stopInternal()
      promise.reject("VOICE_CAPTURE_START_FAILED", error.message, error)
    }
  }

  @ReactMethod
  @Synchronized
  fun stop(promise: Promise) {
    stopInternal()
    promise.resolve(null)
  }

  @Synchronized
  private fun stopInternal() {
    running.set(false)
    val oldWorker = worker
    worker = null
    try { recorder?.stop() } catch (_: Exception) { }
    if (oldWorker != null && oldWorker !== Thread.currentThread()) {
      try { oldWorker.join(500) } catch (_: InterruptedException) { Thread.currentThread().interrupt() }
    }
    try { recorder?.release() } catch (_: Exception) { }
    recorder = null
    try { aec?.release() } catch (_: Exception) { }
    aec = null
    try { noiseSuppressor?.release() } catch (_: Exception) { }
    noiseSuppressor = null
  }

  override fun invalidate() {
    stopInternal()
    super.invalidate()
  }
}
