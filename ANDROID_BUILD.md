# BAPER SHOHOR — Native Android Build Guide

- **App Name:** `BAPER SHOHOR`
- **Package / Application ID:** `com.dip.bapershohor`
- **Wrapper:** Capacitor `7.6.11` (preserves 100% of the React + Three.js game, maps, audio, controls, and `localStorage` saves)
- **Android SDK:** `compileSdk 35`, `targetSdk 35`, `minSdk 23`, `buildToolsVersion 35.0.0`
- **Java JDK:** JDK `21` (`JavaVersion.VERSION_21`)
- **Gradle / AGP:** Gradle Wrapper `8.11.1` / Android Gradle Plugin `8.7.2`

---

## 1. Prerequisites (on your local PC / Mac)

1. **Java JDK 21** — Install Eclipse Temurin 21 (or Android Studio's bundled JBR 21) and set `JAVA_HOME`.
   - macOS/Linux: `export JAVA_HOME=/path/to/jdk-21`
   - Windows (PowerShell): `$env:JAVA_HOME="C:\Program Files\Eclipse Adoptium\jdk-21..."`
2. **Android Studio + Android SDK 35** — Via **SDK Manager**, install:
   - **Android SDK Platform 35** (`platforms;android-35`)
   - **Android SDK Build-Tools 35.0.0** (`build-tools;35.0.0`)
   - **Android SDK Platform-Tools** (`platform-tools`)
   - Set `ANDROID_HOME` (or copy `android/local.properties.example` to `android/local.properties` — never committed to git).

Verify your tools:
```bash
java -version          # Should report 21.x
echo "$JAVA_HOME"
echo "$ANDROID_HOME"
```

---

## 2. Sync Latest Web Game Assets into Android

Whenever you change the React/Three.js game code, rebuild and sync:
```bash
npm install
npm run cap:sync
```
This builds `dist/` and copies all bundled game files into `android/app/src/main/assets/public/`.

---

## 3. Build Outputs

### Debug APK (for direct phone testing)
```bash
npm run android:debug
```
Output: `android/app/build/outputs/apk/debug/app-debug.apk`

### Open in Android Studio (recommended for emulator & device debugging)
```bash
npm run android:open
```
In Android Studio: let **Gradle Sync** complete, then choose **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

### Configure External Release Signing (No Secrets in Repo)
Generate a private keystore outside the repository (keep a safe backup!):
```bash
keytool -genkeypair -v -keystore ~/baper-shohor-release.jks \
  -alias baper-shohor -keyalg RSA -keysize 2048 -validity 10000
```
Then either:
- Copy `android/keystore.properties.example` → `android/keystore.properties` (gitignored) and fill in your local path & passwords, **OR**
- Export environment variables before building:
  - `BAPER_SHOHOR_KEYSTORE_PATH`
  - `BAPER_SHOHOR_KEYSTORE_PASSWORD`
  - `BAPER_SHOHOR_KEY_ALIAS`
  - `BAPER_SHOHOR_KEY_PASSWORD`

### Release APK
```bash
npm run android:release
```
Output: `android/app/build/outputs/apk/release/app-release.apk` (signed if external keystore is configured, unsigned otherwise).

### Release Android App Bundle (`.aab` for Google Play)
```bash
npm run android:bundle
```
Output: `android/app/build/outputs/bundle/release/app-release.aab`

---

## 4. Build APK Automatically with GitHub Actions (No Local PC Needed)

A ready-to-run workflow is included at `.github/workflows/build-android-apk.yml`.

1. Push/upload this project to a GitHub repository (`main` or `master` branch).
2. Open the repository on GitHub → click the **Actions** tab.
3. The **Build Android APK (BAPER SHOHOR)** workflow runs automatically (or click **Run workflow** and choose `debug` or `release`).
4. When it finishes (~3–5 minutes), scroll down to **Artifacts** and download **`baper-shohor-debug-apk`** to get `app-debug.apk`.

### Optional: Signed Release APK / AAB in GitHub Actions
In your GitHub repo go to **Settings → Secrets and variables → Actions** and add:
- `BAPER_SHOHOR_KEYSTORE_BASE64` (base64 output of your `.jks` keystore file)
- `BAPER_SHOHOR_KEYSTORE_PASSWORD`
- `BAPER_SHOHOR_KEY_ALIAS`
- `BAPER_SHOHOR_KEY_PASSWORD`

Then run **Build Android APK (BAPER SHOHOR)** with `build_type = release` to download signed `baper-shohor-release-apk` and `baper-shohor-release-aab`.

---

## 5. What Is Configured & Ready

- **Configured in this workspace:**
  - Capacitor 7 wrapper (`capacitor.config.json`) with `com.dip.bapershohor`, `BAPER SHOHOR`, dark background `#0b0e14`, and stable HTTPS WebView origin for persistent `localStorage` saves.
  - Native `android/` Gradle project (`settings.gradle`, `build.gradle`, `variables.gradle`, `gradle.properties`, `gradle/wrapper/*`, `app/build.gradle`).
  - JDK 21 compile compatibility, SDK 35 + Build Tools 35.0.0 targets, conditional external signing, and AAB splits.
  - `AndroidManifest.xml` locked to `sensorLandscape`, hardware acceleration enabled, HTTPS-only, minimal `INTERNET` permission.
  - `MainActivity.java` with immersive sticky fullscreen, keep-screen-on, display cutout support, WebGL/Web Audio optimizations, and persistent DOM storage.
  - Branded adaptive vector icon and dark SplashScreen theme (`#0b0e14`, `#d4af37`, `#ea580c`).
  - Bundled web assets synced into `android/app/src/main/assets/public/`.
  - Verified Debug APK built at `android/app/build/outputs/apk/debug/app-debug.apk`.
  - GitHub Actions workflow `.github/workflows/build-android-apk.yml` for automated cloud APK/AAB builds.
