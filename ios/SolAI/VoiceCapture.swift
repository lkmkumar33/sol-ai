import AVFoundation
import React

@objc(VoiceCapture)
final class VoiceCapture: RCTEventEmitter {
  private let engine = AVAudioEngine()
  private var converter: AVAudioConverter?
  private var outputFormat: AVAudioFormat?
  private var running = false

  override static func requiresMainQueueSetup() -> Bool { false }
  override func supportedEvents() -> [String]! { ["voiceCaptureData"] }

  @objc(start:chunkBytes:resolver:rejecter:)
  func start(_ sampleRate: NSNumber,
             chunkBytes: NSNumber,
             resolver resolve: @escaping RCTPromiseResolveBlock,
             rejecter reject: @escaping RCTPromiseRejectBlock) {
    stopCapture()
    do {
      let session = AVAudioSession.sharedInstance()
      try session.setCategory(.playAndRecord, mode: .voiceChat,
                              options: [.defaultToSpeaker, .allowBluetooth, .allowBluetoothA2DP])
      try session.setPreferredSampleRate(sampleRate.doubleValue)
      try session.setActive(true, options: [])

      let input = engine.inputNode
      try input.setVoiceProcessingEnabled(true)
      let inputFormat = input.outputFormat(forBus: 0)
      guard inputFormat.sampleRate > 0,
            let targetFormat = AVAudioFormat(commonFormat: .pcmFormatInt16,
                                             sampleRate: sampleRate.doubleValue,
                                             channels: 1,
                                             interleaved: true),
            let audioConverter = AVAudioConverter(from: inputFormat, to: targetFormat) else {
        try? input.setVoiceProcessingEnabled(false)
        resolve(["aecEnabled": false])
        return
      }
      converter = audioConverter
      outputFormat = targetFormat
      input.installTap(onBus: 0, bufferSize: 960, format: inputFormat) { [weak self] buffer, _ in
        guard let self, self.running else { return }
        self.convertAndEmit(buffer, targetFormat: targetFormat)
      }
      engine.prepare()
      try engine.start()
      running = true
      resolve(["aecEnabled": true])
    } catch {
      stopCapture()
      reject("voice_capture_start_failed", error.localizedDescription, error)
    }
  }

  @objc(stop:rejecter:)
  func stop(_ resolve: @escaping RCTPromiseResolveBlock,
            rejecter reject: @escaping RCTPromiseRejectBlock) {
    stopCapture()
    resolve(nil)
  }

  private func convertAndEmit(_ inputBuffer: AVAudioPCMBuffer, targetFormat: AVAudioFormat) {
    guard running else { return }
    let ratio = targetFormat.sampleRate / inputBuffer.format.sampleRate
    let capacity = AVAudioFrameCount(Double(inputBuffer.frameLength) * ratio + 64)
    guard let output = AVAudioPCMBuffer(pcmFormat: targetFormat, frameCapacity: max(capacity, 64)) else { return }
    var supplied = false
    var conversionError: NSError?
    let status = converter?.convert(to: output, error: &conversionError) { _, outStatus in
      if supplied {
        outStatus.pointee = .noDataNow
        return nil
      }
      supplied = true
      outStatus.pointee = .haveData
      return inputBuffer
    }
    guard status != .error, output.frameLength > 0,
          let samples = output.int16ChannelData?[0] else { return }
    let data = Data(bytes: samples, count: Int(output.frameLength) * MemoryLayout<Int16>.size)
    sendEvent(withName: "voiceCaptureData", body: ["data": data.base64EncodedString()])
  }

  private func stopCapture() {
    running = false
    if engine.isRunning { engine.stop() }
    engine.inputNode.removeTap(onBus: 0)
    try? engine.inputNode.setVoiceProcessingEnabled(false)
    converter = nil
    outputFormat = nil
  }

  deinit { stopCapture() }
}
