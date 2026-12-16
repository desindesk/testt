# Creative Work OS — Decision Register & Validation Gates

**Authority Hierarchy:** `Product Specification (v5)` -> `UX Specification (v5)` -> `Master Technical / Build Specification (Draft v4, Electron)`.
This register records decision status honestly without modifying the authoritative files in `doc/`.

---

## 1. Classification Legend

- **LOCKED PRODUCT/UX:** Mandatory behaviour inherited from Product v5 / UX v5. Cannot be weakened by implementation choices.
- **ACCEPTED ARCHITECTURE:** Approved architectural direction (Technical §§1–32, §40). Requires concrete engineering and verification.
- **PROPOSED ENGINEERING CONTRACT:** Phase 00 schema, API, sync, IPC, and state-machine contracts (§§20–31, §§33–38) subject to runtime validation.
- **PREFERRED / CONDITIONAL:** Favoured vendor, library, or transport requiring documented selection rationale and acceptance tests before production sign-off.
- **OPEN GATE:** Unclosed validation, security, commercial, or operational gate blocking affected production release.
- **DEFERRED / POST-MVP:** Explicitly excluded from MVP (Technical Appendix A & Product §28); must not be built prematurely.

---

## 2. Locked Product & UX Requirements (Selected Core Foundation)

| ID | Rule | Source |
|---|---|---|
| `LOCK-ARCH-01` | Hybrid local-first studio workspace with central cloud coordination; app owns native context, customer storage owns physical files/directories. No hosted authoritative customer file/attachment repository. | Product §§1–2; Tech §1 |
| `LOCK-ARCH-02` | Start empty; become structured through use. Production Organisations start empty with zero onboarding checklists/tours. | Product §§2, 4.2; UX §7 |
| `LOCK-ARCH-03` | One underlying native record rendered across Home / My Work / Projects / Project Views (no duplicate copies). | Product §§1–2; UX §1 |
| `LOCK-PRIV-01` | Account identity != Organisation membership != Organisation role != Project access != Physical storage permission. | Product §§3A, 22; Tech §4 |
| `LOCK-PRIV-02` | Personal Boards, personal AI conversations, private standalone Tasks, and personal Reminders remain strictly account-private; Org Admin/Owner roles never bypass ownership. | Product §§5.2, 16, 20.2, 21, 22 |
| `LOCK-ORG-01` | Exactly one active Organisation membership per account in MVP; exactly one designated active Primary Owner per live Organisation. | Product §§3A.1–3A.2 |
| `LOCK-AUTH-01` | Canonical verified Email uniqueness; no automatic same-email linking or account merging across email/password, Google, and Microsoft sign-in. Linking requires existing trusted session + fresh reauthentication. Provider login never grants storage/mail/calendar access. | Product §3A.1; UX §41 |
| `LOCK-ACL-01` | Effective Project access precedence: (1) Active Org Admin/Owner => inherent Full Access; (2) Explicit individual Project grant overrides Team grant (even if lower); (3) Highest live linked Org Team grant (`view` or `edit`; Teams never receive `full`); (4) Otherwise none (subject to narrow Task assignee / Meeting invitee participation). Project Groups confer zero permissions. | Product §§6.2, 8.2, 22 |
| `LOCK-FILE-01` | Three-layer file model (Verified Physical Source Identity -> Independent Section Inclusion -> Section Context Metadata). Remove/Hide/Disconnect never deletes physical files; physical Delete from Storage requires Project Full Access + provider delete permission + explicit confirmation. | Product §§10–15, 22 |
| `LOCK-NAV-01` | Global shell: `Organisation identity · conditional Offline · Notifications (unread badge) · user identity`. Home destinations: `My Work · Projects · Library · People · Contacts · Organisation Settings (Admin/Owner only)`. Non-Home persistent nav: `Home · My Work · Projects · Library` (text-only). My Work sidebar: `My Projects · Boards · Tasks · Schedule · Meetings · Pinned`. Project destinations: `Work Space · Overview · Project Tasks · Project Schedule · Project Meetings · Project Library · More` (`Team · Contacts`) + separate prominent `Dashboard` control. | Product §§3–5, 8; UX §§2–3, 18–21 |
| `LOCK-BILL-01` | 30-day full Organisation trial without card; active Members consume seats (pending invites and Former Members do not); immediate Restricted mode on expiry without grace period. | Product §§3A.4–3A.5 |
| `LOCK-CHAT-01` | Integrated internal Chat (direct, group, Project, Team) is an approved feature (2026-12-16). Direct and group conversations are visible only to members; Admin/Owner status gives no access. Project and Team conversations follow live Project access and Team membership and never grant access. Shared records are revalidated per reader; notifications carry no text; uploads are off until an Admin/Owner enables them with customer-controlled storage; not end-to-end encrypted. | Product, UX and Technical Approved Amendments 2026-12-16 |

