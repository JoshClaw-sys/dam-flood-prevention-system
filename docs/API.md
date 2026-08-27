# Damwatch API

Base URL: `http://localhost:3580`

The API is intentionally open and unauthenticated. Every JSON response uses the following envelope:

```json
{ "ok": true, "result": {} }
```

Errors use:

```json
{ "ok": false, "error": { "code": "VALIDATION_ERROR", "message": "..." } }
```

Responses include `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers: Content-Type`, and `Cache-Control: no-store`.

## Health

```http
GET /api/health
```

Returns the current service timestamp and the latest worker heartbeat, or `worker: null` if the separate worker has not written one yet.

## Dams

```http
GET /api/dams
POST /api/dams
```

Create body:

```json
{
  "name": "Main dam",
  "location": "River basin",
  "controllerUrl": "http://controller.example.invalid",
  "enabled": false
}
```

An enabled dam must have a valid HTTP(S) controller URL. URLs cannot contain credentials, query parameters, or fragments.

```http
GET /api/dams/:damId
PATCH /api/dams/:damId
DELETE /api/dams/:damId
```

`GET` returns `{ dam, status }`. `PATCH` accepts the same fields as create and preserves omitted fields. `DELETE` cascades local samples, events, and command audit records.

## Read-only controller test

```http
POST /api/dams/:damId/test
```

The server performs exactly one `GET <controllerUrl>/api/status`. It never calls `/api/dam/open`, `/api/dam/close`, or `/api/dam/auto`.

A successful response contains:

```json
{
  "ok": true,
  "result": {
    "dam": {},
    "status": {
      "waterLevel": 42,
      "gateState": "closed",
      "mode": "automatic",
      "connectionState": "online",
      "thresholds": [],
      "observedAt": "2026-08-27T16:00:00.000Z",
      "receivedAt": "2026-08-27T16:00:01.000Z"
    },
    "testedAt": "2026-08-27T16:00:01.000Z"
  }
}
```

## Controls

```http
POST /api/dams/:damId/control
Content-Type: application/json
```

Supported actions:

```json
{ "action": "automatic" }
{ "action": "open", "confirm": true }
{ "action": "close", "confirm": true }
```

`open` and `close` without `confirm: true` return `CONFIRMATION_REQUIRED`. The controller transport call is followed by a status read. Results have one of these command states:

- `confirmed`: the follow-up status agrees with the requested mode/gate state.
- `transmitted_unconfirmed`: transport was accepted, but the follow-up read disagreed or failed.
- `rejected`: the controller rejected the transport request.
- `failed`: transport or command processing failed.

The API never converts transport acceptance into physical success.

## History, events, and statistics

```http
GET /api/dams/:damId/history?hours=24
GET /api/dams/:damId/events?limit=50
GET /api/dams/:damId/stats?hours=24
```

`hours` is clamped to 1–720. `limit` is clamped to 1–200. History points contain server-received timestamps, water level, gate/mode state, and an offline marker. Statistics contain sample count, average/minimum/maximum level, online percentage, threshold breach count, and last sample time.

## Preflight

```http
OPTIONS /api/health
```

Returns `204` with the CORS headers used by packaged clients.

## Controller payload compatibility

The controller adapter accepts common aliases:

- level: `waterLevel`, `water_level`, `level`, `percentage`, `percent`
- gate: `gateState`, `gate_state`, `gate`, `damGate`
- mode: `mode`, `damMode`, `operationMode`, or boolean `automatic`/`auto`/`isAutomatic`
- timestamp: `observedAt`, `observed_at`, `controllerTimestamp`, `timestamp`, `time`

Internal timestamps are normalized to UTC ISO strings and each sample gets a server-side `receivedAt`.
