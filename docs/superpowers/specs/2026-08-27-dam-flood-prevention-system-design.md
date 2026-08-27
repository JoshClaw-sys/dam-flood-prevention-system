# Dam Flood Prevention System Design

**Status:** Approved implementation basis from the user's project brief

## Goal

Build a completely standalone, open-type dam monitoring and flood-prevention system. It must not import, run inside, or depend on the Jivrus AI/Jazz system. A single server owns controller polling, persistence, safety rules, and the open HTTP API. Web, Android, iOS, and Windows surfaces consume that API.

## Architecture

```text
Dam controller(s) ──HTTP status/commands──> Smart Dam server :3580
                                             ├─ SQLite + Prisma persistence
                                             ├─ Damwatch worker (4-second polling)
                                             ├─ open REST API (no login/auth)
                                             └─ responsive monitoring UI

Android / iOS Capacitor shell ──────────────┘
Windows Electron client ────────────────────┘
Browser ────────────────────────────────────┘
```

The clients never poll a physical controller directly. They call the server API. The server is intentionally open-type as requested; network placement and firewalling are deployment responsibilities. Control operations still require an explicit confirmation field, are recorded in the audit table, and always issue a follow-up status read before reporting whether the requested state was confirmed.

## Functional scope

- Multiple dam/controller records with name, location, URL, enabled state, connection state, last success/failure, and last error.
- One default dam is available on first run, disabled until a controller URL is configured.
- Server-side polling every 4,000 ms for each enabled controller, with per-controller in-flight protection.
- Controller status parsing for water level, gate state, manual/automatic mode, threshold flags, and controller timestamp.
- UTC-normalized `observedAt` from the controller and server-side `receivedAt` for every successful read, displayed in the operator's local time zone.
- Automatic mode and manual mode. Manual open/close control requires explicit confirmation. Automatic mode relinquishes manual override.
- `confirmed` and `transmitted_unconfirmed` command results. A transport response is never presented as physical confirmation by itself.
- Threshold events at 20%, 40%, 60%, 80%, and 100%, with informational, warning, and critical severity.
- Historical samples, offline gaps, event feed, five-minute aggregates, retention cleanup, and statistics.
- Open JSON API for dashboard and packaged clients: health, dams, status, history, events, stats, settings CRUD, read-only controller test, and control commands.
- Clean light industrial monitoring UI: selected-dam context, large numeric water gauge with threshold markers, gate/mode/connection cards, verified-response state, readable history chart, alert prioritization, offline states, responsive mobile navigation, and keyboard-accessible controls.
- No authentication, session, OAuth, JWT, API-key, or login implementation.

## Domain and safety rules

1. Water level is validated to the inclusive range 0..100.
2. Enabled controllers must have an `http` or `https` URL without credentials, query, or fragment.
3. Open and close commands are rejected unless `confirm === true`.
4. Automatic is a separate command and is never treated as a manual open/close.
5. After a command transport response, the server immediately reads status again. Open is confirmed only when the follow-up says gate open and manual mode; close only when gate closed and manual mode; automatic only when mode is automatic and manual mode is false.
6. If the follow-up read fails or disagrees, the API returns `transmitted_unconfirmed` and the audit record preserves the result.
7. Read-only controller testing never sends a command.
8. Controller errors are classified without exposing credentials or raw secret-like query values.
9. The UI uses text and icons in addition to color for state communication.

## API contract

All API routes are same-origin under `/api` for the web UI and can be called from packaged clients with `Access-Control-Allow-Origin: *`.

