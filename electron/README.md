# Windows shell

The Electron client is a deliberately thin desktop shell. It loads the open Damwatch web/API server from `DAM_SERVER_URL` (default: `http://localhost:3580`) and does not contain controller URLs, hardware polling, gate commands, credentials, or authentication logic.

## Development

```bash
DAM_SERVER_URL=http://localhost:3580 npx electron electron/main.cjs
```

## Package

```bash
npm run package:windows
```

The NSIS installer is written to `artifacts/windows/`. The monitoring server and its worker remain separate processes and must be running at the configured URL.
