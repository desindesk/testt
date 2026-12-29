# Known issues

## Repository intake · 2026-12-09

- **Phase summary is stale.** The root README and package description identify Phases 00–02. The working tree contains later migrations and phase-labelled tests through Phase 07. Use [build status](BUILD-STATUS.md) for the inspected baseline and verify each assigned feature against its specification.
- **Current working-tree acceptance is unresolved.** The local Playwright last-run summary reports a pass but omits the revision, command and selected tests. Fresh evidence is needed for the next assigned scope, including production-path checks where applicable.
- **External and platform gates require separate evidence.** Consult the [decision and gate register](docs/decisions/decision-and-gate-register.md) for the assigned scope. This intake did not exercise a live Auth0 tenant, PostgreSQL 17 or the Windows/macOS Electron matrix.

## Phase 08 · 2026-12-10

- **Electron binary not installed locally.** `npm ci` skipped Electron's postinstall binary download, so existing Vitest suites that import `apps/desktop/main/index.ts` (which imports `electron`) fail at import time (`Error: Electron failed to install correctly`). `tests/native/phase08-note-attachments-fs.test.ts` imports the broker/registry modules directly and passes (1/1).
- **Pre-existing E2E tests referencing Phase 03 Overview placeholder.** `tests/e2e/phase03-local-first-sync.spec.ts`, `phase04-home-and-shell.spec.ts`, `phase07-work-space.spec.ts`, and `web-shell.spec.ts` reference the old temporary `save-local-note-btn` / `persisted-local-drafts` selectors in Overview and were not run in Playwright here; they should be updated to the Phase 08 `+ New Note` / autosave Overview UI when running the Playwright suite.
- **Phase 09 Project Documents boundary.** Completed in Phase 09 (full browser within Overview, personal Sort preferences, read-only Details, Manage Sources, Search integration, and Section 30 production permission verification). Remaining verification gaps: Playwright E2E browser execution and live external cloud provider (Google Drive / OneDrive / Dropbox) OAuth tests.

## Phase 12 · 2026-12-10

- **Five older Playwright tests fail at retired controls.** Both `phase03-local-first-sync` tests, `phase04-home-and-shell`, `phase07-work-space` and `web-shell` stop at the Phase 03 `Note Title` / `save-local-note-btn` selectors replaced in Phase 08. Everything after those lines is currently unchecked in the browser.
- **Tasks were not exercised in a running Electron window.** The encrypted store, IPC schema and sync outcomes are tested directly; the renderer flow was tested in Chromium with IndexedDB.
- **PostgreSQL 17 was not available locally.** Integration tests run on PGlite, which is single-connection, so row locking under genuinely concurrent connections is unproven.
- **Installed mobile Tasks are not built.** The mobile adapter only received the corrected Priority values.
- **A shared standalone Task has no editor after its creator leaves.** Assignees keep it and can progress it, as specified, but nobody can reassign or edit it. The specifications name no successor.

## Audit · 2026-12-11

Full register: [docs/audit/01-FINDINGS-AND-FIXES.md](docs/audit/01-FINDINGS-AND-FIXES.md).

- ~~**Search misses Project names, Meetings, Members and Task Comments** (AUD-20).~~ Fixed.
- ~~**Dashboard Task drill-downs ignore their filter; chart collapse not persisted** (AUD-21/22).~~ Fixed 2026-12-24.
- **Provider sign-up consent is implied, and desktop email sign-in runs in the renderer form**: product decisions (AUD-23/24).
- **Release config missing:** packaged API endpoint defaults to `127.0.0.1:3001`, placeholder update feed, no icon, unsigned (AUD-25).
- **`web-shell` E2E is timing-sensitive** after Sign out (navigates before sign-out settles); it failed once in a full run and passes in isolation.
- **Packaged-app tests left synthetic data** in `%APPDATA%\Creative Work OS` on the audit machine; safe to delete.

## Local Demo Edition · 2026-12-11

- **Demo only.** The local sign-in lets anyone using the computer in; data never syncs between computers; no email delivery or password reset. Not for real client data.
- **First launch after install can be slow** (one observed run took 79 s, then 1.3 s on every later launch), consistent with antivirus scanning the new files.
- ~~`runMigrations` swallows a checksum mismatch~~: **fixed 2026-12-11.** Only a missing `schema_migrations` table (SQLSTATE 42P01) counts as "not applied"; an edited migration now stops start-up with "Migration checksum mismatch". Regression test: `tests/integration/database-migrations.test.ts`.