- `GET /api/health` — liveness and worker status.
- `GET /api/dams` — list dams; creates the default record when the list is empty.
- `POST /api/dams` — create a dam.
- `PATCH /api/dams/:damId` — update dam metadata/configuration.
- `DELETE /api/dams/:damId` — remove a dam and its dependent records.
- `GET /api/dams/:damId` — selected dam plus latest status.
- `POST /api/dams/:damId/test` — read-only controller test.
- `POST /api/dams/:damId/control` — `{ action, confirm }`, where action is `open`, `close`, or `automatic`.
- `GET /api/dams/:damId/history?hours=24` — chart points, samples, and offline gaps.
- `GET /api/dams/:damId/events?limit=50` — recent alert/event feed.
- `GET /api/dams/:damId/stats?hours=24` — calculated period statistics.

Responses use ISO-8601 strings for dates and explicit `ok`, `error`, and `result` fields where relevant.

## Persistence

SQLite is the default local database. Prisma models are intentionally scoped to this project:

- `DamController`
- `DamSample`
- `DamEvent`
- `DamCommand`
- `DamAggregate`

No user/account model exists because the application is open-type. There are no auth relations or auth migrations.

## Packaging

- Android and iOS: Capacitor shells configured with `DAM_SERVER_URL`; Android debug APK is built on this Linux host. The iOS project is generated and built by the macOS GitHub Actions runner; an unsigned simulator `.app` is available without Apple signing credentials, while a device IPA requires the operator's Apple signing setup.
- Windows: Electron + Electron Builder. The Windows NSIS installer is built by the Windows GitHub Actions runner because this Linux host has no native Windows toolchain/Wine.
- All clients load the open server URL configured at build time. They do not contain controller credentials or hardware polling logic.

## Visual direction

Use a white/slate workspace with navy text, restrained blue/teal accents, amber and red only for operational severity, generous spacing, large readable values, and clear borders. Avoid neon gradients, heavy glass effects, tiny labels, and decorative dashboard clutter. The water gauge is the signature element: a calm blue fill, fixed threshold ticks, a numeric percentage, and a textual risk label. The mobile layout stacks the gauge and status cards before history and events; navigation remains usable without a hamburger-only interaction.

## Verification contract

The implementation is complete only when:

- Standalone source contains no imports, paths, package names, environment variables, or runtime references to Jivrus AI/Jazz/OpenClaw/Hermes.
- A source scan shows no authentication implementation.
- Domain, collector, API, and UI behavior have automated tests.
- TypeScript, lint, tests, Prisma generation, and production build pass.
- The server boots on port 3580 and open health/dams/history endpoints respond with JSON.
- A read-only fake controller smoke test proves collection, threshold events, and no command rows.
- Android APK build output is inspected with `file`, `aapt`/`apkanalyzer`, and archive listing.
- Windows and iOS packaging workflows are present and their platform limitations are stated honestly if this host cannot execute them.
- Existing Jivrus files have unchanged checksums/status relative to the pre-project baseline.

## Explicit limitations

Physical controller reachability, real gate actuation, real flood response, and on-device Android/iOS/Windows launch cannot be claimed from this Linux development host unless separately exercised on the operator's hardware. The included smoke tests use a fake read-only controller and never issue an open or close command.

The open API has no identity or access boundary by design. Deploy it only on a trusted LAN/VPN or behind an operator-managed network boundary.

## File layout

```text
src/app/                         Next.js UI and open API routes
src/components/                  dashboard components and charts
src/lib/damwatch/                domain, controller client, service, queries
scripts/                         worker, dev/start helpers, verification
prisma/                          standalone schema and migrations
capacitor.config.ts              Android/iOS shell configuration
electron/                        Windows client shell and builder config
.github/workflows/                platform package workflows
docs/                            design, operations, API, packaging notes
```

This project is authored independently. Existing Jivrus code is reference material only and is not copied as a runtime dependency.

## Source references used during design

- Local UI/UX Pro Max search: `products.csv` for monitoring dashboards, `charts.csv` for gauge/bullet chart and anomaly line-chart guidance, and `ux-guidelines.csv` for mobile-first and keyboard-accessible layouts.
- Existing Damwatch behavior was inspected only to preserve the previously requested safety contract; the standalone project re-authors the implementation and has its own schema, APIs, and package manifests.
