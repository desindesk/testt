# Creative Work OS — Local Demo Edition

A single Windows app with everything built in: the real API, a database saved on this computer, and a simple local sign-in. No separate server, no environment variables, no internet account.

For real office collaboration, use **Server Connection** in the Local Demo installer to connect to a separately configured HTTPS CWOS server. The office server uses PostgreSQL and Auth0. Follow the [Windows server setup](lan-office/03-WINDOWS-LAN-SERVER-SETUP.md) and the [employee installation guide](lan-office/04-EMPLOYEE-INSTALLATION-GUIDE.md).

> **Not for production or real client data.** It runs on one computer only and has no syncing between people. Anyone using the computer can sign in, because the local sign-in has no password check on the "Continue with Google / Microsoft" path. The standard build (with Auth0 and a real server) is unchanged and remains the release path.

## Install and run

1. Run `Creative Work OS Local Demo Setup 0.1.0.exe` (built into `apps\desktop\release-local-demo\`). Windows SmartScreen will warn because the build is unsigned: choose *More info → Run anyway*.
   - It installs for your Windows account only, so no administrator rights are needed. The suggested folder is `%LOCALAPPDATA%\Programs\Creative Work OS Local Demo` (for example `C:\Users\<you>\AppData\Local\Programs\Creative Work OS Local Demo`), and you can choose another during setup.
   - Your demo data is kept separately in `%APPDATA%\Creative Work OS Local Demo` and stays there if you uninstall.
2. Open **Creative Work OS Local Demo** from the Start Menu or the desktop. The window title says *"Local Demo (this computer only)"*.
3. Sign up, using either:
   - **Email and password:** enter them, tick the terms box, then click **Verify now (local dev)** on the next screen. There is no email delivery on one computer.
   - **Continue with Google / Microsoft:** your browser opens a local page. Enter a name and email, and you return to the app signed in. Nothing is sent to Google or Microsoft.
4. Name your Organisation and start working.

The first launch after installing can take longer while Windows scans the new files (observed once at about 79 s); later launches take about 1–2 s. The very first start also creates the database (about 6 s).

## Use it in a web browser too (same data)

While the Local Demo app is open, the same studio is also available in any web browser **on this computer** at:

**http://127.0.0.1:47321**

The address is shown in the app's window title. Sign in with the same email you use in the app (with **Continue with Google / Microsoft**, enter the same name and email on the local page). You'll see the same Organisation, Projects, Tasks and everything else. A change made in one appears in the other as soon as you switch to it (or within about 15 seconds).

- The browser works only while the app is running, because the server lives inside the app.
- It's reachable from this computer only (loopback). Other computers on the network can't connect, by design: the local sign-in has no real password protection.
- Files from local folders (Work Space) need the desktop app; the browser shows their information but can't open local folders.
- If port 47321 is already taken, the app uses a free port instead and shows that address in the title.

## Where data is kept

- `%APPDATA%\Creative Work OS Local Demo\local-demo-data\pgdata`: the database (Projects, Tasks, Notes and so on).
- `%APPDATA%\Creative Work OS Local Demo\local-demo-data\local-users.json`: local email/password sign-ins (passwords stored as salted scrypt hashes).
- The standard app's folder (`%APPDATA%\Creative Work OS`) is separate and untouched.

Uninstalling keeps the data. To start fresh, quit the app and delete the `Creative Work OS Local Demo` folder in `%APPDATA%`. **This permanently deletes all demo data.**

## What works and what doesn't

| Works | Not available in the demo |
| --- | --- |
| Projects, Work Space metadata, Overview, Notes, Tasks, Schedule, Meetings, Reminders, Boards, Pinned, Contacts, People, Settings, Search, Dashboard | Collaboration between computers (each install is its own studio; a browser on the same computer does share it) |
| Desktop file features (local folders through the desktop app) | Real email (invitations and notifications are not delivered) |
| Restart and crash recovery (tested with a hard kill) | Password reset by email |
| Signing in again after restart with the same email | Live Google/Microsoft accounts, Stripe billing, AI provider |

## How it is built

`npm run build`, then `npm run package:desktop -- --edition=local-demo`. Output goes to `apps/desktop/release-local-demo/`.

Off Windows (Linux or macOS), set `CWOS_ELECTRON_DIST` to the unpacked `electron-vX-win32-x64.zip` for the installed Electron version, verifying it against `node_modules/electron/checksums.json`. No Wine is needed: `scripts/nsis-wine-shim` collects the installer's uninstaller with electron-builder's own `UninstallerReader` instead of running it. Add `-c.win.target=portable` for a single EXE that runs without installing.

- `apps/desktop/demo-server/index.ts`: starts the real API on PGlite saved to disk, plus the local sign-in provider. It runs in an Electron utility process and listens on `127.0.0.1` only.
- `apps/desktop/main/local-demo.ts`: launches it, waits until it's ready, passes it a cleaned environment, and shuts it down cleanly on quit.
- The edition is a **build-time constant** (`__CWOS_EDITION__`). The standard build compiles it to `false` and ships no demo server, so no environment variable can switch a standard install into demo sign-in.
- Safety: single-instance lock (two windows never open the same database), redirects only to the app's own loopback callback, PKCE required, one-time codes that expire after 5 minutes, and a constant issuer so the same email maps to the same account across launches.
- Tests: `tests/security/local-demo-edition.test.ts` and `tests/integration/local-demo-server.test.ts`. The packaged journey script is in `docs/audit/evidence/local-demo/`.
