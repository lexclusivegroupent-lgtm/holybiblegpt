# Holy Bible GPT Android app

Trusted Web Activity for [https://holybiblegpt.com](https://holybiblegpt.com).

- Package: `com.christiansdeck.holybiblegpt`
- Version: `2.0` (`versionCode` 100)
- Target / compile SDK: 36
- Minimum SDK: 24

The installed app opens the live website, so a site deploy updates the Android experience without a new Play upload. Digital Asset Links must be live at `https://holybiblegpt.com/.well-known/assetlinks.json` with the Play app-signing SHA-256 before the Play build can run fullscreen.

## Build

```bash
cd android
./gradlew assembleDebug bundleRelease
```

- Debug APK: `app/build/outputs/apk/debug/app-debug.apk`
- Release AAB (unsigned unless signing env vars or `keystore.properties` are set): `app/build/outputs/bundle/release/app-release.aab`

Do not generate or commit a keystore in this repository. Signing steps are in `docs/ANDROID-RELEASE.md`.