## Equilibrium Enhanced v1.0 Integration Notes · 2026-12-15

- **Dark-mode token freeze:** Frozen 3-layer JS tokens in `packages/ui/src/design-system/tokens.ts` cover Light mode (`EQUILIBRIUM_ENHANCED_*`); Dark mode continues to use Ant Design `theme.darkAlgorithm`, `buildDarkSpectrumTheme` (`theme.ts`), and `tokens.css` dark overrides without altering Light tokens. See `DESIGN-SYSTEM-VIOLATIONS-AND-REMAINING-GAPS.md`.
- **Lint exclusions / pre-existing noise:** `npm run lint` reports 8 pre-existing errors / 1 warning outside UI integration scope (`.claude/worktrees/creative-work-os-security-ee8b42/**`, `design system/**`, and unused imports in `apps/api/src/modules/boards-pins/visual-boards.service.ts`); scoped UI/apps/design-test ESLint passes with 0 errors.
- **3 pre-existing E2E specs:** `phase04-home-and-shell.spec.ts` (truncated 8-byte PNG logo stub), `phase07-work-space.spec.ts` (strict-mode regex matching pin item + `cw-qa-more` button), and `web-shell.spec.ts` (`getByRole('searchbox')` vs `<textarea>` in `AskSearchComposer`) remain pre-existing test mismatches; all other E2E specs (`equilibrium-enhanced-verification`, `phase02-people`, `phase03-local-first-sync`, `phase05-projects-team-access`, `phase12-tasks`) pass.
- **Electron packaging & verification environment:** Full NSIS packaging (`npm.cmd run package:desktop` and `-- --edition=local-demo`) and Playwright `_electron` verification runs require execution outside the Windows AppContainer sandbox (`BypassSandbox: true` / normal host shell) due to Chromium GPU/sandbox and `electron-builder` 7zip cache access. Both Standard and Local Demo EXEs & NSIS installers were rebuilt and verified in sync with `apps/web/dist` in Light & Dark mode.

### Product-wide usability gates

Module-wide coverage, global shortcut registration and preferences, contextual quick creation, runtime permission and offline workflows, native platform checks, and before/after performance measurements remain open. See docs/usability-evidence/REMAINING-BLOCKERS.md.

The Windows installer still requires the unavailable NSIS dependency download. The unpacked x64 Windows build is available. This checkout has no Android or iOS native platform project or packaging script. Mobile TypeScript output is available. Product-wide review remains open for feature-specific overlays, direct-open and contextual behavior outside the exercised surfaces, and broader Project-aware capture. See docs/usability-evidence/OWNER-ACCEPTANCE.md for the owner handover.

Native Project file pins are device-local and are shown only when the source can be resolved and read on the device. Packaged UI verification is pending.

### Adaptive UI and interaction refinement · 2026-12-16

- **Native mobile is not buildable here.** There is no Android or iOS project in the repository. Touch was checked by browser emulation only. macOS was not run.
- **The mobile shell has no Work Space**, so Stage configuration is unavailable there. The mobile-width web app has it.
- **Committed history does not compile at `bfea6c7`.** It imports `SpectralEdge`, which was never committed. The working tree removes the import.
- **Two lint errors remain** in `apps/api/src/modules/boards-pins/visual-boards.service.ts` (unused type imports, pre-existing).
- ~~**`final-home-verification.spec.ts` (second test) fails.**~~ Fixed 2026-12-17: the test now opens that unassigned Project Task from its Project's Tasks, because My Work → Tasks lists only personal Tasks and Tasks assigned to you.
- **Search matches words, not questions.** "Show my pending tasks" finds nothing, so suggestions do not offer it.
- **Saving the whole Stage list is last-write-wins.** If two Admins edit at once, a Stage missing from the later save is deactivated, not deleted, and can be reactivated. Rename detects conflicts.
- **Work Space scrolling costs about 2 ms more main-thread work per frame** with 150 files than the earlier build (about 9.6 ms, still inside a 60 Hz frame).

### Flexible workspace and Chat · 2026-12-16

