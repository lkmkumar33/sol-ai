# Test results (31 Dec 2026)

| Check | Result |
|---|---|
| `npx tsc --noEmit` | 0 errors |
| `npx eslint . --max-warnings 0` | 0 errors, 0 warnings |
| `npx jest` | 433 of 433 suites; 8824 passed, 2 skipped, 0 failed |
| Kotlin phone-control files | Compiled with kotlinc against hand-written React Native stubs; not a full build |
| Android APK build | Not run |
| Independent review | Not done |

The 2 skipped tests were already skipped in your source. ESLint also prints a notice that the `baseline-browser-mapping` data is old. It comes from a development tool, not your code.
