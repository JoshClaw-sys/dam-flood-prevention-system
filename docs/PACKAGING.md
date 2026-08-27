# Packaging guide

The desktop and mobile packages are thin API clients. They do not poll hardware and do not contain gate command endpoints. The server at `DAM_SERVER_URL` remains the only controller owner.

## Shared server URL

The default is `http://localhost:3580`, useful only when the packaged app runs on the same machine as the server. For a phone, simulator, or another desktop machine, set a reachable URL before syncing/building:

```bash
DAM_SERVER_URL=http://192.168.1.10:3580 npx cap sync android
DAM_SERVER_URL=http://192.168.1.10:3580 npx cap sync ios
DAM_SERVER_URL=http://192.168.1.10:3580 npm run package:windows
```

Do not place credentials, tokens, or query strings in the URL.

## Android

Project: `android/`

Local build requirements:

- Android SDK with a compatible platform/build tools;
- JDK 21 or newer (required by Capacitor 7 and the generated AGP project);
- the Gradle wrapper under `android/gradlew`.

```bash
export ANDROID_HOME=/path/to/android-sdk
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export JAVA_HOME=/path/to/jdk-21
DAM_SERVER_URL=http://192.168.1.10:3580 npx cap sync android
cd android && ./gradlew assembleDebug --no-daemon
```

Expected output: `android/app/build/outputs/apk/debug/app-debug.apk`. The local Linux build is debug-signed and uses package ID `com.joshclaw.damflood`. GitHub Actions repeats the build on `ubuntu-latest` and uploads the APK.

## iOS

Project: `ios/`

Xcode and CocoaPods are macOS-only. The repository workflow creates an unsigned simulator app and uploads `Dam-Flood-Prevention-System-Simulator.app.zip`.

```bash
npm run cap:sync:ios
npm run package:ios:simulator
```

Device installation, App Store signing, provisioning profiles, and real iPhone testing remain operator/macOS responsibilities.

## Windows Electron

Project: `electron/`

The Electron main process loads the server URL with context isolation, node integration disabled, and a sandboxed preload. It exposes only product metadata to the renderer; no controller API is bridged into Electron.

```bash
DAM_SERVER_URL=http://localhost:3580 npm run package:windows
```

The Windows workflow runs Electron Builder on `windows-latest` and uploads an NSIS installer named `Dam-Flood-Prevention-System-Setup-<version>.exe`. Linux does not claim a Windows installer unless a working Windows/Wine toolchain is present.

## CI workflows

- `.github/workflows/package-android.yml` — Android debug APK
- `.github/workflows/package-ios.yml` — unsigned iOS simulator app
- `.github/workflows/package-windows.yml` — Windows NSIS installer

Each workflow is manually dispatchable and also runs on pushes to `main`. They use no deployment credentials and accept the optional repository variable `DAM_SERVER_URL`.

## Artifact status

See `artifacts/README.md`, `artifacts/android/README.md`, `artifacts/ios/README.md`, and `artifacts/windows/README.md`. Build success is not the same as on-device launch, physical controller reachability, or gate actuation proof.