- **Three native tests fail on Linux**, identically on `bfea6c7` before this work: `electron-shell.test.ts` (Electron cannot start in the container), `file-connection-engine.test.ts` (rename identity) and `phase06-file-connection-engine.test.ts` (Trash preference). They were last recorded passing on Windows.
- **The repository's Playwright version has no matching browser in the cloud container.** Runs here used the pre-installed Chromium through a temporary config that is not committed.
- **Specifications do not yet describe Chat.** Product Revision 5, UX Revision 5 and Technical Draft v4 were not edited; the owner should approve the Chat, layout and attachment behaviour before it is written into them.
- **Desktop installers were not rebuilt** for this work. Only the Web build ran.
- **No native Android or iOS project exists**, so mobile builds are not possible.
- **Live AI answers are untested.** The `api.openai.com` credential on the `testt` environment is rejected by OpenAI ("nop"). Replace it in that environment's network secrets with a valid key.
- **Wide Tasks table rows are not virtualised.** `content-visibility` has no effect on table rows, and the Tasks list is bounded by the person's own Tasks.
- **Chat messages are not virtualised.** History loads 40 at a time, and estimated heights would misplace message links.

### Standalone Home, flexible workspace and universal shortcuts · 2026-12-17

- ~~**The uploaded Organisation logo is not displayed anywhere.**~~ Resolved 2026-12-17 at the owner's request: the header shows the Organisation logo beside the Organisation name again.
- **Panel sizes are not available on phones.** Below 900px wide, panels stack at full width and natural height by design; order, collapse and hide still apply.
- **Select from Project Files / Library is desktop-only.** The web app cannot read customer storage, so those menu options are not offered there.
- **Back and Forward keys are added only in the desktop app**, because browsers already provide them.
- **Native Android and iOS projects still do not exist**, so no mobile app package can be produced. The Capacitor shell packages the web build.

## Product experience review · 2026-12-22

- ~~**Browser tests lag behind approved designs.**~~ Updated 2026-12-24.
- ~~**Schedule on phones:** the Add button of the last day in the week view cannot be reached (UX-022).~~ Fixed 2026-12-24.
- ~~**Events cannot be edited after creation** (UX-003), and a file found by search opens the Project (UX-004).~~ Fixed 2026-12-24.
- **Three finished parts are used by no page:** `AiSearchWindow`, `FlexibleWorkspaceTable` and the Control Center (UX-033). Control Center access waits for the owner's founder choice.
- **No published Terms or Privacy Policy exist.** Until the three `CWOS_TERMS_*` and `CWOS_PRIVACY_URL` settings are filled, people accept version `draft` and the screen says the text is not published. `npm run doctor` reports this as an error for production. Setting a real version asks everyone once more.
- **The phone app has no terms screen.** The server refuses its workspace requests until the person accepts in the web or desktop app.
- **AI use:** a request that times out is not counted, although the provider may still charge for it. Use before migration 0024 was never recorded.
- ~~**Dark mode, long pages:** the top bar is slightly see-through.~~ Fixed 2026-12-25.
- **Dark mode:** white on the blue main button is 3.5:1 and white counts are 4.2:1, both Ant Design values (UX-017).

## Built-in Local Disk (UX-101) · 2026-12-23

- **Projects cannot be created in a browser.** A browser cannot make folders on the computer, so New Project explains it. `phase03`, `phase04`, `phase05`, `phase07` and `web-shell` still create Projects there and need rewriting.
- **Network and cloud connections belong to one computer and one account.** Each colleague connects their own. Only Owners and Admins can open the Connections page. Others can still pick a network folder with Choose folder.
- **Cloud means the folder the provider's app keeps on the computer.** CWOS recognises it by its folder name. Signing in to the provider from CWOS is not built. The old dialog, which marked an account as connected after typing its name, was removed.
- **Not checked:** the real Windows folder dialog by hand, a real NAS, real Google Drive, OneDrive or Dropbox apps, macOS, and two physical computers.
- **First folder read after installing** can pause the app for up to about 2 seconds while Windows starts its helper process.
- **`storage-first-verification.spec.ts` proves nothing.** It creates its own folder and never uses the product. `storage-connections.spec.ts` and `project-storage.test.ts` test the real behaviour.
- **Changing the local encryption key** does not re-encrypt stored cloud tokens or `local_source_metadata`. Older gap. The new storage records are covered.

## Specification audit · 2026-12-24

