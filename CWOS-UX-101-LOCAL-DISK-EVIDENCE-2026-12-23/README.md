# UX-101: Local Disk is built in

23 December 2026. Made with the packaged Windows apps: the Local Demo edition as computer A, the standard edition with its own profile as computer B, both on one physical computer and one server.

Real: folders, Windows permissions, a network path (`\\localhost`), databases, sign-up, restart, offline start. Replaced: the click inside the Windows folder dialog. The OneDrive folder is an ordinary folder with that name.

| Test | Result | Proof |
|---|---|---|
| 01 Clean profile has Local Disk | Pass | `01-connections-first-start.png` |
| 02 Project without external storage | Pass | `02-new-project-local-disk.png` |
| 03 Connections page | Pass | `01-connections-first-start.png` |
| 04 Restart | Pass | `13-work-space-after-restart.png` |
| 05 Real folder | Pass | `04`, `05`, `06`, `07` |
| 06 NAS beside Local Disk | Pass, with a network path to this computer | `08`, `09`, `10` |
| 07 Cloud beside Local Disk | Pass, with a stand-in OneDrive folder | `09` |
| 08 Disconnect external storage | Pass | `12-disconnect-question.png` |
| 09 NAS gone | Pass | `11-nas-not-reachable.png` |
| 10 Read-only folder | Pass | `03-new-project-read-only.png` |
| 11 Cancel the folder dialog | Pass | `desktop-results.csv` |
| 12 Second computer | Pass, with a second profile on one computer | `14`, `15` |
| 13 Nothing unrelated is read | Pass | `desktop-results.csv`, `tests/native/project-storage.test.ts` |
| 14 Offline | Pass | `16`, `17`, `18` |

Pictures are in `screenshots`. Single results are in `desktop-results.csv`. Repeat with `node run-desktop-check.mjs`.
