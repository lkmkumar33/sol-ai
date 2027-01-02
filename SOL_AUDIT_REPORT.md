# Audit report, 2 January 2027

Targeted audit: full automated checks, plus review of security-sensitive and recently added code. Not every file was read.

## Fixed (tests added for 1, 2, 3, 4, 5, 6)
1. Saving a note could retire a different note that shared most words.
2. A failed storage read was treated as empty, so the next save overwrote all knowledge or memories.
3. No size limit: a large import could make the knowledge store unreadable on Android.
4. DOCX import decoded `&amp;lt;` twice.
5. Calculator accepted variable and function definitions in model-written expressions.
6. Calculator failed on an out-of-range precision.
7. Only 8 knowledge entries and memories could be seen or deleted. (not unit tested)
8. Delete had no confirmation and no error message. (not unit tested)
9. axios raised from ^1.12.2 to ^1.22.0 for published advisories.

## Verification
- `tsc --noEmit`: clean. `eslint .`: clean.
- Jest: 8745 passed, 2 skipped. `ios-llama-metal.test.js` cannot run here (no Ruby).
- `l10n:validate`, `verify:fonts`: pass (zh_Hant lacks 27 keys).
- Android dev JS bundle: builds. Release bundle: not completed (sandbox limits).
- Native Android/iOS builds and on-device testing: not done.

## Remaining
- Dependency advisories, mostly through React Native and Firebase tooling. Upgrading those is a separate, tested job.
- `expr-eval` has no patched release; member access and assignment are disabled. Consider replacing it.
- `pdfjs-dist` 3.x has an advisory; `isEvalSupported: false` (already set) is the workaround. Version 4 is a breaking upgrade.
- `android:allowBackup="true"`: decide whether chats should be in device backups.
- Cleartext HTTP is allowed on purpose for LAN model servers.
- The local API server can be shared on the LAN without an API key, so anyone on that network could use it. Consider requiring a key for LAN mode.
- Concurrent saves to the knowledge store can still race.
- The knowledge screen's text is English only.
- One `ChatInput` camera test failed once under load and passed on rerun.
- No visual UI/UX or performance pass: the app was not run on a device.
