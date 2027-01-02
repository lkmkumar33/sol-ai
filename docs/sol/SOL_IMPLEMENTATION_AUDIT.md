# Sol AI 1.2: implementation audit

PASS means the path was traced in code and covered by an automated test. It doesn't mean it was heard or seen on a phone, and no model was run, so reply quality is not verified anywhere.

## How a message travels
`useChatSession.ts` `prepareCompletion` reads this chat's earlier turns, calls `buildGuidance` (manner, language, slang, emotion) and `setReplySpeed`, then adds the hints to the system message. Local and remote models get the same messages.

Reply speech: model tokens, `forwardTokenToTts`, `TTSStore.onAssistantMessageChunk`, `expressiveStream`, the TTS engine, playback.

| Feature | Status | Actual source file | Evidence | Required action |
|---|---|---|---|---|
| Hints reach model requests | PASS | hooks/useChatSession.ts `prepareCompletion` | useChatSession tests, conversation tests | None |
| One personality everywhere | PARTIAL | services/conversation/guidance.ts `PERSONA` | Always in voice mode. In typed chat only when a hint applies | Your system prompt stays exactly as written otherwise; existing tests require it |
| Emotion detection, confidence, mixed | PARTIAL | services/emotion/engine.ts `analyzeEmotion` | engine.test.ts, one case per emotion | Word cues only. It misses feelings said indirectly; the model has to catch those |
| Emotion changes the response | UNVERIFIED | services/emotion/response.ts `emotionHints` | The hint is in the request | Chat with each model and judge the replies |
| Voice tone detection (pitch, loudness) | FAIL | none | Not built | Needs audio features the app doesn't compute |
| Everyday Hinglish, slang, intent | PARTIAL | services/conversation/language.ts | language.test.ts | Phrase list; meaning is left to the model |
| Previous turns available | PASS | utils/chat.ts `convertToChatMessages` | chat and useChatSession tests | None |
| Context kept apart between chats | PASS | chatSessionStore, engine reads only passed turns | engine.test.ts | None |
| Summarising old context | FAIL | none | Not built | Long chats rely on the model's context handling |
| Laughter and sigh as sounds | UNVERIFIED | conversation/expression.ts, supertonic/index.ts, patches/@pocketpalai+react-native-speech | expression.test.ts | Listen on the phone with a Supertonic voice |
| Other voices skip "haha" | PASS | store/TTSStore.ts, conversation/expression.ts | expression.test.ts | None |
| Speaking speed by mood | UNVERIFIED | store/TTSStore.ts `onAssistantMessageStart` | Speed is passed to Supertonic | Listen on the phone |
| Pauses, emphasis, intonation control | FAIL | none | Engine chunking by sentence only | Depends on the TTS engine |
| Links, "e.g." cleaned while streaming | PASS | conversation/expression.ts | expression.test.ts | None |
| Selected voice kept | PASS | store/TTSStore.ts | Voice choice code unchanged; store tests | None |
| Full-duplex interruption | UNVERIFIED | hooks/useVoiceMode.ts, services/voice/ | These files are unchanged; their tests pass | Interrupt Sol on the phone |
| Cloud providers live | UNVERIFIED | existing provider code | Unchanged; no keys here | Send one message per provider |
| Offline use | UNVERIFIED | all new code is local | No network calls in the new modules | Test in aeroplane mode |
| Long-term memory, view and delete | PASS | services/offlineIntelligence/index.ts | its tests | None |
| Secrets kept out of memory | PASS | same, `rememberFromUserMessage` | code path; word and long-number filter | It can't catch every way of writing a secret |
| Switch to turn memory off | FAIL | none | No such switch | Needs a setting in the UI |
| Learning how casual you like replies | FAIL | none | Not built | Set it in the Sol Studio prompt for now |
| Hands-free phone commands in voice mode | UNVERIFIED | services/phoneControl/handsFree.ts, voiceCommand.ts, voice/cascadeEngine.ts | handsFree.test.ts, cascadeEngine.test.ts | Try on the phone; works only while Sol is on screen |
| Android build | UNVERIFIED | android/ | Build downloads are blocked here | Run "Build fork APK" on GitHub |

The long specs suggested many small files. I used fewer: `services/emotion/` (types, lexicon, engine, response) and `services/conversation/` (analyze, language, guidance, expression, speechText).