- **Not tested with real services:** Auth0, Stripe and email delivery ran against local stand-ins. The OpenAI credential of this environment is invalid, so no AI answer was tested.
- **Changing a password or email needs Auth0 management credentials** (`AUTH0_MGMT_CLIENT_ID`, `AUTH0_MGMT_CLIENT_SECRET`). Without them the provider sends a reset link, and after an email change that link goes to the old address.
- **The payment page needs Stripe's customer portal** to be switched on in the Stripe account.
- **Reminders on an Event, Meeting or Task are for yourself only.** Setting one for other people works for standalone reminders (UX §25.8 allows both).
- **A repeating series is created 400 days ahead** and extended by the scheduler. A series can hold 500 dates.
- **Export files are kept in the database request, not in a file store.** A very large Organisation may need a background job.
- **The owner's approved changes UX-009, UX-011 and parts of UX-033 are still not built,** because the locked specifications were not amended.
- **Native tests on Linux:** two fail here, as before this work: the Electron start and Trash preference. They pass on Windows in CI. The container runs as root without a desktop. macOS has no result yet.
- **Linux reuses file numbers.** If a file is deleted and another is created at once, Linux can give it the same inode, and the app then takes it for the old file after an edit. Windows and macOS, the supported desktop systems, are not known to do this.

## UX upgrade · 2026-12-24

Full list: [20-REMAINING-ISSUES.md](docs/ux-upgrade/2026-12-24-0441/20-REMAINING-ISSUES.md).

- **Specification text is behind the app.** Project tabs, About, Notes and Documents, More in the top bar, and deleting a Task without a question follow the approved review and need dated amendments by the owner.
- **Links from a browser into the desktop app were not tried on Windows.** The Local Demo does not register them.
- **Two native tests cannot pass in a Linux container as administrator**: the system keyring and the read-only folder. They are unchanged.
- **The floating AI button can cover a row until the page is scrolled** (UX-137, option A, chosen by the owner).
- ~~**Moving a real file has no Undo.**~~ Added 2026-12-25 for moves inside one storage. A move between two storages has none.

## Projects and Work Space · 2026-12-24

Full list: [REMAINING-ISSUES.md](audit-output/CWOS-EXPLORER-REDESIGN/REMAINING-ISSUES.md).

- **The specification text still describes My Projects in the sidebar.** It needs a dated amendment by the owner.
- **The desktop app reads at most 10,000 items from a local folder and 2,000 from a cloud folder.** Since 2026-12-25 the page says so.
- **A file has no owner and a Project has no lead in the data,** so no such value is shown.
- ~~**The browser button does not ask before it leaves a dialog** in the middle of the page.~~ It asks.

## Workspace, Projects and Project Work Space · 2026-12-24

- **Three references are missing.** The Projects picture, the Project picture and `CWOS-Explorer.html` did not arrive, so nothing was compared with them.
- **The size of Windows tiles was not compared** with Explorer side by side.
- ~~**Specifications are behind.**~~ Amended on 2026-12-24.
- ~~**A folder cannot be copied** with Add to Projects.~~ Fixed 2026-12-24.
- ~~**Dialogs in the middle of the page** do not ask on the browser's Back button.~~ They ask.
- ~~**What a person removes in a browser** stays listed in the desktop app.~~ Fixed 2026-12-24.
- **Two people who add the same shared folder separately** in one Project are two entries. Find it on this one avoids that.
- **Folders added inside a Project before 24 December 2026** in the desktop app must be added once more to show in a browser.
- **At most 10,000 files** of one folder are read and sent.
- ~~**No preview** for PDF, DWG and Office files.~~ Added 2026-12-24. A DWG without a saved picture has none.

## After the Product Specification audit · 2026-12-24

- **Nobody used a real account yet** at Auth0, Stripe, OpenAI, Google Drive, OneDrive, Dropbox or an email service. The tests use stand-ins.
- **Cloud sign-in needs a registration of this installation** at each provider (`.env.example` names the settings). Without it only the folder on the computer is offered.
- **Opened cloud files open on the provider's page.** A cloud folder lists at most 2,000 entries.
- **The phone apps show the web app.** Sign-in with Google or Microsoft leaves the app for the phone's browser and does not come back yet, so only email sign-in is meant for them. Nobody tried them on a phone. Offline work keeps to what a browser can keep. Store icons and signing are missing.
- **The iOS project was never built.** It needs a Mac with Xcode.
- **The Terms and the Privacy Policy are drafts.** A lawyer has to complete them.

## Home and AI & Search · 2026-12-25

