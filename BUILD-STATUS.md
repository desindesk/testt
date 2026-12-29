# Build status

## Repository baseline · 2026-12-09

Inspected the local working tree on `main` at `6846653`. The assigned task was repository intake. Existing work includes 50 modified tracked files plus untracked migrations, UI, desktop services and tests. Those changes predate this intake.

## Authority

Apply [AGENTS.md](AGENTS.md) on each assignment. Read the relevant sections in this order.

1. [Product Revision 5](doc/Creative-Work-OS-Product-Spec-2026-11-17-v5.md) governs behaviour and permissions, including §29 edge cases.
2. [UX Revision 5](doc/Creative-Work-OS-UX-Spec-2026-11-17-v5.md) governs interactions and presentation.
3. [Technical Draft v4 (Electron)](doc/Creative-Work-OS-Master-Technical-Build-Spec-2026-11-17-Draft-v4-Electron.md) governs engineering and verification. Accepted later decisions in §§32–40 take precedence.

## Implementation evidence

- The npm workspaces contain API, worker, desktop, web and mobile apps, shared domain, API, sync, desktop contract and UI packages, and the database workspace.
- `apps/api/src/app.module.ts` registers Projects and Sync. The web entry component in `apps/web/src/App.tsx` holds route state and calls the workspace query client. Electron's main and preload entry points are under `apps/desktop/`.
- Phase-labelled artifacts extend through Phase 07. Examples include the Phase 03 local-first sync and Phase 04 Home shell E2E tests, and migrations 0008–0010 covering Project/Team access, file connections and Work Space stage progress. Phase 07 has unit, API/sync, native and E2E test files. Phase acceptance remains unverified in this intake.

## Development and verification

Commands come from [package.json](package.json) and [CI](.github/workflows/ci.yml). CI uses Node 24 and `npm ci`. The manifest requires Node >=22.13.0.

- Start an application with `npm run dev:api`, `dev:worker`, `dev:web` or `dev:desktop` (each via `npm run`).
- Environment and database scripts include `doctor`, `verify:auth0`, `db:migrate` and `db:seed:dev`. Use an isolated database for development verification.
- Static and build checks are `npm run lint`, `npm run typecheck` and `npm run build`. Test scripts include `test:unit`, `test:integration`, `test:security`, `test:native`, `test:sandbox` and `test:e2e`. CI configures PostgreSQL 17, Playwright Chromium and separate Windows/macOS native jobs.
- Intake evidence came from source, manifest, CI and Git inspection. The existing Playwright last-run file reports a pass without identifying scope or revision. No fresh application tests or builds ran for this documentation task.

Next action is to take the next assigned development task, trace its production entry points and verify the applicable criteria against this working tree.

## Phase 08 — Overview, About & Project Notes · 2026-12-10

- **Implemented:**
  - Migration `0011_phase08_overview_notes_categories_attachments.sql`: `project_note_categories`, `project_notes.category_id` & `trashed_at`, `project_note_attachments`, `project_note_attachment_defaults`, and `projects_about_fts_idx`. Audit confirmed `projects` already uses `about_content`/`about_revision` (migration 0006) with no legacy Project Description or structured Project Information columns, so no legacy data migration was needed.
  - Domain (`packages/domain/src/overview-notes/overview-notes.ts`): rich-text HTML sanitisation & URL validation, About collapse threshold, untitled/blank-title Note draft evaluation, Notes sorting/filtering/Overview 5-item preview, Documents 5-item folders-first A–Z Overview preview (strictly `project_documents`, never mirroring `work_space`), and collaborator storage warning.
  - API & Sync (`apps/api/src/modules/notes/notes.module.ts`, `projects.module.ts`, `sync.module.ts`, `search-ai.module.ts`): full Overview, About sanitisation/conflict resolution, Notes CRUD + Trash/Restore (with parent-Project trashed guard), flat Project Note Categories (rename does not bump Note `updated_at`; delete preserves Notes), Note Attachments (Link Existing File + idempotent Upload New File + optional remembered default + non-destructive Remove), personal Notes view preferences, and authorised Search exposure for About, Notes, Categories, and accessible attachments.
  - Desktop (`packages/desktop-contracts`, `apps/desktop/main/source-registry/capability-registry.ts`): added `note_attachment` scope support to the File Connection Engine.
  - UI & Web (`packages/ui/src/projects/ProjectOverviewView.tsx`, `RichTextEditor.tsx`, `OverviewTypes.ts`, `apps/web/src/App.tsx`, `client.ts`, `indexedDbStore.ts`): 3-section Overview (`About · Project Notes · Project Documents`), Edit/Done autosave for About, full Notes list with Categories/View/Recently deleted, full main Note editor with untitled-draft guard & Attachments section, and Documents preview with honest Phase 09 browser boundary.
- **Verified:**
  - `npm.cmd run lint` (exit 0), `npm.cmd run typecheck` (exit 0), `npm.cmd run build` (exit 0).
  - `npm.cmd run test:unit`: 9 files, 50/50 passed (including 13 Phase 08 unit tests).
  - `vitest run tests/unit/phase08-overview-notes-domain-and-ui.test.ts tests/integration/phase08-overview-notes-api-sync.test.ts tests/integration/adapter-protocols.test.ts tests/native/phase08-note-attachments-fs.test.ts`: 4 files, 22/22 passed (exit 0).
- **Remaining:**
  - Full Playwright E2E browser run and pre-existing Electron-binary-importing test suites (blocked locally because `node_modules/electron` binary was not downloaded during sandboxed/allowScripts `npm ci`).
  - Full Project Documents browser actions remain Phase 09 scope.

## Phase 09 — Project Documents · 2026-12-10

- **Implemented:**
  - Domain (`packages/domain/src/project-documents/project-documents.ts`): real nested folder tree builder (`buildProjectDocumentsTree`) preserving empty folders and root files with folder-first sorting (`name_asc`, `name_za`, `last_modified_desc`), centralised permission-aware action policy (`resolveProjectDocumentAllowedActions`), provider privacy masking (`maskProtectedDocumentEntry`), and physical destination validation (`isValidDocumentPhysicalDestination`).
  - API & Search (`apps/api/src/modules/sources/sources.module.ts`, `search-ai.module.ts`, `packages/api-contracts/src/schemas.ts`): personal `GET/PATCH /v1/sources/preferences/project-documents` (and non-clobbering JSONB merge for `user_workspace_preferences`), `includeHidden` query support + `fileSizeBytes`/`fileType` + provider-revocation privacy masking on `GET /v1/sources/projects/:projectId/documents`, explicit 403 rejection of user-maintained metadata (`PATCH /v1/sources/inclusions/:id/metadata`) on `project_documents`, and authorised `project_documents` filename search (`file_metadata`, partial coverage).
  - Desktop security & IPC (`apps/desktop/main/index.ts`, `apps/desktop/main/ipc/ipc-broker.ts`): verified Section 30 fail-closed production permission wiring (`LocalSqliteStore.resolveEffectiveProjectAccess` has no hardcoded Edit fallback; `FileOperationsBroker` revalidates before execution), added `UPDATE_SOURCE_METADATA` rejection on `project_documents`, and added `preferences` to Electron's renderer proxy allowlist.
  - UI & Web (`packages/ui/src/projects/ProjectDocumentsBrowserView.tsx`, `ProjectOverviewView.tsx`, `apps/web/src/App.tsx`, `client.ts`): full filename-only expandable real-folder browser within Overview (`+ Add ▾ · + New Folder · Sort ▾ · ⋯`), desktop/touch selection & drag/cut/copy/paste, read-only `Details` modal, Undo for reversible inclusion changes, explicit physical `Delete from Storage` confirmation, and `Manage Sources` (Disconnect, Reconnect, Locate with Use as Replacement, Full Access metadata discard).
- **Verified:**
  - `npm.cmd run lint` (exit 0), `npm.cmd run typecheck` (exit 0), `npm.cmd run build` (exit 0).
  - `npm.cmd run test:unit`: 10 files, 54/54 passed (including 4 Phase 09 unit tests).
  - Phase 09 integration & Section 30 native permission/FS tests: 3 files, 7/7 passed (exit 0).

