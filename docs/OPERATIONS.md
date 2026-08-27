# Damwatch operations

## Start the two processes

The web server and hardware poller are separate processes. Start both in production with a process supervisor, Docker, or two system services.

```bash
npm run build
APP_PORT=3580 HOST=0.0.0.0 npm start
DATABASE_PATH=./data/damwatch.db POLL_INTERVAL_MS=4000 npm run worker
```

The worker owns all controller polling. The dashboard refreshes server API data but never contacts a controller directly.

## Configure a dam

1. Open the dashboard on the trusted monitoring network.
2. Add a dam under **Dam settings**.
3. Enter only an HTTP(S) base URL, without credentials, query string, or fragment.
4. Leave polling disabled until the controller is reachable from the server.
5. Use **Test connection**. This is read-only and must create no command audit row.
6. Enable server polling and save.

The server calls:

```text
GET <controllerUrl>/api/status
GET <controllerUrl>/api/dam/open
GET <controllerUrl>/api/dam/close
GET <controllerUrl>/api/dam/auto
```

## Safe control procedure

- Automatic mode is the safest default and should be selected when manual intervention is complete.
- Manual open/close actions require both the UI confirmation dialog and the API field `confirm: true`.
- A controller HTTP 2xx response means only that the transport accepted the request.
- The service immediately reads status again. Only matching gate/mode state produces `confirmed`.
- A disagreement or failed follow-up is stored and shown as `transmitted_unconfirmed`; operators must inspect the physical system through their established procedure.
- Do not retry repeatedly when the controller is offline. Inspect connectivity and the audit trail first.

## Read-only hardware smoke test

Use a fake controller or a controller test endpoint that cannot actuate hardware. Verify:

- status parsing and UTC normalization;
- one successful sample in SQLite;
- worker heartbeat phase and last poll time;
- threshold event creation without duplicate events on the next identical poll;
- history/statistics shape;
- zero rows in `commands`.

Never issue open, close, or automatic-mode commands as part of a smoke test.

## Health checks

```bash
curl -i http://127.0.0.1:3580/api/health
curl -i http://127.0.0.1:3580/api/dams
curl -i -X OPTIONS http://127.0.0.1:3580/api/health
```

A healthy web server can return `worker: null` briefly if the worker has not started. Treat worker heartbeat freshness as a separate readiness signal.

## Database

SQLite is stored at `DATABASE_PATH` and opens in WAL mode with foreign keys and a five-second busy timeout. Back up the database while the service is stopped or use SQLite-aware snapshot tooling. Never run destructive reset commands against a database containing real operational history.

The local `data/` directory and `*.db` files are ignored by Git. Keep production backups outside the repository.

## Network model

This project intentionally has no auth layer. Do not expose port 3580 directly to the public internet. Use a private LAN, Tailscale/WireGuard, firewall allowlist, or a trusted reverse proxy with its own access controls. The packaged clients inherit this trust model because they call the same open API.

## Shutdown and recovery

The worker handles `SIGINT` and `SIGTERM`, writes `stopping` and `stopped` heartbeat phases, closes SQLite, and exits. The Next launcher forwards those signals to its child process. A supervisor should restart either process after an unexpected failure and should alert when the worker heartbeat is stale.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Dashboard loads but API returns 500 | Confirm the Node ABI matches the native `better-sqlite3` binary; run `npm rebuild better-sqlite3` with the same Node used by the server. |
| Dam stays `unknown` | Start `npm run worker`, enable the dam, and inspect the worker log. |
| Dam becomes `offline` | From the monitoring server, curl the controller `/api/status`; inspect URL validation, routing, firewall, and controller availability. |
| Command is `transmitted_unconfirmed` | The transport was accepted but no matching follow-up status was observed. Do not report physical success. |
| Mobile shell shows fallback screen | Set `DAM_SERVER_URL` to a server URL reachable by the device and run `npx cap sync android` or `npx cap sync ios` again. |
