# Windows installers

Both were built on Linux from the final code with the official Electron 45.6.1 for Windows. Its checksum matches the list that comes with the npm package.

| Installer | Use | Size | SHA-256 |
|---|---|---|---|
| `apps/desktop/release-local-demo/Creative Work OS Local Demo Setup 0.1.0.exe` | Testing by the owner. Server and database are built in | 129 MB | `a107aeda1928f3e0e5102bb4374464237c8bc988b076d95823480fd224ed0404` |
| `apps/desktop/release/Creative Work OS Setup 0.1.0.exe` | The normal app. Needs the address of a real server | 122 MB | `792e1cbf3ea37ed6517685866c519872c2b04e2c9635e3f24fa091f14e6f178d` |

**Neither was installed or started on Windows.** They are not signed, so Windows shows a warning.

The installers are not in Git and not in the archive, because of their size. They are on the computer of this session only.

## Build them again

```bash
npm run build
```

```bash
npm run package:desktop -- --edition=local-demo
```

On Linux or macOS, set `CWOS_ELECTRON_DIST` to the unpacked Windows Electron first. `docs/LOCAL-DEMO-EDITION.md` explains it.

## Old data

The Local Demo keeps its data in its own folder, so a new version opens the old studio. The new database step runs by itself at the first start. Make a copy of `%APPDATA%\Creative Work OS Local Demo` before you install over a studio that you want to keep.