## Phase 10 — Organisation Library & Project Library · 2026-12-10

- **Implemented:**
  - Domain (`packages/domain/src/library/library.ts`): continuous vertically scrolling real-folder hierarchy (`buildLibraryTree`, folder-first sort by Name A–Z / Name Z–A / Date Modified / File Type, file-only descriptions stripped on folders), full-library search (`searchLibraryEntries`, including collapsed descendants), actionable `Needs Attention (n)` issue aggregation (`computeLibraryNeedsAttention`, 1 issue per broken connection), provider-revocation masking (`maskProtectedLibraryEntry`), and permission-aware action resolution (`resolveLibraryAllowedActions`).
  - API & Search (`apps/api/src/modules/sources/sources.module.ts`, `search-ai.module.ts`, `packages/api-contracts/src/schemas.ts`): `GET /v1/sources/organisation-library`, `includeHidden` on `GET /v1/sources/projects/:projectId/library`, independent personal preferences `GET/PATCH /v1/sources/preferences/organisation-library` and `/project-library`, protected Organisation Library master inclusion guard (`409 CONFLICT` on direct Project Library reference), file-only description enforcement (`422` on folders), `POST /v1/sources/library/copy-to-project` (copy-first with initial independent description copy and cross-Project Library transfer denial), and authorised Library filename + description Search.
  - Desktop IPC (`apps/desktop/main/ipc/ipc-broker.ts`): rejected folder descriptions in `UPDATE_SOURCE_METADATA` for Libraries.
  - UI & Web (`packages/ui/src/projects/LibraryView.tsx`, `apps/web/src/App.tsx`, `client.ts`): shared real-folder Library browser powering both Home/Top Nav → `Library` and Project → `Project Library` with List (default, ~44px thumbnails + inline autosave file descriptions with Escape cancel) and Gallery (single predictable larger card size), `Search Library…`, conditional `Needs Attention (n)`, `View ▾`, `Copy to Project Library…` / `Copy to Work Space…`, `Details`, `Manage Sources`, and full desktop/touch file interactions.
- **Verified:**
  - `npm.cmd run lint` (exit 0), `npm.cmd run typecheck` (exit 0), `npm.cmd run build` (exit 0).
  - `npm.cmd run test:unit`: 11 files, 57/57 passed (includes 3 Phase 10 unit tests).
  - Phase 10 unit, integration, and native master-protection/FS tests: 3 files, 5/5 passed (exit 0).

## Phase 11 — Contacts & Project Contacts · 2026-12-10

- **Implemented:**
  - Migration `0012_phase11_contacts_and_project_contacts.sql`: `company_contacts`, `person_contacts`, `project_contacts` (with partial unique indexes enforcing one direct association per Contact identity per Project and CHECK constraint enforcing Person or Company), and `contact_duplicate_flags`.
  - Domain (`packages/domain/src/contacts/contacts.ts`): unobtrusive Person/Company duplicate suggestions (`findPersonDuplicateSuggestions`, `findCompanyDuplicateSuggestions`), archive eligibility (`evaluateContactArchiveEligibility`: any Member for unused, Owner/Admin for used; Company unused requires 0 direct Project links and 0 linked People including archived), permanent delete eligibility (`evaluateContactPermanentDeleteEligibility`: Owner/Admin only AND strictly unused), Person merge eligibility (`evaluatePersonMergeEligibility`: Owner/Admin only AND strictly same Company context), and flat Project Contacts filtering/sorting (`filterAndSortProjectContacts`).
  - API & Search (`apps/api/src/modules/contacts/contacts.module.ts`, `app.module.ts`, `search-ai.module.ts`, `packages/api-contracts/src/schemas.ts`, `apps/desktop/main/index.ts`): full `/v1/contacts` (People & Companies CRUD, atomic provisional Company + Person + Project creation, Archive/Restore, Permanent Delete, Duplicate Flagging, Owner/Admin Merge with Project Role conflict reconciliation and no cross-employer Person merges / no auto-merging of linked People on Company merge), `/v1/projects/:projectId/contacts` (flat People/Companies lists, Project View read-only vs Project Edit/Full Access mutations, prior Role suggestions), permission-filtered direct `Projects Associated` (no Company↔Person Project inheritance), active Contact exposure in `/v1/search` without leaking inaccessible Project names, and Electron renderer proxy allowlist update.
  - UI & Web (`packages/ui/src/contacts/ContactsWorkspace.tsx`, `ProjectContactsWorkspace.tsx`, `apps/web/src/api/client.ts`, `apps/web/src/App.tsx`): `Home → Contacts` (People/Companies tabs, Active/Archived toggle, Person/Company Details, structured `Edit → Save / Cancel` with Organisation-wide edit disclosure, Company searchable autocomplete + provisional `+ Create New Company`, archived Company Restore prompt, non-blocking duplicate suggestions with `Use Existing Contact`, Owner/Admin Permanent Delete) and `Project → More → Contacts` (flat People first, Companies second, prominent Project Role, search + multi-select Role/Company filters + Name/Project Role sort, empty sections hidden when filtered, inline `Create & Add` with shared-directory disclosure, `Edit Project Role`, and `Remove from Project` with Undo).
- **Verified:**
  - `npm.cmd run lint` (exit 0), `npm.cmd run typecheck` (exit 0), `npm.cmd run build` (exit 0).
  - `npm.cmd run test:unit`: 12 files, 63/63 passed (includes 6 Phase 11 domain unit tests).
  - `vitest run tests/unit/phase11-contacts-domain.test.ts tests/integration/phase11-contacts-api.test.ts`: 2 files, 8/8 passed (exit 0).
- **Remaining:**
  - Playwright browser E2E tests were not executed in this session.

## Phase 12 — Tasks · 2026-12-10

Audited the partial Phase 12 work already in the tree, then completed it. Product §§16, 20, 22–24; UX §§14.1, 20C, 24; Tech §§21, 23, 25, 28, 35.

- **One authority:** `apps/api/src/modules/tasks/task-core.service.ts` (`TaskCoreService`) is the only path that reads or changes Tasks for REST, sync push/pull/bootstrap, Search, notifications, offboarding and Team changes. `tasks.module.ts` adds comments, following, reminders, reassignment requests and view preferences. The legacy Project Task routes in `projects.module.ts`, which shadowed the Phase 12 ones, are gone.
- **Migrations:** `0013_phase12_tasks.sql` (existing) and `0014_phase12_task_integrity.sql` (accepted Priority values only, Start in field revisions, unique creation key, permanent end of archived-Team assignments, reminder wall time and zone, one open reassignment request).
- **Clients:** `packages/ui/src/tasks/` (list, View, creation, detail, conflicts, Recently deleted), `apps/web/src/tasks/` (online and offline orchestration), IndexedDB and encrypted Electron SQLite persistence.
- **Defects fixed in the earlier work:** sync authorised Task edits against a client-supplied `projectId`; online edits skipped field revisions and the change log, so a stale device could overwrite them; an idempotent retry deadlocked its own transaction; mentions sent comment text to people without access; Team archive ignored all but the first assigned Team; assignees without Project access never saw their alerts; `notification.*` outbox jobs had no handler and dead-lettered; relative reminders invented 09:00 UTC; "today" used UTC instead of the viewer's date.
- **Evidence:** `npm run lint`, `typecheck`, `build` exit 0. Unit 74/74, integration 61/61, security 11/11, native 19/19. Playwright `phase12-tasks.spec.ts` passes in Chromium. Migration 0014 checked against legacy rows.
- **Boundaries:** reminder scheduling and delivery are Phase 15, notification email/push Phase 20, Trash purge Phase 24. Meetings will reference these Task ids. Comments, reminders, following, assignment and Project changes need a connection; creation and field edits work offline.
- **Not verified:** see Phase 12 in [known issues](KNOWN-ISSUES.md).

## Independent product audit · 2026-12-11

Full report: [docs/audit/README.md](docs/audit/README.md). Product v5 · UX v5 · Tech v4 §§30, 40.

