# Voice barge-in implementation

## What changed

- Added a native full-duplex PCM capture module for Android and iOS.
- Android registers the existing `com.solai.voice.VoiceCapturePackage` native module and captures with `VOICE_COMMUNICATION` and explicitly enables the platform `AcousticEchoCanceler` for the recorder's audio session. It reports capability only when the effect is available and enabled.
- iOS uses an `AVAudioEngine` input node with voice processing enabled and configures the audio session for `.voiceChat`. It reports capability only after voice processing and the capture engine start successfully.
- The voice controller starts this capture only while Sol is speaking. Once the endpointer recognizes user speech, it interrupts the current reply, keeps buffering the user's utterance, and submits it after the configured silence endpoint.
- Turn-generation checks prevent a completed interrupted turn from restarting the microphone or overwriting the new turn.
- If the native module is absent or echo cancellation cannot be enabled, the app retains the existing half-duplex flow. It does not intentionally run an unprocessed full-duplex microphone beside TTS.

## Important platform behavior

This is a best-effort native implementation, not a universal guarantee. AEC behavior varies by Android vendor, audio route, Bluetooth device, iOS version, and playback path. The iOS API confirms that voice processing was enabled, but cannot certify acoustic performance in a real room. Some devices may still have residual echo or suppress quiet speech.

## Required verification before release

1. Install dependencies and run `yarn typecheck`, `yarn lint`, and `yarn test`.
2. Build Android and iOS with the native toolchains.
3. On physical Android devices, test speaker playback, wired headphones, Bluetooth, low volume, loud volume, route changes, and devices where `AcousticEchoCanceler.isAvailable()` is false.
4. On physical iPhones, test speaker playback, receiver/headphones, Bluetooth, route changes, calls, Siri, and alarms.
5. Confirm Sol stops speaking on the first user utterance, does not transcribe its own TTS, waits for the user's silence endpoint, then answers once.
6. Confirm mute, app backgrounding, interruptions, session exit, and repeated rapid barge-ins do not leave the microphone running.

## Current verification status

Source-level changes are included. This workspace does not contain `node_modules` or iOS Pods, and the build environment cannot download the configured Gradle distribution. Therefore Android/iOS compilation and physical-device acoustic behavior have not been verified here. Do not treat this feature as release-certified until the checklist above passes.
