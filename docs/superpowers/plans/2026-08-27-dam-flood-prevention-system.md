# Dam Flood Prevention System Implementation Plan

> **For agentic workers:** Implement this plan task-by-task with strict RED-GREEN-REFACTOR. The user has granted execution authority by requesting the complete codebase, packages, and repository delivery; do not pause for routine confirmations. Stop only for a blocking external dependency or a genuinely missing credential that cannot be retrieved.

**Goal:** Build a completely independent, open-type dam monitoring and flood-prevention system with a responsive dashboard, server-owned polling and safety logic, Android/iOS Capacitor shells, and a Windows Electron package.

**Architecture:** A standalone Next.js application owns the REST API, SQLite persistence, controller polling, thresholds, command confirmation, audit records, history, and statistics. Browser and packaged clients only call the open API; no client contains hardware polling or control logic. A separate worker process runs the four-second polling loop against enabled controllers.

**Tech Stack:** Next.js 16 App Router, React 18, TypeScript, better-sqlite3 with SQLite WAL, Vitest 3, Capacitor 7 Android/iOS shells, Electron + Electron Builder, GitHub Actions for Windows and unsigned iOS simulator packaging.

## Global Constraints

- The project lives at `/home/beryl-server/projects/dam-flood-prevention-system`, outside the Jivrus repository.
- The application is open-type: no login, session, OAuth, JWT, API-key, or authentication middleware exists.
- The API listens on port `3580` by default; the existing Jivrus port `3456` is not touched.
- Only the server-side worker polls controllers, once every `4000 ms` per enabled dam, with in-flight protection.
- A browser, Android shell, iOS shell, or Windows shell never talks directly to a physical controller.
- Open and close commands require `confirm: true`, are audited, and are followed by a status read before a confirmed result is returned.
- A transport response alone is never reported as a physical success; disagreement or failed follow-up returns `transmitted_unconfirmed`.
- Read-only controller tests never send an open, close, or automatic command.
- Controller timestamps are normalized to UTC; every sample also stores server-side `receivedAt`.
- Water level is inclusive `0..100`; controller URLs are HTTP(S) URLs without credentials, query strings, or fragments.
- UI is light industrial monitoring: white/slate workspace, navy text, restrained blue/teal accents, large gauge, threshold markers, readable history, clear offline/error states, and mobile-first responsive layout.
- No real controller credentials, connection strings, tokens, or secret values are written to source, fixtures, logs, or commits.
- Windows native packaging and iOS device signing are not executable on this Linux host; configure reproducible GitHub Actions and label simulator/CI outputs honestly.
- Existing Jivrus files and processes remain untouched.

---

## File Structure

```text
src/app/                             Next.js pages and open REST route handlers
src/components/                      Dashboard, gauge, chart, cards, forms
src/lib/damwatch/                    Domain types, validation, controller, repository, service, collector
src/lib/http.ts                      CORS and JSON response helpers
scripts/worker.ts                    Separate four-second polling worker
scripts/verify-project.mjs           Isolation, no-auth, and artifact verification
prisma/                              Not used: persistence is self-contained SQLite via better-sqlite3
capacitor.config.ts                  Android/iOS remote-server shell configuration
www/index.html                       Capacitor fallback asset
android/                             Generated Capacitor Android project
ios/                                 Generated Capacitor iOS project
 electron/                           Windows Electron main/preload entry points
.github/workflows/                   Windows and iOS package workflows
tests/                               Vitest domain, repository, API-contract, and collector tests
docs/                                Design, API, operations, and packaging notes
```

### Task 1: Foundation and test harness

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `next-env.d.ts`
- Create: `next.config.mjs`
- Create: `vitest.config.ts`
- Create: `.eslintrc.json`
- Create: `.env.example`
- Create: `.gitignore`
- Create: `src/test-shims/server-only.ts`
- Create: `tests/smoke.test.ts`
- Create: `README.md`

**Interfaces:**
- Produces the npm scripts `dev`, `dev:worker`, `build`, `start`, `worker`, `test`, `typecheck`, `lint`, `verify`, `cap:sync`, `package:windows`.
- `DATABASE_PATH`, `APP_PORT`, `HOST`, `POLL_INTERVAL_MS`, and `DAM_SERVER_URL` are the only runtime configuration variables.

