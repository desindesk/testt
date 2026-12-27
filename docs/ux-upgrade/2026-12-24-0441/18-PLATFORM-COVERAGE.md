# Platforms

| Platform | State | What was done |
|---|---|---|
| Browser (Chromium, light and dark) | PASS | All browser suites and pictures |
| Browser as a phone, 390 px with touch | PARTIAL | Pictures, width and target checks. No real phone |
| Firefox and Safari | NOT VERIFIED | Not run |
| Desktop files in Electron 45.6.1 on Linux | PASS | Ten steps with real folders. Only the system keyring was replaced, because this container has none |
| Windows | NOT VERIFIED | Both installers were built. Neither was installed or started |
| macOS | NOT VERIFIED | Not built |
| Network drive, Google Drive, OneDrive, Dropbox | NOT VERIFIED | No such storage here. The rules are covered by tests |
| Mobile app (`apps/mobile`) | PARTIAL | Builds with the new button sizes. Not run on a device |
| PostgreSQL 17 | NOT VERIFIED here | Tests here use PGlite. The project's CI uses PostgreSQL, and nothing was pushed |
