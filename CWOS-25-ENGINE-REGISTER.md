# CWOS — 25 Logical Engines Register

| # | Engine | Existing Location | Baseline Status | Notes |
|---|---|---|---|---|
| 1 | Universal Storage Engine | `apps/api/src/modules/sources/sources.module.ts`, `packages/ui/src/storage/` | **PARTIAL** | Local OS verification & physical Project dir creation implemented; NAS/Cloud OAuth adapters require external credentials |
| 2 | File Connection & Identity Engine | `apps/desktop/main/source-registry/`, `packages/domain/src/file-engine/` | **VERIFIED WORKING** | Native broker + path containment + capability registry active |
| 3 | Project Engine | `apps/api/src/modules/projects/`, `packages/domain/src/projects/` | **VERIFIED WORKING** | Storage-first creation enforced in web; legacy association workflow in WP02 |
| 4 | Local Persistence Engine | `apps/desktop/main/storage/`, `apps/web/src/offline/` | **PARTIAL** | Encrypted SQLite + IndexedDB working; `.cwos/` structured directory standardisation in WP03 |
| 5 | Universal Sync Engine | `apps/api/src/modules/sync/`, `packages/sync-contracts/` | **VERIFIED WORKING** | Idempotent push/pull/outbox/conflict resolution active |
| 6 | Permission & Policy Engine | `apps/api/src/modules/policy/`, `packages/domain/src/policy/` | **VERIFIED WORKING** | Centralised fail-closed Org/Project/Board/Chat authority |
| 7 | Content Extraction & Indexing Engine | `apps/api/src/modules/search-ai/` | **PARTIAL** | Metadata & FTS active; multimodal OCR/audio/video workers in WP05 |
| 8 | Universal Search Engine | `apps/api/src/modules/search-ai/`, `packages/domain/src/search/` | **VERIFIED WORKING** | Permission-filtered full-text search across Projects, Tasks, Notes, Contacts, Library |
| 9 | Context & Relationship Engine | `packages/domain/` + PostgreSQL FKs | **PARTIAL** | Direct links & Board references active; unified relationship graph in WP05 |
| 10 | AI Intelligence Engine | `packages/domain/src/ai-intelligence/`, `packages/ui/src/shell/FloatingAISearch.tsx` | **PARTIAL** | Floating AI UI & composer active; local SLM runtime & hybrid router in WP05 |
| 11 | Analytics Engine | `apps/api/src/modules/dashboard/`, `packages/domain/src/dashboard/` | **VERIFIED WORKING** | Project Dashboard metrics active |
| 12 | Scheduling & Time Engine | `apps/api/src/modules/schedule/`, `meetings/`, `reminders/` | **VERIFIED WORKING** | Schedule, Meetings, Reminders active |
| 13 | Notification & Delivery Engine | `apps/api/src/modules/notifications/` | **VERIFIED WORKING** | In-app notifications active (privacy-safe for Chat) |
| 14 | Background Job Engine | `apps/worker/`, `apps/api/src/modules/audit-jobs/` | **VERIFIED WORKING** | Durable outbox & worker processing active |
| 15 | Integration Engine | `apps/api/src/modules/sources/`, `auth/` | **PARTIAL** | Auth0 & local storage active; external Cloud OAuth in WP02/WP04 |
| 16 | Recovery & Data Integrity Engine | `apps/api/src/modules/lifecycle/`, `database/migrate.ts` | **VERIFIED WORKING** | Archive/Trash/Restore, checksum-verified migrations, Data Export |
| 17 | Security & Trust Engine | `apps/api/src/common/auth/`, `apps/desktop/main/ipc/` | **VERIFIED WORKING** | Sandboxed Electron, context isolation, fail-closed policy |
| 18 | Diagnostics & Health Engine | `scripts/doctor.ts`, `apps/api/src/modules/health/` | **PARTIAL** | Health endpoints active; structured multi-subsystem diagnostics in WP10 |
| 19 | AI Credit & Entitlement Engine | `apps/api/src/modules/billing/` | **MISSING** | Scheduled for WP07 (versioned pricing, atomic ledger, signed offline allowances) |
| 20 | Release & Update Engine | `scripts/package-desktop.mjs`, `apps/desktop/packaging/` | **PARTIAL** | Windows NSIS + Local Demo EXE packaging verified; signed auto-update in WP09 |
| 21 | Platform Administration Engine | *(CWOS Control Center)* | **MISSING** | Scheduled for WP08 (21-module internal admin app on Ant Design 6.7.4) |
| 22 | Remote Configuration Engine | *(New)* | **MISSING** | Scheduled for WP09 (versioned signed policy snapshots) |
| 23 | Telemetry & Product Analytics Engine | *(New)* | **MISSING** | Scheduled for WP10 (privacy-safe operational telemetry) |
| 24 | Infrastructure & Operations Engine | `compose.yaml`, `.github/workflows/ci.yml` | **PARTIAL** | CI & PostgreSQL 17 configured; 100k-user IaC & capacity harness in WP10 |
| 25 | Support & Incident Management Engine | *(New)* | **MISSING** | Scheduled for WP08/WP10 |
