# Dam Flood Prevention System

Open dam telemetry and gate-control monitoring for operators who need a clear view of water level, thresholds, controller health, history, and audited commands.

> **Open-network warning:** this application intentionally has no authentication. Put it behind a trusted network, VPN, firewall, or private reverse proxy before exposing it beyond a controlled environment.

## Architecture

```text
                           browser / Android / iOS / Windows
                                      │
                                      │ open HTTP API only
                                      ▼
┌──────────────────────────────────────────────────────────────────────┐
│ Damwatch server :3580                                                │
│ Next.js UI + REST routes + SQLite repository                         │
└──────────────────────────────┬───────────────────────────────────────┘
                               │ local process boundary
                               ▼
┌──────────────────────────────────────────────────────────────────────┐
│ damwatch worker                                                     │
│ polls every enabled controller every 4 seconds; records heartbeats, │
│ samples, transitions, failures, and threshold events               │
└──────────────────────────────┬───────────────────────────────────────┘
                               │ server-side HTTP only
                               ▼
                     dam controller / Smart Dam API
```

The browser and packaged clients never call controller endpoints directly. Manual open/close commands go through the server, require `confirm: true`, create an audit row, and are only marked `confirmed` after a follow-up status response agrees with the requested state. A transport acknowledgement without physical confirmation is surfaced as `transmitted_unconfirmed`.

## Features

- Light industrial responsive dashboard with a large water-level gauge, threshold markers, connection/gate/mode state, 24-hour history, statistics, alerts, and mobile navigation.
- Open JSON API with CORS headers and `OPTIONS` preflight support.
- SQLite WAL persistence for dams, samples, events, commands, aggregate records, and worker heartbeats.
- Separate four-second polling worker with per-dam in-flight protection.
- Read-only controller diagnostic route that never sends a gate or automatic-mode command.
- Capacitor Android and iOS shells that load the configured server URL.
- Electron shell and Electron Builder NSIS configuration for Windows.
- GitHub Actions workflows for Android debug APK, unsigned iOS simulator app, and Windows installer.

## Quick start

```bash
npm ci
cp .env.example .env
npm run dev
```

Open `http://localhost:3580`. In a second terminal run the server-owned poller:

```bash
npm run worker
```

For a production-style Next server:

```bash
npm run build
npm start
```

The default database is `./data/damwatch.db`; database files are ignored by Git. Override it with `DATABASE_PATH`.

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_PORT` | `3580` | Next server port |
| `HOST` | `0.0.0.0` | Next server bind host |
| `DATABASE_PATH` | `./data/damwatch.db` | SQLite file path |
| `POLL_INTERVAL_MS` | `4000` | Worker poll interval; the worker enforces a minimum of 1 second |
| `WORKER_ID` | `damwatch-worker` | Heartbeat identity for this worker process |
| `DAM_SERVER_URL` | `http://localhost:3580` | URL loaded by Capacitor/Electron clients |

No account, session, OAuth, JWT, bearer-token, API-key, or credential environment variables are supported.

## API

See [`docs/API.md`](docs/API.md) for endpoint shapes and examples.

Important routes:

- `GET /api/health`
- `GET /api/dams`
- `POST /api/dams`
- `GET/PATCH/DELETE /api/dams/:damId`
- `POST /api/dams/:damId/test` for a read-only controller status read
- `POST /api/dams/:damId/control` for audited `open`, `close`, or `automatic`
- `GET /api/dams/:damId/history?hours=24`
- `GET /api/dams/:damId/events?limit=50`
- `GET /api/dams/:damId/stats?hours=24`

## Test and verification

```bash
npm run typecheck
npm run lint
npm test
npm run build
node scripts/verify-project.mjs
```

`npm test` includes domain, controller, repository, service, collector, API-contract, UI-contract, runtime-worker, and packaging-boundary tests. The verification script scans implementation roots for host-project imports, authentication patterns, and direct controller calls.

## Packaging

The native shells are remote-server clients, not alternate controller runtimes. Set `DAM_SERVER_URL` while syncing if a phone or desktop machine must reach a server other than its own localhost:

```bash
DAM_SERVER_URL=http://192.168.1.10:3580 npx cap sync android
DAM_SERVER_URL=http://192.168.1.10:3580 npx cap sync ios
```

Android debug package:

```bash
export ANDROID_HOME=/path/to/android-sdk
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export JAVA_HOME=/path/to/jdk-17
npm run package:android
```

Windows NSIS installer (Windows host or GitHub Actions):

```bash
npm run package:windows
```

Unsigned iOS simulator build (macOS/Xcode or GitHub Actions):

```bash
npm run package:ios:simulator
```

See [`docs/PACKAGING.md`](docs/PACKAGING.md) for platform boundaries and artifact locations. Linux cannot run Xcode or produce a native Windows installer without a Windows/Wine toolchain.

## Operations

Read [`docs/OPERATIONS.md`](docs/OPERATIONS.md) before connecting a real controller. Hardware smoke checks must remain read-only. Never treat a successful HTTP command response as proof that a physical gate moved.

## Repository layout

```text
src/app/                 Next.js page and open REST routes
src/components/          Dashboard, gauge, history chart, status, alerts
src/lib/damwatch/        Domain, controller, SQLite, service, and worker logic
scripts/                 Next launcher, polling worker, verification script
capacitor.config.ts      Capacitor remote-server configuration
www/                     Offline/fallback Capacitor web asset
android/                 Generated Capacitor Android project
ios/                     Generated Capacitor iOS project
electron/                Windows desktop shell
.github/workflows/       Cross-platform package workflows
docs/                    API, operations, packaging, design, and plan notes
artifacts/               Local/CI artifact status and delivery notes
tests/                   Automated contracts and vertical-slice tests
```

## Honest platform boundary

- The Android debug APK has been built locally at `android/app/build/outputs/apk/debug/app-debug.apk` and is debug-signed.
- iOS device signing and simulator execution require macOS/Xcode; the repository contains a CI workflow that builds an unsigned simulator app.
- Windows installer execution requires Windows; the repository contains an Electron Builder NSIS workflow.
- Controller `192.168.1.52` or any other real hardware must be supplied and reachable by the operator. This repository does not claim a physical gate action without a real follow-up status response.
- Browser screenshot review depends on a display/browser runtime. HTTP page/API smoke checks remain available on headless Linux.

## License

This project is delivered as a standalone internal codebase. Do not copy credentials, private controller configuration, or production database files into source control.