- [ ] Write `tests/smoke.test.ts` first with assertions that the project exposes the planned test command and a package metadata check; run `npm test -- tests/smoke.test.ts` and observe the expected missing-package failure.
- [ ] Create the minimal package/config files and install only versions confirmed by `npm view`: Next 14, React 18, TypeScript 5, Vitest 2, `tsx`, `better-sqlite3`, `@types/better-sqlite3`, Capacitor 6, Electron, and Electron Builder.
- [ ] Run the smoke test and `npx tsc --noEmit`; fix configuration-only errors without adding runtime behavior.
- [ ] Write README sections for the open API warning, server/worker commands, folder layout, package commands, and truthful Linux limitations.

### Task 2: Domain contract and validation

**Files:**
- Create: `src/lib/damwatch/types.ts`
- Create: `src/lib/damwatch/validation.ts`
- Test: `tests/damwatch-validation.test.ts`

**Interfaces:**
- `DamControllerConfig`, `DamStatus`, `DamSample`, `DamEvent`, `DamCommand`, `DamSummary`, `HistoryResponse`, and `StatsResponse` are shared server/client contracts.
- `validateDamInput(input)` returns a normalized dam input or throws a typed validation error.
- `parseControllerStatus(raw, receivedAt)` returns a normalized `DamStatus` with UTC `observedAt` and server `receivedAt`.
- `thresholdsForLevel(level)` returns five threshold markers with severity and active state.

- [ ] Write failing tests for water-level bounds, invalid URL credentials/query/fragment, timestamp normalization, flexible controller field aliases, and threshold severity/active markers.
- [ ] Run the targeted validation test and verify it fails because the module/functions do not exist.
- [ ] Implement the smallest pure functions and discriminated union types needed by the tests.
- [ ] Run the targeted tests, then the full suite, and refactor only after green.

### Task 3: Controller adapter and safety command semantics

**Files:**
- Create: `src/lib/damwatch/controller-client.ts`
- Test: `tests/controller-client.test.ts`

**Interfaces:**
- `DamController` has `readStatus(): Promise<DamStatus>` and `sendCommand(action): Promise<ControllerTransportResult>`.
- `HttpDamController` accepts a validated URL, timeout, and injectable `fetch` implementation.
- Status endpoint is `GET <controllerUrl>/api/status`.
- Command endpoints are `GET <controllerUrl>/api/dam/open`, `/close`, and `/auto`, matching the previously requested controller contract.

- [ ] Write failing tests using a fetch double for successful status parsing, timeout/error classification, and command endpoint selection.
- [ ] Verify the tests fail before implementation.
- [ ] Implement timeout-controlled HTTP calls with no token/header injection and safe error messages.
- [ ] Run controller tests and typecheck; preserve the explicit distinction between transport success and physical confirmation.

### Task 4: SQLite repository and persisted audit/history data

**Files:**
- Create: `src/lib/damwatch/database.ts`
- Create: `src/lib/damwatch/repository.ts`
- Test: `tests/repository.test.ts`

**Interfaces:**
- `DamRepository` creates the schema idempotently, enables WAL/busy timeout, and owns all SQL.
- Repository methods: `ensureDefaultDam`, `listDams`, `getDam`, `createDam`, `updateDam`, `deleteDam`, `recordSuccess`, `recordFailure`, `listHistory`, `listEvents`, `getStats`, `recordCommand`, `getWorkerHeartbeat`, `recordWorkerHeartbeat`.
- Tables are `dams`, `samples`, `events`, `commands`, `aggregates`, and `worker_heartbeats`; no user/account/auth table exists.

- [ ] Write failing tests against a temporary SQLite file for default seeding, dam CRUD, sample/event/command persistence, UTC date serialization, and no command row after a read-only test.
- [ ] Run repository tests and verify they fail because the repository is absent.
- [ ] Implement schema creation and parameterized SQL. Store dates as ISO strings and booleans as integer flags.
- [ ] Add five-minute aggregate upsert behavior and derive period statistics from persisted samples.
- [ ] Run repository tests, then remove temporary database files in test teardown.

