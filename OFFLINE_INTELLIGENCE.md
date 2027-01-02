# Offline Intelligence layer

This fork now includes a local-first memory and knowledge layer around the existing SolAI chat pipeline. It does not modify, fine-tune, or replace any GGUF model and does not make network requests.

## Included in this source revision

- Device-local date, time and timezone are injected into each chat request.
- Relevant saved records and memories are retrieved and appended to the existing system prompt.
- First-person durable statements are automatically considered for memory (identity, preferences, project/device details, and explicit remember requests). Arbitrary chat text and assistant guesses are not automatically stored.
- Memory and knowledge are stored separately from chat sessions in AsyncStorage. Deleting a chat does not delete either store.
- A Knowledge & Memory card is available in Settings. It supports manual knowledge entry, listing/deleting records and memories, and clearing the independent stores.
- TXT, Markdown and JSON files can be imported as local knowledge.
- Knowledge updates that match an existing title deactivate the older record and retain it in history; the newest record is used for retrieval.
- System instructions tell the model to ask the user when a requested fact is missing, and to prefer newer records when records conflict.

## Important limitations (do not mistake these for full semantic RAG)

- Retrieval currently uses an offline keyword-overlap scorer. It is a lightweight lexical RAG baseline, not vector/embedding semantic search.
- No embedding model is bundled. True semantic retrieval needs a compatible embedding model plus tokenizer/preprocessing assets to be imported or bundled and then wired to ONNX Runtime.
- PDF and DOCX extraction are not implemented in this revision. The importer accepts TXT, Markdown and JSON. Scanned PDFs would additionally need offline OCR.
- Automatic memory extraction is deliberately conservative and rule-based. It is not a background learning or weight-update process. Review saved memories and delete anything unwanted in Settings.
- The app does not autonomously discover new facts while offline. The user must enter or import updated information.
- No Android APK is included. A native Android build and on-device tests are required before installing; this environment did not run Gradle or validate device behavior.

## Storage and privacy

The knowledge and memory JSON stores are kept in the app's private AsyncStorage area. They persist across app restarts and chat deletion. Clearing app data or uninstalling the app may remove them. Export/backup and encryption-at-rest controls are not added here. Do not save passwords, API keys, recovery codes or other secrets as memories.

## Files added/changed

- `src/services/offlineIntelligence/index.ts`
- `src/services/offlineIntelligence/__tests__/index.test.ts`
- `src/components/OfflineKnowledgeManager/OfflineKnowledgeManager.tsx`
- `src/components/OfflineKnowledgeManager/index.ts`
- `src/hooks/useChatSession.ts` (runtime/context injection and automatic memory capture)
- `src/screens/SettingsScreen/SettingsScreen.tsx` (Knowledge & Memory settings card)

## Verification

Run `yarn typecheck`, `yarn lint`, `yarn test src/services/offlineIntelligence/__tests__/index.test.ts`, and then build on an Android machine with the project's required Android SDK/NDK and native dependencies. This patch has not been validated on a physical device.
