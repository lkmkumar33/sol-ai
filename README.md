# Sol AI 1.0

An Android assistant app that runs AI models on your phone, with optional cloud models through an API. Built with React Native.

## Features

- Chat with local models (GGUF), downloaded inside the app
- Optional cloud models using your own API key
- **Sol Studio**: create and manage your own assistants and roleplay characters, stored on your device
- Local knowledge and memory (import TXT, Markdown and JSON files)
- Voice input, spoken replies and hands-free voice mode
- Local API server
- Plus features are unlocked in this build, with no purchase needed

Model downloads, cloud models and web search need an internet connection.

## Requirements

- Android 7.0 or newer
- 64-bit ARM phone
- Enough free storage and RAM for the model you choose

## Build the APK with GitHub Actions

1. Open the **Actions** tab of this repository.
2. Choose **Build fork APK**, then click **Run workflow**.
3. When the run succeeds, download **solai-fork-apk** from **Artifacts**.
4. Extract it and install `app-prod-release.apk` on your phone.

If the build fails, download **build-log** from the same run.

## Build on your own computer

You need Node.js 22.21.0 or newer, Yarn 1.22, JDK 17 and the Android SDK with NDK 27.3.13750724.

```bash
node scripts/setup-fork.js
yarn install --frozen-lockfile
cd android
./gradlew assembleProdRelease -PreactNativeArchitectures=arm64-v8a
```

The install script uses Bash, so on Windows use WSL or the GitHub Actions method above. The workflow file `.github/workflows/build-fork-apk.yml` lists additional native build steps.

## Signing

Without your own release key, the APK is signed with a debug key. It is suitable for testing, not for the Play Store. Never commit your release keystore or passwords.

## More information

- [Sol Studio](SOL_STUDIO_LOCAL_ONLY.md)
- [Offline knowledge and memory](OFFLINE_INTELLIGENCE.md)
- [Open-source credits](CREDITS.md)

## License

MIT. Based on the original work by Asghar Ghorbani. See [LICENSE](LICENSE).