### Task 5: Damwatch service, threshold events, controls, and collector

**Files:**
- Create: `src/lib/damwatch/events.ts`
- Create: `src/lib/damwatch/statistics.ts`
- Create: `src/lib/damwatch/history.ts`
- Create: `src/lib/damwatch/service.ts`
- Create: `src/lib/damwatch/collector.ts`
- Test: `tests/damwatch-service.test.ts`
- Test: `tests/collector.test.ts`

**Interfaces:**
- `DamwatchService` receives a repository and controller factory through dependency injection.
- `testController(damId)` performs exactly one read-only status call and never calls `sendCommand`.
- `controlDam(damId, action, confirm)` rejects unconfirmed open/close, persists an audit command, sends one controller command, reads status again, and returns `confirmed` or `transmitted_unconfirmed`.
- `PollingWorker.start()`/`stop()` and `tick()` poll enabled dams with per-dam in-flight protection and update worker heartbeats.
- Threshold event creation is transition-aware and does not duplicate the same active threshold on every poll.

- [ ] Write failing tests for the read-only test invariant, confirmation rejection, confirmed open/close/automatic, disagreement fallback, failed follow-up fallback, threshold event de-duplication, worker heartbeat, and in-flight protection.
- [ ] Run both targeted test files and verify the expected missing implementation failures.
- [ ] Implement service and collector behavior against fake repositories/controllers, then connect it to the SQLite repository.
- [ ] Run the focused tests, full tests, and typecheck; correct any contract drift.

### Task 6: Open HTTP API

**Files:**
- Create: `src/lib/http.ts`
- Create: `src/app/api/health/route.ts`
- Create: `src/app/api/dams/route.ts`
- Create: `src/app/api/dams/[damId]/route.ts`
- Create: `src/app/api/dams/[damId]/test/route.ts`
- Create: `src/app/api/dams/[damId]/control/route.ts`
- Create: `src/app/api/dams/[damId]/history/route.ts`
- Create: `src/app/api/dams/[damId]/events/route.ts`
- Create: `src/app/api/dams/[damId]/stats/route.ts`
- Test: `tests/api-contract.test.ts`

**Interfaces:**
- All routes return JSON and include `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods`, and `Access-Control-Allow-Headers` headers.
- `GET /api/health`, `GET/POST /api/dams`, `GET/PATCH/DELETE /api/dams/:damId`, `POST /test`, `POST /control`, and the history/events/stats GET routes follow the design document contract.
- No route reads a cookie, session, bearer token, API key, or account identity.

- [ ] Write failing route contract tests for health, default dam listing, controller test, confirmation rejection, history/events/stats shapes, CORS, and an unauthenticated request returning normal JSON rather than 401/redirect.
- [ ] Verify the route tests fail before handlers exist.
- [ ] Implement route handlers as thin request validation/service adapters; centralize singleton repository construction without mutable worker state.
- [ ] Run API tests and typecheck. Add `OPTIONS` support where packaged clients need preflight.

### Task 7: Web dashboard UI

**Files:**
- Create: `src/app/layout.tsx`
- Create: `src/app/page.tsx`
- Create: `src/app/globals.css`
- Create: `src/components/DamDashboard.tsx`
- Create: `src/components/WaterGauge.tsx`
- Create: `src/components/WaterlineChart.tsx`
- Create: `src/components/StatusCard.tsx`
- Create: `src/components/AlertFeed.tsx`
- Test: `tests/ui-contract.test.ts`

**Interfaces:**
- `DamDashboard` owns refresh/polling of server API data and selected-dam state; it never references a physical controller URL or controller endpoint.
- `WaterGauge` accepts `level`, `thresholds`, and `riskLabel` and renders an accessible SVG gauge with text values.
- Control buttons call only `/api/dams/:damId/control` and require a browser confirmation for open/close.
- UI exposes clear loading, empty, offline, error, command-pending, confirmed, and unconfirmed states.

