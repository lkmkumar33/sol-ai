# Voice mode

All on the phone: Whisper (speech to text), your loaded model (reply), the app's voice (speech).

| Job | File |
| --- | --- |
| Session, turns, interruption, live captions | src/hooks/useVoiceMode.ts |
| Speaking / paused / finished detection | src/services/voice/endpointer.ts |
| Transcribe, send, speak | src/services/voice/cascadeEngine.ts |
| Echo-cancelled mic (Android) | android/app/src/main/java/com/solai/voice/VoiceCaptureModule.kt |
| Screen | src/components/VoiceModeView/VoiceModeView.tsx |

## Behaviour
- Words appear while you speak. They are decoded again about every 0.7 s or slower, depending on the phone.
- Silence before Sol answers: Quick reply 0.6 s, Normal 0.9 s, Let me pause 2.5 s, Very long pause 5 s. A sentence ending in "and", "aur", "lekin" and the like gets 1.5 s more (at most 5 s).
- Cut in by voice while Sol is thinking or speaking. This needs the phone's echo canceller; without it use "Tap to interrupt".

- On a hot phone (Android 10+), live words pause; voice chat keeps working.

- If you go on before your words are sent, both parts are decoded as one sentence.
- One turn can be up to 90 s. Live words stop updating after 30 s.

## Not included
- No cloud speech to text or cloud TTS.
- On Android the Silero model rejects fan, typing and most music noise. A person talking on TV is still speech.

## Check on a real phone
Interrupt while speaking, interrupt twice, pause 2 s, Hindi, English, Hinglish, TV in the background, switch voice to text chat.