---

## 3. Accepted Architecture & Post-v2 Reconciliations (§32, §40)

| ID | Decision | Status | Pending Reconciliation / Verification |
|---|---|---|---|
| `T-DESK-01` | **Electron** selected as desktop runtime (`nodeIntegration=false`, `contextIsolation=true`, `sandbox=true`, `webSecurity=true`, narrow `contextBridge` preload, main coordinator, bounded utility processes). Comparative Tauri tasks are closed. | **ACCEPTED — selection closed** | Execute native Windows & macOS Electron QA, NAS, SQLite encryption, IPC fuzzing, and signed updater gates (§40.6). |
| `PROD-BILL-50` | Self-service pricing covers **1, up to 5, up to 10, up to 20, and 21–50** active Members; **Contact us begins at 51+**. No artificial hard invitation cap. | **ACCEPTED clarification; source reconciliation pending** | Authoritative `doc/Creative-Work-OS-Product-Spec-2026-11-17-v5.md` §3A.4 still retains original `21-50` / `50+` boundary wording. Update Product file only in a separately authorised Product revision; implement and test `50 -> 51` transition cleanly without inventing prices. |
| `SEC-OFF-01` | Offline workspace lease is **14 days** from last verified online authorisation and cannot exceed last verified subscription entitlement end. Known revocation/Restriction enforced immediately; unsynchronised rejected work held in account-isolated encrypted quarantine. | **Implemented & locally verified (`Phase 03`); SQLCipher CI/key rotation open** | Server HMAC-SHA256 lease signing, `<= 14d` / `entitlementExpiresAt` enforcement, monotonic clock rollback detection, SQLite `0001..0003` upgrades + fail-closed `local_project_access`, and sign-out lock/purge verified locally (`SYNC-07..10`); SQLCipher native CI & lawful quarantine recovery UX (`REC-01`) remain open. |
| `FILE-NAS-01` | Shared registered NAS sources with independent per-device local/NAS path mappings and independent OS/provider ACLs. No mandatory gateway server and no NAS credential proxy. | **ACCEPTED policy; native validation open** | Cross-OS alias handling, multi-companion observation reconciliation, and large-tree NAS stress testing. |
| `AI-DATA-01` | Hybrid AI: NAS metadata-only indexing by default; cloud text indexing or LLM transfer of source-derived content requires explicit authorised consent. | **ACCEPTED policy; privacy/consent gates open** | Consent authority rules, processor DPAs, region/retention guarantees, and source-ACL purge proof. |
| `MOBILE-01` | Implemented `MobileAuthService` (system-browser PKCE S256, `com.creativeworkos.app://` deep-link sanitization, state/replay/expiry guards, vault wipe + SQLite lock) + `MobileOfflinePersistenceService` (`tests/security/mobile-auth-and-sqlite.test.ts`). | **ACCEPTED direction; device runtime validation open** | Run iOS Xcode (`ASWebAuthenticationSession`) & Android Studio (Chrome Custom Tabs) + `@capacitor-community/sqlite` hardware runtime verification. |
| `AUTH-01` | **Auth0** accepted identity direction behind a clean adapter, with stable internal `account_id` and deliberate reauthenticated linking. | **ACCEPTED direction; vendor validation open** | Live Auth0 tenant config proving zero silent same-email auto-linking, reauth prompts, and session revocation. |
| `SYNC-01` | Versioned incremental sync (`op_id`, canonical payload digest, dependency order, `row_revision`, scoped cursors, redaction directives, conflict preservation, no blind LWW). | **Implemented & locally verified (`Phase 03`); old-client skew/adversarial tests open** | 8-step server admission, Online-Only rejection, Task field merge, recoverable `sync_conflicts` UI/API, 90d compaction tombstones, `412 CURSOR_REBOOTSTRAP_REQUIRED`, and Pin/Board invalidation (`T-PERS-07`) verified across PostgreSQL, SQLite, IndexedDB & Playwright (`SYNC-01..10`); production multi-release client skew & sustained adversarial suite remain open before launch. |