- **A question with a file stands alone.** It is answered from the file, without the earlier questions. Other questions go on with the last three.
- **Unsent text and attachments are kept in memory.** They survive going to other pages, Minimize and Close, but not a reload or closing the app.
- **Files attached from the workspace are read only in the desktop app.** In a browser their name and details go along, and the chip says so.
- **The CWOS AI logo is a placeholder** (`data-placeholder-logo` in `AiSearchWindow.tsx`).
- **Sign in with Apple** needs an Apple connection in the identity service. It was tested with the stand-in identity service only.
- **Not checked:** answers of the real AI service, a screen reader, a real phone.
- **New Project in a browser needs the desktop app.** Without a download address in the settings of the server, a new owner is only told to ask whoever set Creative Work OS up.
- **Answers from Gmail or Outlook** were tested with made-up emails in the form Postmark sends, never with a real mailbox. Resend sends another form and is not read.
- **A Library drawing that points to files beside it** does not find them when a Member opens it as a copy for reading.
- **The phone app was never on a real phone.** Its sign-in was tested with a stand-in for the phone.
- **Search inside files** reads up to 20 MB per file and for up to 20 seconds, and says how many files it did not read. In a sheet it finds words, not numbers.
- **A desktop app used before 25 December 2026** may lack Projects, Sections or Notes that it missed then. It keeps its place in the change feed and does not ask again. Delete its folder in `%APPDATA%` once. Everything is on the server.
- **A Note or an About changed on two computers at once:** the desktop app says that there are two versions. Choosing between them is only possible in a browser.
- **Populate CWOS** has no encryption on the network, and its made-up people share one password. It was tried with several windows on one machine, not yet with two real computers.

## Shell and My Work · 2026-12-26

- **On a page with a list, the field in the header searches that list only.** Everything is searched with Ask or search, or Ctrl+K.
- **Search Meetings and Search Tasks** look at the title and the Project, not at agendas or comments. Ask or search finds those.
- **Overview names who changed a Note last** only for the version the server knows. Offline, and right after a change here, the date stands alone.
- **Undo after Convert to Project** is not offered. The Project can be moved to Trash, and the files were never touched.
- **All draws every file of the person on one page.** The page scrolls, and long lists are drawn in parts.
- **Fixed on 2026-12-27:** in a browser, a Task that was made and then changed offline could leave the list on reconnecting, with the change held back as if access was lost, when sending was slower than the answer about what the server has. Test: `tests/e2e/offline-new-task.spec.ts`. What remains: if only sending fails while everything else answers, a new Task is out of the list until the next round, and stays saved on the device.

## Access to a folder · 2026-12-27

- **Not tried on two real Windows computers.** The permissions are tested on the Windows machine of CI, with real accounts over a real share of the same machine.
- **Edit includes deleting in Windows.** NTFS has no useful permission that lets a program save a file but not delete it.
- **Copies stay.** Who opened or copied a file before a folder was limited still has that copy.
- **A file moved in Explorer into a limited folder** can keep its old permissions for up to an hour, until the app goes over the whole folder again. The app has to be open on the computer that turned it on.
- **Windows accounts have to be known to that computer.** On a NAS or another server the accounts of a domain work; local accounts of another computer do not.
- **Folders in OneDrive, Dropbox or Google Drive** cannot be limited in Windows, because their service decides who gets them. The app itself still hides a limited folder.

## Office deployment verification

- The included Windows installer can use a separately configured CWOS HTTPS server. A physical LAN, office identity and email provider, and real shared storage have not been verified for this change.
- The standalone embedded demo still uses one computer. Office data uses a separate server and a per-server desktop profile.


## Projects Page, Sections, Trash, Project Settings, `.cwos` Export & File Navigation Refinement · 2026-12-28

- **Windows OS Explorer `.cwos` double-click shell association (PARTIAL):** `electron-builder*.yml` registers `.cwos` `fileAssociations`, `cwosPackageFromArguments()` is verified via native test, and `npm run package:desktop -- --dir` built `apps/desktop/release/win-unpacked/Creative Work OS.exe`. Live OS Explorer double-click launch via an installed signed NSIS installer requires Product Owner manual acceptance on Windows.
- **`.cwos` offline opening:** Server-custodied key derivation (`POST /v1/exports/cwos/inspect`) enforces live Organisation & Project access revocation and requires an authenticated online session; offline `.cwos` opening is intentionally unsupported without a future per-device key-wrapping phase.
- **Pre-existing unrelated integration auth failures:** 5 auth/reauthentication tests in `tests/integration/account-security-and-export.test.ts` fail due to pre-existing uncommitted identity edits already present before this task (the export & conversation tests in the same file pass).
Desktop cloud release verification: production provider registrations and a clean-machine sign-in/folder selection with each real provider are still pending.
