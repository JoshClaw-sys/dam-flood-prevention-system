# Android artifact

Local debug APK path after a successful build:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

Build command:

```bash
npm run package:android
```

The APK is debug-signed, targets package ID `com.joshclaw.damflood`, and loads the server URL embedded during the last Capacitor sync. Set `DAM_SERVER_URL` before syncing for a phone that cannot reach its own localhost.

GitHub Actions artifact name: `dam-flood-prevention-android-debug`.

A successful assemble proves packaging only. Install/launch and real server reachability must be checked on the operator's Android device.