---

## 4. Conditional Technologies & Open Engineering Choices (Phase 00 Documented Decisions)

Per Phase 00 governance, no ORM, email vendor, encryption library, SQLite binding, AI model, or paid vendor plan is locked silently without documenting rationale and validation criteria:

| Decision ID | Area | Phase 00 Choice / Boundary | Validation & Exit Criteria |
|---|---|---|---|
| `DB-LIB-01` | PostgreSQL query & migration tooling | **Explicit parameterized SQL** over `pg` (`node-postgres`) with an explicit transaction coordinator (`DatabaseService`) + `@electric-sql/pglite` embedded PostgreSQL 17 engine + `compose.yaml` (`postgres:17-alpine`), `npm run doctor`, and GitHub CI real `postgres:17` service verification (`0001`–`0005`). | Verified on PGlite 17 locally and configured against real `postgres:17` in `.github/workflows/ci.yml`; provision managed Cloud SQL in staging/production (`OPS-01`). |
| `TEAM-NAME-01` | Organisation Team identity vs display name (Phase 02) | **PROPOSED ENGINEERING CONTRACT:** `org_teams.id` (UUID) is the immutable Team identity linked across `project_linked_teams`, `team_memberships`, and `continuity_*` contracts; renaming mutates `name` with `row_revision` optimistic check without uniqueness lock so studio reorganisations never break linked Projects or Task provenance. | Confirmed against Product §6.2 & UX §35.4 ("Renaming preserves stable relationships"); confirm whether optional Studio naming uniqueness warning is desired later. |
| `PHASE02-CONT-01` | Downstream Task/Schedule/Notification continuity boundaries (Phase 02) | **PROPOSED ENGINEERING CONTRACT:** Isolated PostgreSQL continuity boundary tables (`continuity_task_records`, `continuity_task_assignees`, `continuity_schedule_items`, `continuity_schedule_participants`, `offboarding_review_flags`, `in_app_notifications`) inside `0005_phase02_people_teams_governance.sql` execute deterministic offboarding & Team-impact cleanup with read-time permission filtering without implementing deferred Phase 04+ Tasks/Meetings CRUD or full Notification Centre UI prematurely. | Replace isolated continuity boundary hooks with live Tasks/Schedule/Notifications module tables as those phases ship cleanly (`T-MEM-04`, `T-TEAM-05`). |
| `OPS-01` (`SQLITE-BINDING` & `CRYPTO`) | Desktop local SQLite binding & at-rest encryption | Uses Electron's built-in `node:sqlite` + real OS DPAPI/Keychain wrapping (`Electron safeStorage`) + `AES-256-GCM` encryption (`tests/native/electron-shell.test.ts`), paired with `probeLocalSqliteCryptoCapability()` and Windows/macOS CI matrix C++ toolchain verification (`.github/workflows/ci.yml`). | Evaluate signed native SQLCipher compilation on Windows x64 MSVC & macOS runners before production desktop release. |
| `EMAIL-VENDOR-01` | Transactional email delivery | Vendor-neutral `TransactionalEmailPort` supporting **Resend** (`ResendEmailAdapter`), **Postmark** (`PostmarkEmailAdapter`), and HTTP Webhooks (`HttpWebhookEmailAdapter`) via `createConfiguredEmailAdapter()`, plus `validateRuntimeConfig` SPF/DKIM sender checks (`tests/unit/ops-and-email-adapters.test.ts`, `tests/integration/adapter-protocols.test.ts`). | Bind live Resend/Postmark API credentials & custom domain SPF/DKIM DNS records, bounce webhooks, and live iTIP deliverability (`CAL-RSVP-01`). |
| `AI-MODEL-01` | AI provider & model selection | Replaceable `OpenAiAdapterBoundary` calling configurable `/responses` (`OPENAI_BASE_URL`, `OPENAI_MODEL`, `OPENAI_API_KEY`) with `<untrusted_source_evidence>` tag escaping, zero-LLM abstention when evidence is empty, and PostgreSQL `ai_source_consents` enforcement verified in `tests/integration/adapter-protocols.test.ts`. **No commercial pricing tier hardcoded.** | Bind live OpenAI credentials, benchmark grounded accuracy, latency, cost, and close `AI-DATA-01` DPA terms. |
| `BILL-VENDOR-01` | Billing & commercial plans | Real `StripeBillingAdapter` enforcing HMAC-SHA256 `Stripe-Signature` + 300s replay tolerance + Express `rawBody: true`, idempotent `billing_events` ledger, and `active <-> restricted` Org lifecycle reconciliation verified in `tests/integration/adapter-protocols.test.ts`. | Bind live Stripe account webhooks/products and lock `PROD-BILL-50` 51+ commercial workflow (`BILL-01`). |
| `AUTH-01` (`OIDC-JWKS`) | Identity verification & OIDC PKCE | Real `Auth0IdentityAdapter` (`RS256` JWKS signature verification, `kid` rotation refresh, `iss`/`aud`/`exp`/`nbf`/`email_verified` enforcement), `Auth0` PKCE/DB/Password-Reset gateway, opaque server session store (`auth_sessions`), zero auto-linking collisions, deliberate linking + canonical email change contracts, and Electron main-process PKCE verified locally against RSA-2048 OIDC endpoints in `phase01-auth-identity-prehome.test.ts`, `desktop-auth-pkce.test.ts`, and `web-shell.spec.ts`. | Bind live Auth0 custom API audience & connections (`google-oauth2`, `windowslive`, `Username-Password-Authentication`), disable tenant automatic email-based linking, and verify cross-device revocation (`AUTH-01`). |
| `CAL-RSVP-01` (`ITIP-GEN`) | External calendar invitations | Standards-compliant RFC 5545 / RFC 5546 `buildIcalendarInvite` (`VCALENDAR`/`VEVENT`, CRLF + 75-octet folding, text escaping, `METHOD:REQUEST`/`CANCEL`, `RSVP=TRUE`) wired cleanly with Save != Send invariant (`tests/integration/adapter-protocols.test.ts`). | Verify live Gmail/Google Calendar and Microsoft Outlook iTIP roundtrip + browser RSVP fallback (`CAL-RSVP-01`). |
| `CLOUD-HOST-01` | Cloud runtime & DB | Google Cloud Run (API + separate Worker) + Cloud SQL PostgreSQL preferred direction; Render comparative cost evaluation allowed. | Verify RTO/RPO, automated PITR drills, VPC/IAM isolation, and operating cost (`OPS-01`). |

