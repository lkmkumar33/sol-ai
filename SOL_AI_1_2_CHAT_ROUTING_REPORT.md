# Router connected to chat

## How it works
- A model added with "Use in chat" from an API connection now goes through the router.
  Typed chat and voice use the same engine, so both are covered.
- Automatic routing is off by default. With it off, only the chosen model is used.
- With it on: the chosen model goes first. Then the other connections marked Primary,
  Backup or Fallback. The strategy (priority, fastest, reliable, least-used) only
  orders these others.
- It switches on rate limit, timeout, network error or server error, and shows a
  short message naming who answered.
- It does not switch on a wrong key or permission error, after words have already
  appeared, or when you press Stop.
- With routing on, a model gets 45 seconds to start answering.
- Fallbacks without an API key are skipped (except loopback addresses).
- Gemini can now be used in chat, through its own streaming format.
- Other remote servers and on-device models work as before.

## Changed files
- New: src/services/cloudProviders/routedEngine.ts, geminiStream.ts, chatUrl.ts,
  __tests__/routedEngine.test.ts
- Changed: CloudProviderManager.ts (planChat, recordChatResult), routingPolicy.ts
  ("Network error" is now recognised), useInChat.ts and its test (Gemini allowed),
  store/ModelStore.ts (uses the router), api/openai.ts (one export),
  CloudProvidersSettings.tsx (warning text, Gemini button)
- Not changed: Orb, voice and chat screen files.
- No new libraries or licenses.

## Test results
- TypeScript: no errors
- ESLint: 0 errors, 87 warnings
- Jest: 428 of 428 suites; 8,664 tests passed, 2 skipped.
- Android JavaScript bundle: built
- APK: not built (no Android SDK here)

## Not tested / limits
- Not tried on a phone, and not with a real provider account or key.
- One model per connection. Add another connection for another model.
- Plain HTTP works only for loopback/emulator addresses, not another PC on Wi-Fi.
- Gemini: no tool calls or structured output.
- Token use is exact only when the server reports it.