- **Fixed and verified:** desktop sign-up consent (AUD-01), PKCE loopback callback hang (AUD-02), desktop pending Project removed on 404 plus no post-save sync (AUD-03), desktop proxy missing `my-work`/`billing` (AUD-04), Dashboard Work Space counts and Progress mapping (AUD-05), Dashboard charts, drill-down and labels (AUD-07), modal focus (AUD-08), packaged builds ignoring dev env overrides (AUD-09), Windows packaging (AUD-10), stale test fixtures (AUD-11/12). Dashboard fabricated-zero fallback replaced (AUD-06; error branch reviewed, not executed).
- **Electron file permissions (Tech §30):** re-traced; the resolver is fail-closed with no hard-coded Edit; native real-file test passes. No change.
- **Evidence:** lint and typecheck exit 0; Vitest unit 129/129, integration 71/71, security 13/13, native 19/19; Playwright 7/8 in the final full run (web-shell flake, passes 3/3 in isolation).
- **Windows build:** `npm run build && npm run package:desktop` produces `apps/desktop/release/Creative Work OS Setup 0.1.0.exe` (unsigned QA build, SHA-256 `6aff6502…35d0bf`). Installed, launched (journey 9/9 PASS including relaunch persistence) and uninstalled on the development machine, not a clean VM.
- **Next:** Stage 1 in [docs/audit/03](docs/audit/03-PRODUCT-UX-UI-REVIEW.md#8-prioritised-roadmap), starting with Search scope (AUD-20) and release configuration (AUD-25).

## Local Demo Edition · 2026-12-11

Requested: a single EXE with everything built in. Guide: [docs/LOCAL-DEMO-EDITION.md](docs/LOCAL-DEMO-EDITION.md).

- **Built:** `npm run build && npm run package:desktop -- --edition=local-demo` produces `apps/desktop/release-local-demo/Creative Work OS Local Demo Setup 0.1.0.exe` (unsigned, x64, SHA-256 `eb067664…2e18a4978`). It embeds the real API on PGlite saved under `%APPDATA%\Creative Work OS Local Demo`, plus a loopback-only local sign-in. The edition is a build-time constant; the standard build is unchanged (8-file asar, no demo server, `IS_LOCAL_DEMO_EDITION = false`).
- **Verified in the packaged app, with no external server:** fresh launch, email sign-up and one-click verify, Organisation, Project and Task, clean restart, single-instance lock, hard-kill restart with no data loss, local sign-in page for a second person. Installer installed, launched and uninstalled on this machine (not a clean VM).
- **Tests:** lint and typecheck exit 0; unit 131/131, integration 73/73, security 17/17, native 19/19 (new: `tests/security/local-demo-edition.test.ts`, `tests/integration/local-demo-server.test.ts`).

## Migration fix and browser access for the Local Demo · 2026-12-11

- **Migration checksum bug fixed** (`database/migrate.ts`). Previously an edited, already-applied migration was silently re-run (it crashed with `relation "accounts" already exists`). Now start-up stops with "Migration checksum mismatch". Test `tests/integration/database-migrations.test.ts` fails on the old code and passes now.
- **Browser and EXE share one studio.** The Local Demo's built-in server also serves the web app at `http://127.0.0.1:47321` (loopback only; the address is shown in the window title). Verified with the packaged EXE plus Chromium, signed in as the same person: a Project created in the browser appeared in the EXE (131 ms after switching to it) and one created in the EXE appeared in the browser (154 ms). Evidence: `docs/audit/evidence/local-demo/sync-*`.
- **Regression:** lint and typecheck exit 0; unit 131, integration 75, security 17, native 19 all pass; demo packaged journey 8/8; both installers rebuilt.

## Equilibrium Enhanced v1.0 Integration · 2026-12-15

- **Official Design System:** Light Spectrum — Equilibrium Enhanced v1.0 (`equilibrium-enhanced`, Formal Luminous) integrated across `@cwos/ui` (`packages/ui/src/design-system/tokens.ts`, `theme.ts`, `appearance.ts`, `DesignSystemProvider.tsx`, `SpectralEdge.tsx`, `tokens.css`), `apps/web`, `apps/mobile`, `apps/desktop`, and `apps/web-clipper`. Uninstalled `@desindesk/ui`; aligned `antd@6.7.2`, `@ant-design/icons@6.3.4`, `@fontsource-variable/inter@5.2.0`.
- **Production Lock:** `<DesignSystemProvider allowDevOverrides={false}>` enforced in `apps/web/src/main.tsx` and `apps/mobile/src/App.tsx`; archived variants (`minimal`, `balanced`, `equilibrium`) disabled in production.
- **Root Provider & Builds:** Synced `apps/web/dist` (`index-BL9ZY4Gb.css` + `index-DeHNsu0s.js` + Inter Variable fonts) with both Windows Desktop editions (`apps/desktop/release/win-unpacked/Creative Work OS.exe`, `apps/desktop/release/Creative Work OS Setup 0.1.0.exe`, `apps/desktop/release-local-demo/win-unpacked/Creative Work OS Local Demo.exe`, and `apps/desktop/release-local-demo/Creative Work OS Local Demo Setup 0.1.0.exe`) via `npm run build`, `npm run package:desktop`, and `npm run package:desktop -- --edition=local-demo`.
- **Verification & Evidence:** Compiled deliverables archived in `creative-work-os-equilibrium-enhanced-integration.zip` alongside `DESIGN-SYSTEM-INTEGRATION-REPORT.md`, `DESIGN-SYSTEM-SCREEN-COVERAGE.csv`, `DESIGN-SYSTEM-COMPONENT-COMPLIANCE.csv`, `DESIGN-SYSTEM-REGRESSION-TEST-RESULTS.md`, `screenshot-manifest.csv`, `screenshot-index.html`, and 51 Web + Electron screenshots in `screenshots/`.

### Product-wide usability refinement

Implemented a focused shared-menu and Task interaction pass for request §§5–8, 12, 15, 31 and 49. Full workspace type checking passed. Product-wide acceptance remains open. Runtime evidence and outstanding scope are tracked in docs/usability-evidence.

The isolated full-stack Chrome Tasks scenario passed, including outside-click, keyboard menu focus and dismissal, restricted menu visibility, deletion, recovery and offline synchronisation. Targeted lint and production build passed.

Global Projects now opens its existing New Project form by keyboard. Searchable Help reads the binding from the registry. Workspace typecheck, targeted lint and the isolated full-stack Phase 05 Chrome test passed. Product-wide shortcut and capture coverage remain open.

### Implementation-first usability follow-up

Creation shortcuts are registered against existing Task, Meeting, Event, Reminder, Note, Project and Board forms. Profile Preferences saves optional account/platform bindings and Help & Guides reads effective mappings. Home and Help & Guides offer navigation shortcuts. Shared menu dismissal and file context actions are wired through the existing permission and action paths.

Final automated checks for this pass passed: workspace typecheck, targeted ESLint, 11 focused unit tests, and the Projects, Work Space and Tasks scenarios in isolated Chrome. The Web build and Mobile TypeScript output were generated. The unpacked Windows x64 executable was generated with the same renderer asset as Web. The NSIS installer did not regenerate because an installer dependency download failed DNS resolution for github.com. Native owner acceptance remains pending.

### Desktop Project file pins

Personal pins for desktop-registered Project files now use device-local storage after live workspace and Project authorization and native source verification. Native Work Space tests passed, including account and Organisation isolation and restricted writes. The standard server permission policy remains in effect for server-registered items.

### Adaptive Profile, Stages and AI & Search

Implemented inline Organisation Stage addition, reordering and deactivation; compact Profile appearance controls; contextual Home and Project prompts; and scoped Work Space and AI processing feedback. Isolated Chrome Phase 04 and Phase 07 scenarios passed after preventing Stage input Enter from bubbling into file activation. Web build and unpacked Windows x64 Local Demo packaging passed.

Completed on 2026-12-16 in the `claude/creative-work-os-ui-e59536` worktree, on top of the uncommitted work above: Stage rename and permission proof, viewport-aware menus, list loading/error/offline states, search cancel and retry, suggestions on every composer, pre-paint theme, touch targets, narrow-width fixes, removal of remaining accent edges, and Help & Guide topics. Evidence and statuses are in `docs/adaptive-ui-evidence/`. Open items are in KNOWN-ISSUES.md.

## Flexible workspace, drag and drop, shortcuts and Chat · 2026-12-16

- **Implemented:** integrated Chat (direct, group, Project and Team conversations; live stream with reconnect; ordered offline outbox; receipts, typing, edit within 24 h, delete, pin, reactions, message links, search; record sharing that hides names from people without access; Admin/Owner upload and retention settings) in `apps/api/src/modules/chat/`, `packages/ui/src/chat/`, `apps/web/src/chat/`, migration `0022_integrated_chat_and_layouts.sql`. Shared drag and drop (`useItemDrag`, `useFileDrop`), customisable Project panels and tabs synced per account (`CustomPanels`, `apps/api/src/modules/layouts/`), resizable sidebar, extended shortcut registry (`workspaceShortcuts.ts`), spacing tokens raised about 10%, AI & Search attachments analysed in memory with consent checks. Help & Guide now covers Chat, drag and drop, file drops, layout, sidebar, AI attachments and fixed keys.
- **Fixed this session:** Home after creating an Organisation (hooks moved above the pre-workspace return; confirmed by `web-shell.spec.ts`). Tests updated for the new Chat navigation item; the Chat test picked a conversation by the wrong last sender. Video recording in two specs is now opt-in (`CWOS_E2E_VIDEO=1`).
- **Evidence (Linux container):** typecheck and `eslint .` exit 0; `npm run build` exit 0; Vitest unit 170/170, integration 91/91, security 17/17, native 20/23 (3 fail identically on `bfea6c7`, see known issues). Playwright with the pre-installed Chromium: 18 of 19 pass; the remaining failure is the known My Work expectation in `final-home-verification.spec.ts`.
- **Not done:** Windows and macOS packaging (not possible in this container); Product, UX and Technical specification text for Chat awaits the owner.
- **2026-12-16 (later):** Chat recorded as an approved feature: Approved Amendment (2026-12-16) appended to the Product, UX and Technical specifications, the earlier chat exclusions marked as superseded, `LOCK-CHAT-01` added to the decision register, and Chat, layout and drag rules added to AGENTS.md. CI fixes: Electron is resolved through its package and downloaded once before native tests, and Chat attachments keep an explicit `position` (migration `0023`). Help & Guide gained Chat notification and conversation-type topics. `npm run build` exit 0 (Web `apps/web/dist`, Mobile TypeScript `apps/mobile/dist`; the Capacitor shell packages the web build). Unit 170/170; Phase 04 Help browser test passes. Windows CI native job passes; Linux CI fails only on the pre-existing file-identity test that also fails on `main`; macOS runners never started.
- **2026-12-16 (completion pass):**
  - **Notes and Boards order.** Notes gain a personal **My order** sort with drag and arrow-key move handles, through new `GET`/`PUT /v1/projects/:projectId/notes-order` endpoints (View access, IDs filtered to the Project). The live Boards list now reorders your own Boards through the existing `/v1/boards/reorder` endpoint, and its coloured top strip became a neutral colour dot.
  - **Long lists.** Long-list rows use `.cw-virtual-row` (`content-visibility: auto`) in Work Space, Library, Project Documents, Projects, Contacts and Chat conversations.
  - **Benchmark** (`adaptive-ui-benchmark.spec.ts`, now with `CWOS_BENCH_FILES` and `CWOS_BENCH_ROUNDS`), 1,000 files, 3 measured rounds, median main-thread ms before → after: resize 2547 → 618, scroll 1549 → 1137, Project open 1080 → 829. Stage open 431 → 422 and Stage create 434 → 487 overlap within noise, and heap is unchanged. At 150 files: resize 485 → 279, scroll 660 → 577.
  - **Evidence.** Typecheck and lint exit 0, build exit 0. Unit 173/173, integration 92/92, security 17/17. Playwright 18 passed, 1 skipped (the benchmark needs `CWOS_BENCH_BEFORE`), and 1 failed (the known My Work expectation). The new `personal-ordering.spec.ts` passes.
  - **Live AI.** The session moved to a personal `testt` environment, and an `api.openai.com` credential is configured there, but OpenAI rejects its value (401, "Incorrect API key provided: nop"), so live answers remain untested.

## Standalone Home, flexible Project workspace, sidebar Chat, universal shortcuts · 2026-12-17

- **Implemented:**
  - **Home:** the standalone Home is restored as the authoritative layout (greeting, AI & Search, authorised module row in semantic colours; no sidebar, tabs, date line or logo). The top navigation appears only off Home, and the product name returns Home.
  - **Chat:** it moves from the top navigation to the workspace sidebar, below Meetings and above Pinned, with an unread count.
  - **Project panels:** they gain width (a third, half, two thirds, full) and height resizing by drag or keyboard, with snapping, live outline and Escape to cancel. Sizes sync per account and stack on narrow screens. The Work Space (Files) tab is locked first.
  - **Shortcuts:** new commands are Files, Notifications, My Profile, the shortcut list, Pin and panel collapse. New fixed keys are Ctrl/Cmd+K, ?, Delete on rows (safe or confirmed actions only), R and E on Chat messages, Alt+Page Up/Down for Project sections, and desktop Back/Forward.
  - **Shortcut list:** it gains search, names the command that holds each taken key, and shows hints in tooltips and menus.
  - **AI & Search attachments:** the menu is now Attach File, Attach Image, Select from Project Files and Select from Library, and chips show type, size and status.
  - **Docs and Help:** Help & Guide, Product/UX/Technical Approved Amendment (2026-12-17) and AGENTS.md are updated.
- **Evidence (Linux container):**
  - **Static checks and build:** typecheck, `eslint .` and `npm run build` all exit 0.
  - **Vitest:** unit 186/186, integration 92/92, security 17/17, native 20/23 (the same three Linux-only failures as before this work).
  - **Playwright:** 21 passed and 1 skipped (benchmark), against the pre-installed Chromium. New specs are `flexible-workspace.spec.ts` and `universal-shortcuts.spec.ts`, and the responsive check now includes Chat (198 screen and size checks).
- **Not done here:** Windows installer (needs Windows tooling), Android/iOS (no native projects).
- **2026-12-17 (owner decision):** The header again shows the Organisation logo, when one is set, beside the Organisation name, in place of "Creative Work OS". From the workspace it returns Home. A long name is shortened with an ellipsis and keeps the full name in its tooltip, and a logo that fails to load is left out. Evidence: unit 186/186, build, typecheck and lint exit 0. Playwright: 19 passed and 1 skipped on the full run; `phase04-home-and-shell` (live logo and name update) and `adaptive-ui-responsive` (198 screen and size checks) then pass after the label and width fixes.
- **2026-12-17 Windows builds (from Linux):**
  - **Builds:** portable Windows x64 EXEs, which run without installing.
    - `apps/desktop/release/Creative Work OS 0.1.0.exe` (111 MB, SHA-256 `5893e804…792c0a`).
    - `apps/desktop/release-local-demo/Creative Work OS Local Demo 0.1.0.exe` (117 MB, SHA-256 `ba162013…5b3cae69709`).
  - **Command:** `CWOS_ELECTRON_DIST=<unpacked electron-v45.6.1-win32-x64> npm run package:desktop -- [--edition=local-demo] -c.win.target=portable`, with the Windows Electron checksum verified against `node_modules/electron/checksums.json`.
  - **Evidence:**
    - Both are PE executables wrapping an x86-64 app, and their `resources/web/dist` is identical to `apps/web/dist`.
    - The standard edition contains no demo server.
    - The Local Demo's packaged server, run with Node, applied migrations 0001–0023, served the app, and passed sign-up, Organisation, standalone Home, sidebar Chat and header-to-Home with no page errors.
  - **Not done:** the NSIS installer was not produced, because its uninstaller step needs Wine and Wine 9.0 segfaults on start-up in this container. The EXEs were not launched on Windows. The packaging script now refuses to pack a non-Windows Electron.
- **2026-12-17 Windows installers (from Linux):**
  - **Builds:**
    - `apps/desktop/release/Creative Work OS Setup 0.1.0.exe` (122 MB, SHA-256 `13f78ed6…c6387ca1e8570`).
    - `apps/desktop/release-local-demo/Creative Work OS Local Demo Setup 0.1.0.exe` (129 MB, SHA-256 `9bbe3083…c0933c6835a984`).
  - **How:** Wine segfaults in this container, in both Ubuntu Wine 9.0 and electron-builder's Wine 11, so `scripts/nsis-wine-shim` stands in for it. It collects the uninstaller with electron-builder's own `UninstallerReader` (its macOS path), and `package-desktop.mjs` uses it automatically off Windows.
  - **Evidence:** listing each installer with 7-Zip shows `$PLUGINSDIR/app-64.7z` and `Uninstall <product>.exe`. The extracted uninstaller is a PE32 NSIS executable, and the app package contains the product EXE, `app.asar` and `web/dist`.
  - **Not verified:** installing, uninstalling and launching on Windows (owner acceptance).
- **2026-12-17 Windows installers in CI:**
  - **Job:** the `windows-installers` job in `.github/workflows/ci.yml` builds both installers natively on `windows-latest`, on every pull request and on demand.
  - **Downloads:** each run attaches `creative-work-os-installer` and `creative-work-os-local-demo-installer`, kept for 30 days, with SHA-256 checksums.
  - **First run:** succeeded, [run 50018458921](https://github.com/desindesk/testt/actions/runs/50018458921) (116 MB and 123 MB).
  - **Why CI:** GitHub Releases cannot be created from this session type.

## Product experience review · 2026-12-22

Review package: [CWOS-PRODUCT-EXPERIENCE-REVIEW-2026-12-22-1103](CWOS-PRODUCT-EXPERIENCE-REVIEW-2026-12-22-1103/00-EXECUTIVE-SUMMARY/EXECUTIVE-PRODUCT-EXPERIENCE-REVIEW.md) with 34 recommendations. The owner decided all 12 open questions on 2026-12-22.

- **Corrected (28):** listed with files and before and after pictures in the package. The most important is UX-034: `pullDeltas` in `sync.module.ts` now sends each reader's Project access, so Work Space opens on a newly signed-in Windows device. Others include local dates and times (`components/dateTime.ts`), shared menu dismissal, text contrast, and labels that were cut off. Built after approval: UX-001 archive question and Undo, UX-008, UX-017 (Light), UX-018 and UX-024.
- **Verified:** typecheck, lint, build and `package:populate` exit 0. Unit and security 226 of 226, integration and native 119 of 119. The packaged Windows app opened with an empty data folder, signed in and showed Work Space.
- **Browser suite:** 13 of 24 fail (16 before the review). None of them passed before. Causes are in [known issues](KNOWN-ISSUES.md).
- **Approved, not built:** UX-002, UX-009, UX-011 and the Task parts of UX-033. The locked specifications are unchanged. The amendments the owner needs to make are listed in the package's decision register.

## Owner changes after the review · 2026-12-22

- **Terms (UX-031):** `terms_acceptances` (migration 0024) holds account, version and time. `AuthContextGuard` refuses every route outside `/v1/auth/` with `TERMS_REQUIRED` until the current version is accepted, and the bootstrap carries no Organisation before that. Apps can no longer claim acceptance for a provider sign up. Version and links come from `CWOS_TERMS_VERSION`, `CWOS_TERMS_URL` and `CWOS_PRIVACY_URL`.
- **Guide and tips (UX-007):** `FirstSignInGuide.tsx`, `useOnboarding.ts` and `account_preferences.onboarding`. Five steps by role, one tip per main page, on/off and restart in Preferences, restart in Help & Guides. The first Project line shows only when the guide offer does not.
- **Projects (UX-018):** Add Section moved from the page into the page actions menu.
- **AI use (UX-024):** `ai_usage_events` counts every answered question per Organisation, once per retried request, for AI & Search, attached files and Chat. Billing shows use this month and the renewal date.
- **Verified:** typecheck, lint, build and `package:populate` exit 0. Unit and security 236 of 236, integration and native 126 of 126. Browser suite: 13 of 25 fail, the same 13 as before; the new `terms-guide.spec.ts` passes. The packaged Windows app asked for the terms, then opened Work Space.
- **Waiting for the owner:** how the founder account is recognised (Control Center, UX-033), and the AI allowance, unit and limit.

## Built-in Local Disk and one Connections page (UX-101) · 2026-12-23

Evidence: [CWOS-UX-101-LOCAL-DISK-EVIDENCE-2026-12-23](CWOS-UX-101-LOCAL-DISK-EVIDENCE-2026-12-23/README.md), with the [UX-102 handoff](CWOS-UX-101-LOCAL-DISK-EVIDENCE-2026-12-23/UX-102-HANDOFF.md).

- **Local Disk:** `ProjectStorage` in the desktop main process picks, checks, creates or links the Project folder, registers it and saves the Project together, or leaves nothing behind. Paths stay on the device. The server gets the folder name only.
- **Restart:** registered folders and their Stage, progress and description are now kept, encrypted per account (`local_storage_records`). Before, they lived in memory only.
- **Connections:** `StorageConnectionsPanel` is the only storage page. Network, Google Drive, OneDrive and Dropbox folders are optional. The browser-kept list and the second page are gone.
- **Second computer:** Work Space says when the Project folder is elsewhere, and links a folder only after a confirmation.
- **Also fixed:** Projects missing after an offline start, files added in Explorer not shown until a restart, and three API routes (`/v1/sources/storage/verify`, `browse`, `create-project-dir`) that let any signed-in account reach the server's own disk.
- **Local development:** `dev:api` in `.claude/launch.json` runs `scripts/dev-api.ts`, an API with built-in sign-in for `dev:web`.
- **Verified:** typecheck, lint and build exit 0. Unit and security 243 of 243, native 40 of 40, integration 103 of 103. The packaged Windows apps pass every check in `desktop-results.csv`. Browser suite: 11 pass, 14 fail, 1 skipped. 13 of the failures are the known ones. `flexible-workspace` failed once and passed three of three alone.
- **2026-12-23 Windows exe refresh (UX-101 included):** `npm run build` and all three `package:desktop` editions exit 0, unsigned. Installers: `release/Creative Work OS Setup 0.1.0.exe` (SHA-256 `27dc09cc…011a31a`), `release-local-demo/Creative Work OS Local Demo Setup 0.1.0.exe` (`dcba4f8f…b70acb4`), `release-populate/creative os populate Setup 0.1.0.exe` (`b70a0bab…8ca8286`). Each unpacked exe started on a clean profile without page errors; populate also started on a copy of existing data with the same Project counts. The installers were not run. `release-populate/win-unpacked` was replaced after the owner closed the app, and starts.

## Specification audit and missing features · 2026-12-24

Product and UX Revision 5 were compared with the code that actually runs. The pasted specifications were identical to the files in `doc/`. Migration `0025` is new.

- **Account and Organisation (Product §3A, UX §§10, 39, 41):** confirming identity with a password or a fresh Google or Microsoft sign in, changing the password and email, adding a sign-in method, listing and ending sessions, deleting an account, Owner changes, Primary Owner transfer, deleting and recovering an Organisation, billing details, cancelling, and the payment page. Before, these controls did nothing or were missing.
- **Security fixes:** adding a sign-in method accepted an unproven identity. A password reset link said the password had changed when it had not. Names of files linked to a Meeting were shown to people without access to the file.
- **Export (UX §45):** a real ZIP for a Project, the Organisation or one person. It says what is missing.
- **Schedule and Meetings (UX §§25, 26):** one form for new and existing items, repeats with scope, time zones, conflicts, a review before Send, invitation emails with a calendar file, an answer page without an account, reminders, real file links, Recently deleted, Undo for conversion, drag and keyboard moves, real length in Week. Agenda and Minutes use the rich-text editor and save on their own.
- **Scheduler (`maintenance.module.ts`):** reminders are now delivered. Trial notices, read-only at expiry, Organisation deletion after 30 days, longer series, and emptying Trash after 30 days also run. `CWOS_MAINTENANCE=off` stops it.
- **Notifications:** personal choices are applied to every notice, and emails are queued. A click opens the item.
- **Search and AI (UX §42):** results open the exact record, invited people find their items, times are local, conversations are kept with the account, Brief Me and What Needs Attention? work, and a written reminder opens a form.
- **Other:** Contact duplicates and merge, Add to Board, Dashboard numbers open those Tasks, hidden charts are remembered, Undo after deleting a Task, Ctrl or Cmd+K inside a Project, Copy link for Projects and Meetings, and selected items keep their colour on hover. The Home row of a Member shows the five destinations of the specification. It also showed Settings.
- **Browser tests:** the outdated tests now describe the approved design and pass. New ones: `schedule-and-account`, `search-and-notifications`, `records-and-contacts`.

- **Found by the repaired tests and fixed:** a change of access anywhere in the Organisation closed the open Project page and lost typed text. The Preferences page froze for seconds, because it drew every shortcut list at once.
- **Verified:** typecheck, lint and build exit 0. Unit 217 of 217 after the two unused Home layouts and their tests were removed, integration 118 of 118, security 17 of 17. Migration 0025 and the 15 newest integration tests also pass on PostgreSQL 16. Native 37 of 40 with one skipped on Linux; the two that fail also fail on the code before this work.
- **Browser suite:** of 36 tests, 34 pass, one benchmark is skipped and one fails. `storage-first-verification` fails only here, because the container has no ffmpeg for its video.
- **Not verified:** real Auth0, Stripe, email and OpenAI, the Windows and macOS apps, and a manual review by the owner.
- **One Home:** the owner chose the fixed Home of the specification on 2026-12-24. The Split Launcher and Adaptive Home layouts, their choice in Preferences and the docked AI panel that belonged to them are removed. The AI & Search button and Ctrl or Cmd+K now open the same panel.

## UX upgrade, UX-101 to UX-152 · 2026-12-24

Branch `suggestions`, local commits on top of `fac2d0d`. Not pushed. Reports, pictures and the review page are in [docs/ux-upgrade/2026-12-24-0441](docs/ux-upgrade/2026-12-24-0441/00-EXECUTIVE-SUMMARY.md).

- **Built:** all 52 recommendations. 48 are checked and pass. UX-111, 147, 148 and 149 are partly checked and need Windows, a screen reader or a real phone.
- **New for developers:** addresses in `apps/web/src/routes.ts`; shared `SidePanel`, `Toast`, `ViewPanel`, `SelectionBar`, `useRowKeys`, `FileParts`; Help in `apps/web/src/help`; migration `0026_project_kept_items.sql`; `POST /v1/tasks/bulk`; links `creativeworkos://open/…` into the desktop app.
- **Checked:** build, lint, 255 unit, 121 integration, 17 security and 43 browser tests; ten desktop steps with real folders in Electron on Linux; 26 pages for names, contrast and finger size.
- **Not checked:** Windows, macOS, network and cloud storage, real phones, real screen readers, PostgreSQL 17 for the new code.
- **Installers:** the standard app and the Local Demo for Windows were built from this code. Neither was started on Windows.
- **Next:** the owner checklist, then the owner's decision about pushing and about the specification amendments.

## Projects and Work Space like a file manager · 2026-12-24

Branch `suggestions`. Reports, checklist and pictures: `audit-output/CWOS-EXPLORER-REDESIGN/` ([summary](audit-output/CWOS-EXPLORER-REDESIGN/IMPLEMENTATION-SUMMARY.md)).

- **Built (owner request of 24 December):** the sidebar has no list of Projects. Projects and Work Space share a list with folders (Details) and tiles of one open folder (Tiles, without a tree, as the owner asked). Every page starts with Back and the path, and folders have Up. The open folder is part of the address.
- **For developers:** `packages/ui/src/explorer/`, `packages/ui/src/shell/PageNav.tsx`, `GET /v1/projects/facts`, `apps/web/src/api/sourceEntries.ts`. Saved views have `viewMode`, `sortDirection`, `hiddenColumns` and `projectsView`. No database change.
- **Fixed on the way:** the desktop app listed only 200 files of a Project, and compared every file with every other one when it read a folder.
- **Checked:** build, lint, 268 unit, 121 integration, 17 security and 49 browser tests, and 14 desktop steps with real folders in Electron on Linux, also with 9,000 files.
- **Not checked:** Windows, macOS, network and cloud storage, real phones, screen readers, and the look against `CWOS-Explorer.html`, which was not attached.

## Workspace, Projects and Project Work Space · 2026-12-24

- **Made:** new names, the Projects page without Stage, Progress and Owner, fixed Project tabs, Overview with Notes and Documents, one Explorer for Workspace and Project Work Space, List and Gallery, personal files (`personal_workspace`, migration 0027), Add to Projects and Add from Workspace, the contents of registered folders in a browser (migration 0028), Undo for every Remove, rename and cover of a Project, Pin for more records.
- **Checked:** 284 unit, 128 integration, 17 security, 51 browser tests, 28 of 28 desktop steps in Electron on Linux, three of them with a separate browser on the same server. Native: 45 pass, 2 fail because of this computer.
- **Built:** both Windows installers, not signed and never started on Windows.
- **Board cards:** `PATCH /v1/boards/:id/placements/:id/progress` wrote to columns and a table that do not exist. It now goes through the services of files and Tasks. Cards on the Board screen now show Progress of a file and Status of a Task and change the record itself, with Undo (`tests/e2e/board-progress.spec.ts`). 285 unit and 130 integration tests pass. The newest Local Demo installer has SHA-256 `7a21536d163f3881a1a7011f6ba4994832788e9cd61eddbb959fdcbe188b016c`.
- **Evidence:** `audit-output/CWOS-WORKSPACE-PROJECTS-FINAL/`, start with `01-IMPLEMENTATION-SUMMARY.md`.
- **Next:** the owner sends the two pictures and `CWOS-Explorer.html`, and tries the Local Demo on Windows.

## Everything left from the Product Specification audit · 2026-12-24

Branch `DOIT`. The state before this work is on `suggestions`.

- **Files:** Documents and both Libraries work with real files on the desktop and show in a browser. Notes attach real files or checked copies. Whole folders can be moved and copied. Previews of PDF, DWG and Office files. Google Drive, OneDrive and Dropbox by sign-in, where the installation is registered there.
- **Organisation:** subscribing, Owners told about billing changes, 90 days read-only and then deletion, Projects removed from Trash after 30 days (migration 0029).
- **Working together:** @ in Agenda and Minutes, reminders for other people, Copy Link for Notes and Events (migration 0030).
- **AI and Help:** Summarise with AI, Find related, Help answers in AI & Search, Learn more beside storage, subscription and files of a Note.
- **Without a connection:** Schedule, Meetings, Contacts, Library, Documents and Boards can be read. The desktop app opens for 14 days.
- **Phones:** Android and iOS projects in `apps/mobile`. They show the web address in `CWOS_WEB_ADDRESS`. CI builds an Android test app.
- **Words:** about 100 technical messages say in plain words what happened and what to do.
- **Papers:** dated amendments in the Product and UX Specification. Draft Terms and Privacy Policy in `docs/legal`, not connected to the app.
- **Checked here:** build, types, lint, 299 unit, 138 integration, 17 security tests and the full desktop journey in Electron on Linux. Native: 49 pass, 2 fail because of this computer.
- **Checked in CI:** native tests on Windows and macOS, the packaged app on Windows with real folders, the Android build. The run of the last commit is on the pull request.
- **Installers:** not signed. Local Demo SHA-256 `c0734c54c3fbdbf158fce0f8d9a701ce3b18f9dc2a8cb4dad540a3b3bb0f5a99`, standard `7ca7633f280ec95f7a84173afba6b566949094559e771692c77de11c08b50733`.
- **Not checked:** real Auth0, Stripe, OpenAI, email, Google Drive, OneDrive and Dropbox accounts, a real phone, a screen reader.

## UX Specification compared with the app · 2026-12-24

Branch `DOIT`. Every section was checked by its words and controls in the code, and 16 pages were looked at in the running app. Later owner decisions win over older text, for example the fixed tabs, the canvas Boards and the Dashboard with tabs (UX-118).

- **Was missing, now built:** the question before typed text is lost (§14.1) on every way out; what a search did not read (§42.2); View responsibilities, the time of the last reading and a way to the files on the Dashboard (§21.7, §21.9).
- **Was broken, now fixed:** no empty text showed what to write in it, for example Agenda and Minutes (§26.3), because the style was missing. Every AI answer ended with an internal code. The Dashboard counted files instead of storage places that cannot be reached (AUD-28). A tip said that reminders are always private.
- **Words:** the Project Team page, sign-in and search in plain words. Library and Documents say why files cannot be added in a browser.
- **Checked:** types, lint, 299 unit, 138 integration, and the browser tests of the changed pages, with the new `unsaved-text.spec.ts`. CI runs the whole suite and the packaged app on Windows.
- **Local Demo installer:** SHA-256 `1e78437676f738bb921930bacf9295092d800e29ad29e2b42a3476d869a94b9e`, not signed.

## Walk through the pages, and five requests of the owner · 2026-12-25

Branch `DOIT`. Pages 1 to 10 of the walk are done (sign in, Home, Workspace, Projects, Files, Dashboard, Overview, Tasks, Schedule, Meetings). Then, over earlier decisions where they differ (UX items 25 to 34, Product items 17 to 19):

- **New Project:** the kind of folder is chosen first, and only its fields show.
- **Manage Sources and folders:** Disconnect keeps everything, Reconnect finds the same folder, Delete its details forgets it on every device. New Folder and Rename in the list, on the real disk. Desktop journey 40 of 40, with Home and the AI window (`19-ELECTRON`).
- **Sign in and sign up:** one dark card in Ant Design (`packages/ui/src/pre-home/auth/`), with Apple beside Google and Microsoft (migration 0031).
- **Home:** name, greeting, field, own shortcuts (`CustomizeHome.tsx`, layout key `home`). No header.
- **AI & Search:** one window (`AiSearchWindow.tsx`), one state machine (`aiSession.ts`), one field (`AskSearchComposer.tsx`). Conversations live in `App.tsx` above the pages. The floating panel, the AI page and an unused window that kept its own copy of conversations are gone. Suggestions while typing, Attach from Workspace (`POST /v1/search/attachable`, `attached` in `ask` and `ask-files`), pinned conversations (migration 0032), questions answered from the records their words stand in.
- **Header and pill:** Home, Workspace, Projects and Library, without More. The Ask or search pill (`AiSearchPill`) replaces the round button on every page but Home. Ctrl+K does nothing while someone types.
- **Tests:** `tests/e2e/home-and-ai.spec.ts`, `tests/unit/ai-session.test.ts`, `tests/integration/ask-attachments-and-pins.test.ts`. The test server has a stand-in for the AI service that is off unless a test turns it on.
- **Checked:** types, lint, 316 unit, 142 integration, 17 security tests, every browser suite, the packed desktop app. Pictures: `audit-output/HOME-AND-AI-2026-12-25`.
- **Boards (page 11) and pins:** UX items 37 to 39. `freePlace.ts` finds the place of a new item. `tests/e2e/boards-page.spec.ts`.
- **Chat (page 12):** UX items 40 to 42. `tests/e2e/chat-page.spec.ts`.
- **Library (page 13):** UX items 43 to 45, over UX 34.2. `LibraryView.tsx` uses the parts of the Files page. `tests/e2e/library-page.spec.ts`.
- **People, Contacts, Settings, Help (pages 14 to 17):** UX items 46 to 49. `tests/e2e/people-settings-help.spec.ts`. The walk through all pages is complete.
- **Full round as a new user:** UX items 50 and 51. Sign-up, verification, studio, every page, an invited colleague, a wrong and a forgotten password in the browser, then the desktop journey with real folders (40 of 40, `19-ELECTRON`). New test in `tests/e2e/first-page.spec.ts`.
- **What needed no account from outside:** UX items 52 to 55. Emails (`apps/worker/src/email-layout.ts`), Undo after moving real files (`toastMoved`), large folders (`partlyRead`), a solid top bar in Dark, an app icon for Windows, macOS, Android, iOS and the browser tab. What the owner has to get for a release is in [docs/RELEASE-CHECKLIST.md](docs/RELEASE-CHECKLIST.md).
- **Both specifications read again from start to end:** [docs/SPEC-COVERAGE-2026-12-25.md](docs/SPEC-COVERAGE-2026-12-25.md). What was missing is built (UX items 56 to 61): `apps/web/src/files/insideFiles.ts`, the search on Documents, `SomeoneLeft`, migration 0033.
- **The last open points of the specifications:** UX items 62 to 65, Product items 20 to 23. `email-replies.ts`, `AskConversationsService.before`, `copyForReading`, `whomChoices`, `phoneSignIn.ts`, and a CI job that builds the iPhone app for the simulator.
- **First pages as a new user:** UX item 66. Checked in the packed Local Demo as well.
- **Home:** the person's photo with their menu, and the number of unread notifications on Workspace (UX item 67).
- **Workspace page:** My Files in the sidebar, no path on the page, search in one row (UX item 68).
- **Projects page:** lighter Sections, when a Project last changed (`changedAt` in `/v1/projects/facts`), and the whole name of the Organisation in the header (UX items 69 and 70).
- **Files of a Project:** search in view, one scroll, Stage readable in a chosen row (UX item 71).
- **Populate CWOS:** one installer for several people on one network, see [docs/POPULATE-CWOS.md](docs/POPULATE-CWOS.md). Checked with three people at once (`populate-journey.cjs`, 9 steps). Filling it found two real faults, both fixed: the change feed was sorted as text, so a computer missed changes once a studio had more than a page of them, and the desktop app never showed the Notes of colleagues.
- **Next:** the owner tries the installer, then the accounts. The owner wants Stripe, Auth0 and AI last.

## Shell, My Work and AI panel · 2026-12-26

- **Implemented (UX 72 to 78, Product 24):** Ant Design Layout, Sider and Menu for every page but Home; header with Back, Forward and one search field; account menu at the foot of the sidebar; My Work with Projects, Others and All; Convert to Project; the new AI pill, panel, welcome and field.
- **Integration paths:** `NonHomeShell.tsx`, `GlobalHeader.tsx`, `headerSearch.ts`, `ProfileMenu.tsx`, `projects/MyWork.tsx`, `WorkSpaceView.tsx` (`page`), `ProjectsBrowserView.tsx` (`switcher`), `AiSearchWindow.tsx`, `apps/web/src/routes.ts` (`inOthers`), `ask/starterPrompts.ts`. No change on the server or in the database.
- **Checked:** unit tests, every browser suite, the desktop journey with real folders (41 steps, one of them Convert to Project) and Populate CWOS with three people. New: `tests/e2e/my-work.spec.ts`, `tests/unit/starter-prompts.test.ts`.
- **Library and Overview (UX 79 and 80):** search of both Libraries in the header; folders of Documents once with their number of files; who changed a Note last (`noteEditors` in `/v1/projects/:id/overview`); Customise layout in the menu of the Project.
- **One layout for every page (UX 81 to 84):** `PageHead.tsx` on 23 pages, one frame for every list, and the search of every page in the header (`useProvideHeaderSearch` takes null while there is nothing to look through). `tests/e2e/page-layout.spec.ts` measures each page on a computer and a phone.
- **Projects, Schedule and Dashboard (UX 85 to 89, Product 25):** Trash as one icon (`TrashButton`), Archived in View, Add Section as a button; search on Schedule over all days; whole lines in Week; the Dashboard without its own Ask field.
- **Hover cards, tab icons and Meetings by day (UX 90 to 92):** `AboutCard.tsx`, mounted once in `apps/web/src/main.tsx`. Test: `tests/e2e/about-card.spec.ts`.
- **Chat (UX 93):** `ChatMark` in `ChatParts.tsx`, the last read chat opens by itself (`lastTalk` in `ChatWorkspace.tsx`), icons on the filters. Test: `tests/e2e/chat-page.spec.ts`.
- **Boards (UX 94):** `sharedBy` in the list of `GET /v1/visual-boards`, only for Boards of others. Tests: `visual-boards-api.test.ts`, `boards-page.spec.ts`.
- **Contacts (UX 95):** `ChatMark` for people and Companies, wider email column. Test: `people-settings-help.spec.ts`.
- **People (UX 96):** `phone` in `GET /v1/people/members`, Members as `cw-list-table`, Chat from the row. Tests: `phase02-people-teams-governance.test.ts`, `people-settings-help.spec.ts`.

## Four rounds: Settings, inside a Project, a new user, a phone · 2026-12-27

UX amendments 97 to 101. The desktop app was walked through as somebody new, from sign-up to the first Task and the first invitation, and 24 pages were looked at in the size of a phone. The demo studio now has people and Contacts in each Project. Tests: `tests/e2e/easy-to-follow.spec.ts`, `tests/unit/date-time.test.ts`. Not tried: a real phone, a real email service, people who have never seen the app.

## Stage on the row, Pin in the menu, names of the Project tabs · 2026-12-27

Three changes by the owner, UX amendments 102 to 104. The tests that expected a pin under the pointer and the short names now expect the new behaviour.

## Access to a folder, in the app and in Windows · 2026-12-27

Product amendment 26, UX amendments 105 to 107.

- **Server:** migration `0034_folder_access.sql`, `common/files/open-files.ts`, `sources/folder-access.ts`. Tests: `tests/integration/folder-access.test.ts`.
- **Desktop app:** closed folders in `capability-registry.ts`, read-only copies in `file-operations-broker.ts`, Windows permissions in `storage/windows-access.ts`. Tests: `tests/native/folder-access-fs.test.ts`, `tests/native/windows-access.test.ts`. The second one makes real Windows accounts and a real share, and runs only on the Windows machine of CI.
- **Screens:** `packages/ui/src/projects/FolderAccess.tsx`, Windows account in Manage Members. Test: `tests/e2e/folder-access.spec.ts`.
- **Populate CWOS:** shared folder and five test people (`main/populate/studio-share.ts`), folder `05 Fees` in Courtyard House. Checked with `populate-journey.cjs`, each of the five on a computer of their own.

## Office invitation and LAN installer update

- Branch `2-DOIT`. The Local Demo installer has an opt-in HTTPS server connection and the shared API has a private-interface office mode. People can copy invitations and use the verified Member-first journey.
- Built the Windows x64 NSIS installer and exercised the packaged application's connection screen, local signup and persisted session. The browser harness verified invited membership and direct Project access in isolated sessions. See `audit-output/CWOS-LAN-ORGANISATION-INVITATION` for the handoff.
- The live office Auth0 tenant, PostgreSQL server, trusted certificate, email provider and physical LAN still require site configuration and acceptance.


## Projects Page, Sections, Trash, Project Settings, Native `.cwos` Export & File Navigation Refinement · 2026-12-28

- **Implemented (§01–§31, 37 Locked Product Owner Requirements):**
  - Universal destructive confirmation (`ConfirmDialog` red `Confirm` button, double-click lock, loading state, Escape/Cancel focus restore) & consistent Ant Design danger styling across Projects, Sections, Tasks, Comments, Notes, Boards, Board items, Meetings/Events, Contacts, Team Grants/Groups, Work Space/Library/Documents removals, and Storage Disconnect.
  - Projects primary toolbar order (`+ New Project`, `+ Add Section`, `View ▾`, standalone `Archived Projects` icon, standalone `Settings` icon replacing Trash), complete Recent Projects removal, redesigned Projects View dropdown (List/Gallery, Description/Storage, Sort by Name/Date created/Date modified/Storage + Asc/Desc, Expand/Collapse All; removed `Projects I work on`, `Reset View`, `Archived Projects`), natural sorting, lighter secondary descriptions, and unified `StorageProviderIcon`/`StorageProviderBadge`.
  - `Open Original Location` contextual action + narrow Electron IPC `cwos:source:open-project-location` (canonical registered root only, fail-closed access & existence checks) + web desktop fallback.
  - Projects-level Settings menu (`Trash`, `Export Project Data`, `Project Display Settings`, `Section Management`, `Storage Connections`) and dedicated Individual Project Settings view (`/projects/:projectId/settings`, 6 groups).
  - Redesigned Project Trash (`Projects → Settings → Trash`) with Trash icon + count, authoritative remaining-days countdown (`computeTrashRetention`), Trash View dropdown, direct `Restore` button without three-dot menu, multi-select (`Checkbox`, `Select All`, Ctrl/Shift+Click), `Restore Selected`, and confirmed permanent deletion (`DELETE /v1/projects/:id/permanent`, metadata-only).
  - Native encrypted `.cwos` export package (`CWOSPKG\0`, HKDF-SHA256 + AES-256-GCM + AAD + gzip), multi-project export in `ExportDialog`, live-authorised `POST /v1/exports/cwos/inspect`, read-only `CwosExportViewer`, and Electron `.cwos` file association wiring.
  - Simplified Pinned items (removed permanent `.cw-qa-more` button), removed hover `Open` text, icon-labelled Section menus, Gallery Section group headers distinct from physical folders, Subsections ordered after direct Projects, and transactional Safe Section Removal promoting child Subsections & preserving all Projects/records/permissions.
  - Smart New Folder context resolution (`WorkSpaceView.tsx` + `NewFolderDialog`), hidden duplicate single Project root folder in List & Gallery, physical storage breadcrumbs (`ws-storage-breadcrumbs`), removed standalone `↑ Up` button while preserving Back navigation, and Ant Design tooltips across actionable controls.
- **Verified:**
  - `npm.cmd run typecheck` (exit 0), `npm.cmd run lint` (0 errors, exit 0), `npm.cmd run build` (exit 0, 2.01s), `git diff --check` (exit 0).
  - `npm.cmd run test:unit`: 62/62 files, 349/349 tests **PASS** (includes new `tests/unit/projects-refinement.test.tsx`).
  - `npx.cmd vitest run --project native --project security` + `electron-shell.test.ts` + `projects-open-location-and-cwos-arg.test.ts`: 23/23 files, 75 tests **PASS** (0 failed).
  - Integration: `tests/integration/cwos-export-and-sections.test.ts` 3/3 **PASS**, `phase05-projects-team-access.test.ts` 4/4 **PASS**, `project-folder-publication.test.ts` 5/5 **PASS** (full suite 40/42 files, 148/154 tests; 5 pre-existing unrelated auth tests fail in `account-security-and-export.test.ts`).
  - Playwright E2E (`projects-refinement.spec.ts`, `projects-page.spec.ts`, `page-layout.spec.ts`, `adaptive-ui-responsive.spec.ts`, `explorer.spec.ts`, `my-work.spec.ts`): 18/18 tests **PASS**.
  - Desktop packaging: `npm.cmd run package:desktop -- --dir` **PASS** (`apps/desktop/release/win-unpacked/Creative Work OS.exe`, 250.8 MB + `app.asar`, 1.42 MB).
  - Evidence & reports: `audit-output/CWOS-PROJECTS-REFINEMENT/` (`01`–`09` reports, `02-REQUIREMENT-CHECKLIST.xlsx`, `screenshot-index.html`, `SCREENSHOT-MANIFEST.csv`, 50 runtime screenshots + `sample-export.cwos`).
Desktop cloud registration packaging (§40.6): release-time Google Drive, OneDrive and Dropbox settings now ship in the main bundle. Checked packaged ASAR with test registrations, desktop TypeScript build and four native provider tests.
