# Windows artifact

The Electron Builder configuration produces an NSIS installer on Windows.

Expected artifact pattern:

```text
Dam-Flood-Prevention-System-Setup-<version>.exe
```

Workflow artifact: `dam-flood-prevention-windows-installer`.

Linux does not claim a Windows installer or Windows launch test. The Windows runner builds the installer from `electron/main.cjs` and loads the open server URL from `DAM_SERVER_URL`.