- [ ] Write failing UI contract tests for required labels, API path isolation, threshold marker text, accessible control labels, and responsive navigation landmarks.
- [ ] Verify tests fail before components exist.
- [ ] Implement a precise light industrial visual system with responsive CSS, 44px interaction targets, keyboard focus, reduced-motion support, no gradients/neon/glass clutter, and SVG charting without a chart dependency.
- [ ] Run UI tests, typecheck, and production build. Start port `3580` and exercise the live page/API with curl.
- [ ] Attempt browser-based review at desktop and mobile widths; if the Linux display/browser limitation prevents screenshots, report that explicitly and retain HTTP/DOM evidence.

### Task 8: Worker, operations docs, and verification script

**Files:**
- Create: `scripts/worker.ts`
- Create: `scripts/verify-project.mjs`
- Create: `docs/API.md`
- Create: `docs/OPERATIONS.md`
- Create: `docs/PACKAGING.md`
- Test: `tests/worker-boot.test.ts`

**Interfaces:**
- `npm run worker` starts a standalone process using `APP_PORT` only for shared configuration and `DATABASE_PATH` for storage.
- The worker handles SIGINT/SIGTERM, records startup/healthy/stopping heartbeat phases, and does not import any Jivrus/Hermes/OpenClaw module.
- `verify-project.mjs` checks isolation, no-auth implementation patterns, package metadata, generated package folders, and source integrity without reading secret files.

- [ ] Write a failing worker boot test that starts the worker against a temporary database and checks a heartbeat.
- [ ] Implement worker boot, graceful shutdown, and heartbeat persistence.
- [ ] Write the verification script and operations/API/packaging documentation.
- [ ] Run worker tests and the verification script after the main source exists.

### Task 9: Capacitor Android/iOS shells

**Files:**
- Create: `www/index.html`
- Create: `capacitor.config.ts`
- Create: `android/` via `npx cap add android`
- Create: `ios/` via `npx cap add ios`
- Modify: `package.json` scripts for `cap:sync` and `cap:open`
- Create: `.github/workflows/package-ios.yml`

**Interfaces:**
- App ID is `com.joshclaw.damflood`; display name is `Dam Flood Prevention System`.
- `DAM_SERVER_URL` is injected into Capacitor config; default is `http://localhost:3580`.
- Capacitor shells load the server UI and never implement controller polling or commands.
- Android package targets the installed SDK and Java runtime; iOS workflow builds an unsigned simulator `.app` because device signing credentials are not available.

- [ ] Add a minimal local fallback HTML asset and config, run `npx cap add android` and `npx cap add ios`, then `npx cap sync`.
- [ ] Verify generated projects contain no auth dependencies or controller URLs.
- [ ] Build Android debug APK with the installed SDK/JDK; inspect file type, package ID, size, and archive contents.
- [ ] Add the macOS iOS simulator workflow with `CODE_SIGNING_ALLOWED=NO` and uploaded `.app.zip` artifact.

### Task 10: Windows Electron client and CI packaging

**Files:**
- Create: `electron/main.cjs`
- Create: `electron/preload.cjs`
- Create: `electron/README.md`
- Modify: `package.json` Electron Builder configuration
- Create: `.github/workflows/package-windows.yml`

**Interfaces:**
- Electron main process loads `DAM_SERVER_URL` or `http://localhost:3580` and displays connection failures clearly.
- Electron exposes no privileged controller APIs to renderer; it only loads the web dashboard URL.
- Windows CI runs `npm ci`, packages an NSIS installer, and uploads `Dam-Flood-Prevention-System-Setup.exe`.

- [ ] Write a packaging configuration test for app ID, product name, URL default, and the absence of controller calls in Electron source.
- [ ] Implement the minimal Electron main/preload shell.
- [ ] Run local `npm run package:windows` only if the host has a usable Windows/Wine toolchain; otherwise verify configuration and rely on the Windows Actions workflow.

### Task 11: Final verification, GitHub repository, and delivery artifacts

