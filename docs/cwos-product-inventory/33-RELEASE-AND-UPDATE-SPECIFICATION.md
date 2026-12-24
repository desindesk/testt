# 33 — Release & Update Specification

- **Windows Desktop Installer:** `scripts/package-desktop.mjs` + `apps/desktop/packaging/electron-builder.yml` produce `Creative Work OS Setup 0.1.0.exe` (**122.3 MB** / `122,285,748` bytes) and `Creative Work OS Local Demo Setup 0.1.0.exe`. Both are **unsigned QA builds**.
- **Remote Config Validation:** `validateRemoteConfigSnapshot` in `packages/domain/src/platform/remote-config-and-release.ts` enforces signature verification, expiry, and `offlineMaxDays <= 14`.
- **Missing / Blocked (`GAP-008`, `GAP-009`):**
  - Windows Authenticode EV & Apple Developer ID code-signing certificates.
  - Real production API endpoint (currently defaults to `http://127.0.0.1:3001`) and real auto-update host (currently placeholder `updates.creativeworkos.example`).
  - Application icon assets (`apps/desktop/packaging/resources`).
  - macOS `.dmg`, Android `.apk`/`.aab`, and iOS `.ipa` native builds.
