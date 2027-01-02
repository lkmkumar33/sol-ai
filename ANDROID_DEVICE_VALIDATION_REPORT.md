# Android Device Validation Report

Date: 2026-12-28
Project: SolAI fork 1.25.1 / Sol offline-intelligence source

## Results from this environment

| Check | Result | Evidence / limitation |
|---|---|---|
| Source ZIP integrity | PASS | `unzip -t` completed without errors. |
| Android manifest XML | PASS | `android/app/src/main/AndroidManifest.xml` parsed as well-formed XML. |
| Changed offline-intelligence TypeScript syntax | PASS | TypeScript 5.8.3 `transpileModule` checked 4 TypeScript files; zero syntax diagnostics. This is not a full typecheck. |
| JSON files | PASS with note | 64 JSON files parsed. `tsconfig.json` is JSONC (comments/trailing comma), so a strict JSON parser rejects it by design; TypeScript tooling handles JSONC. |
| Android Gradle build | BLOCKED | Gradle wrapper requires Gradle 9.4.1 from `services.gradle.org`; network DNS is unavailable in this environment. No Android SDK is installed. |
| ADB / physical device | BLOCKED | `adb` is not installed and no Android device is connected to this environment. |
| Install / launch / runtime / crash validation | NOT RUN | Requires a built APK and a connected Android phone. |
| PDF/DOCX import on device | NOT RUN | Requires Android runtime testing with sample files and document picker permissions. |
| ONNX semantic model inference on device | NOT RUN | Requires a compatible ONNX embedding model/tokenizer and Android runtime execution. |

## App package / build variant

The Android `prod` flavor has application ID `com.solai.fork` (namespace `com.solai`, suffix `.fork`). The intended debug validation task is:

```powershell
cd android
.\gradlew.bat :app:assembleProdDebug
```

Expected APK path:

```text
android\app\build\outputs\apk\prod\debug\app-prod-debug.apk
```

## Physical-device validation procedure

1. On the phone, enable Developer options and USB debugging; connect by USB and approve the computer prompt.
2. On the Windows development PC, run `adb devices -l` and confirm exactly one authorized device is listed.
3. Build and install the `prodDebug` variant using the commands below.
4. Launch Sol, open chat, load a supported local GGUF model, and send a prompt.
5. Import a text PDF and DOCX with known text; verify extracted content appears in Knowledge and is retrievable from a new chat.
6. Configure a compatible ONNX embedding model and matching tokenizer; index two semantically related documents and verify semantic retrieval returns the relevant chunk for a paraphrased query.
7. Check app relaunch persistence, memory creation, newer-information conflict behavior, and that existing chats/models/voice navigation still work.
8. Capture logs if anything fails using `adb logcat -d -v time > sol-device-logcat.txt`.

Build/install commands (Windows PowerShell):

```powershell
cd <project-root>
cd android
.\gradlew.bat :app:assembleProdDebug
adb devices -l
adb install -r .\app\build\outputs\apk\prod\debug\app-prod-debug.apk
adb shell monkey -p com.solai.fork 1
```

A physical-device result must not be marked PASS until these actions are actually completed on the target phone.