**Files:**
- Modify: `README.md` with final commands and repository link
- Create: `artifacts/README.md`
- Create: `artifacts/android/` with verified APK or build-status note
- Create: `artifacts/windows/` with CI artifact instructions
- Create: `artifacts/ios/` with simulator/device-signing note

- [ ] Run `npm run typecheck`, `npm test`, `npm run lint`, `npm run build`, and `node scripts/verify-project.mjs` on the current tree after all edits.
- [ ] Start the web server detached on `0.0.0.0:3580`; verify `/`, `/api/health`, `/api/dams`, and an empty history endpoint using real HTTP requests.
- [ ] Run the read-only fake-controller smoke test and verify sample/event/history output plus zero command rows.
- [ ] Verify the host repository status/diff is identical to its pre-project baseline and no Jivrus process was stopped or modified.
- [ ] Create the normalized GitHub repository `JoshClaw-sys/dam-flood-prevention-system` (GitHub rejects spaces in repository slugs), initialize the local project on `main`, commit, push with no force, and verify the remote tree via `gh api`.
- [ ] Trigger/inspect Windows and iOS GitHub Actions workflows after push; do not claim native package success until their real logs/artifacts confirm it.
- [ ] Run the final isolation/no-auth scan against both local and remote source, then report exact artifact paths, URLs, passed gates, and platform limitations.

---

## Required Verification Commands

```bash
npm run typecheck
npm test
npm run lint
npm run build
node scripts/verify-project.mjs
```

Live smoke:

```bash
APP_PORT=3580 DATABASE_PATH=./data/verify.db npm run start
curl -i http://127.0.0.1:3580/api/health
curl -i http://127.0.0.1:3580/api/dams
curl -i 'http://127.0.0.1:3580/api/dams/<id>/history?hours=24'
```

Isolation/no-auth scans must return no matches for runtime imports or implementation patterns such as:

```text
JIVRUS-AI-SYSTEM, OpenClaw, Hermes Agent, next-auth, passport, jsonwebtoken,
Authorization middleware, bearer-token validation, session cookies, bcrypt,
Supabase auth, OAuth callback, login route
```

The words “open API” and “no authentication” may appear in documentation; the verification script must distinguish documentation from implementation rather than falsely failing on those explanations.

## Honest completion boundary

A source repository, local web server, Android debug APK, Electron shell, Windows workflow, and iOS simulator workflow are separate deliverables. A successful TypeScript/build gate proves compilation only. Physical gate actuation, real flood response, Android on-device launch, Windows installer launch, and iOS device installation require the operator's hardware/OS; they must be called out rather than inferred.
---

## Plan self-review

- **Spec coverage:** architecture, open API, no authentication, polling, UTC timestamps, safety confirmation, read-only testing, thresholds, history, events, stats, UI, Android, iOS, Windows, GitHub, and isolation are all mapped to Tasks 2–11.
- **Placeholder scan:** no task relies on “TBD”, “TODO”, or an undefined implementation step; external package versions are to be verified before pinning.
- **Type consistency:** `DamController`, repository methods, service methods, and route contracts are named once and reused.
- **Phantom-file scan:** every file in a task’s Files block is created/generated by a step in that task or explicitly modified by a later task.
- **Stub-then-forget scan:** no production stub is planned; the worker and platform shells have explicit implementation tasks and live verification.
- **Dual-handler scan:** HTTP API behavior lives only in Next route handlers; the worker is process-only and does not duplicate routes.
- **Port scan:** `3580` was checked as free; existing Jivrus `3456` remains separate.
- **Env coherence:** every env variable is listed in `.env.example`, README, and the runtime configuration contract; no auth variables exist.
- **Integration fragility:** the worker boot test uses readiness polling/heartbeat, not a fixed sleep; teardown uses process-group cleanup.
- **Platform boundary:** Windows and iOS builds are configured in native CI rather than falsely claimed as Linux-local artifacts.
- **No-auth boundary:** the design intentionally excludes auth tables, middleware, cookies, tokens, and OAuth; network trust warning is documented.
- **TDD boundary:** each behavior task begins with a failing test before its implementation.
- **Fresh-clone boundary:** final verification includes `npm ci`/build/test from a clean clone after the remote push.