---

## 5. Open Implementation & Validation Gates

| Gate ID | Blocking Scope | Required Closure Evidence |
|---|---|---|
| `T-DESK-01` (QA) | Desktop production release | Execute §40.6 gates on real Windows & macOS hosts + real SMB/NAS shares, signed installers, auto-update rollback, RAM/CPU budgets (`electron-shell.test.ts` real DPAPI + loopback CSP verified locally on Windows). |
| `AUTH-01` | Identity launch | Bind live Auth0 tenant env vars (`AUTH0_DOMAIN`, Custom API `AUTH0_AUDIENCE`, `AUTH0_CLIENT_ID`, `AUTH0_API_TOKEN`) and run `npm run verify:auth0` to confirm OIDC/RS256 JWKS & disabled implicit auto-linking against live Auth0 cloud (locally unconfigured; RS256 JWKS, PKCE, and `verifyAuth0TenantConfig` logic verified via unit/integration tests). |
| `SEC-OFF-01` | Offline workspace security | Production SQLCipher C++ binary verification across macOS Keychain & Linux SecretService (`SafeStorageKeyProvider` DPAPI AES-256-GCM, atomic `rekeyActiveAccount` key rotation, HMAC leases, monotonic rollback, and `SYNC-07..10` lock/purge verified locally). |
| `REC-01` | Quarantined shared-work recovery | Technical supervised recovery (`retryQuarantinedOpIfPermitted` + `discardQuarantinedOp` across Desktop SQLite, IPC, Mobile & Web UI) implemented & tested locally; open Product policy sign-off governs whether unrestricted text export of revoked shared records is ever permitted. |
| `SYNC-01` | Production multi-version sync rollout | Background compaction cron scheduling & sustained multi-release production replay benchmarks (`SYNC-01..10`, v1 old-client skew without `baseFieldRevisions`, 90d compaction tombstones & `412` rebootstrap verified locally). |
| `FILE-NAS-01` | Multi-device NAS workflows | Live multi-host Windows UNC/SMB + macOS SMB physical share stress runs (`assertDeviceLocalDbPath` UNC/Volumes rejection, cross-OS relative alias normalization & `reconcileCompanionObservations` verified locally). |
| `MOBILE-01` | Web & Capacitor offline parity | Physical iOS Xcode (`ASWebAuthenticationSession`) & Android Studio (Chrome Custom Tabs) + `@capacitor-community/sqlite` hardware builds (`390x844` touch responsive E2E, `MOB-02` eviction disclosure & `MobileOfflinePersistenceService` parity verified locally). |
| `AI-DATA-01` | Cloud indexing / AI over source content | Explicit consent capture/revocation model, regional retention/erasure, zero unconsented NAS content transfer. |
| `SEARCH-01` | Semantic retrieval (`pgvector`) | Empirical precision/recall & permission-filter latency benchmark vs PostgreSQL structured + `tsvector` FTS before enabling `pgvector`. |
| `CAL-RSVP-01` | External calendar invitations | Live Gmail/Google Calendar + Outlook iTIP invite/update/cancel/reply roundtrip + secure no-login browser RSVP fallback. |
| `BILL-01` | Paid commercial launch | Live Stripe checkout/webhooks, `PROD-BILL-50` 51+ commercial transition, seat reduction cycle tests, Restricted/retention purge tests. |
| `OPS-01` | Production operations & DR | Managed Cloud SQL PostgreSQL deployment (`DATABASE_URL`), numeric RTO/RPO, automated PITR restore drills, and multi-OS key-store ops (local `rekeyActiveAccount` key rotation & `0001..0006` migrations verified locally). |
| `DESK-SVC-01` | Unattended desktop monitoring | Evaluate during studio pilot whether tray-based Electron runtime satisfies monitoring or whether a standalone OS background service is warranted. |

---

## 6. Deferred / Post-MVP Boundary (Do Not Implement Silently)

Per Technical Specification Appendix A and Product §28:
- Hosted authoritative customer file/attachment repository or forced file downloads.
- Virtual folders or cross-section auto-listing (`Work Space` <-> `Project Documents` <-> `Libraries`).
- Email workspace (`Home -> Email`, `Project -> Email`), Gmail/Outlook mailbox ingestion, or Slack/Teams/WhatsApp capture.
- Full two-way Google/Outlook calendar sync, client portal/external guest login, public chat channels, voice/video calling, CRM pipelines, ERP/timesheets/invoicing.
- Dedicated `Catch Me Up`, `What Changed?`, `Prepare Me for This Meeting`, predictive risk scoring, or autonomous AI shared edits.
- Multiple simultaneous active Organisation memberships / Organisation switching.
- Global Activity Feed, full event sourcing, or general CRDT coediting.
- AEC document-control schemas (`Discipline`, `Drawing Type`, `Sheet Size`, `RFIs`, `Submittals`) or proprietary CAD/BIM geometry parsers.
- Tauri desktop framework evaluation (closed in favour of Electron).
