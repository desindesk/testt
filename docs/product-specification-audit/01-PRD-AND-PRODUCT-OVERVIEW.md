# Creative Work OS — Part 1: Product Requirements Document (PRD), Feature Inventory, Workflows & Gap Analysis

**Audit Date:** 2026-12-21 · **Codebase Baseline:** `517aacb` + verified local changes · **Design System:** Official Ant Design 6.7.4 (`antd@6.7.4`, `@ant-design/icons@6.3.4`, `colorFoundation.ts`)

---

## 1. Product Overview

### 1.1 Purpose & Objectives
Creative Work OS (CWOS) is a **storage-first, local-first, cross-platform studio operating system** built for architecture, interior design, urban design, and creative studios. Its core invariant is:
> **Customer storage owns the original physical files; Creative Work OS owns the work context, native application records, relationships, metadata, and intelligence.**

### 1.2 Target Users & Problems Solved
- **Target Users:** Studio Principals (Primary Owners / Owners), Studio Managers (Admins), Project Architects, Designers, BIM/CAD Specialists, Site Engineers, and Consultants (Members with Full / Edit / View-only Project access).
- **Problems Solved:** Eliminates disconnected spreadsheets/chat/virtual-drive silos by binding real local/NAS/cloud project folders directly to structured Work Space metadata (Descriptions, Stages, Progress), Tasks, Meetings, Notes, Documents, Libraries, Personal Boards, Pins, Contacts, and permission-aware Search/AI.

### 1.3 Technology Stack (Verified from `package.json`)
- **Frontend:** React `19.3.1`, TypeScript `5.9.3`, Vite `8.4.1`, Official Ant Design `6.7.4`, `@ant-design/icons` `6.3.4` (`apps/web`, `packages/ui`).
- **Desktop Runtime:** Electron `45.6.1`, `electron-builder` `26.18.0` (`apps/desktop`), sandboxed renderer, `contextIsolation: true`, `nodeIntegration: false`, DPAPI `safeStorage`, encrypted `LocalSqliteStore`, `utilityProcess` workers.
- **Backend API & Worker:** NestJS `11.2.12` (`@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`), Zod `3.24.2`, Node.js `>=22.13.0` (`apps/api`, `apps/worker`).
- **Database:** PostgreSQL 17 (`pg` `8.23.1`) for central server; embedded PGlite (`@electric-sql/pglite` `0.6.2`) for standalone Local Demo & `creative os populate` builds; IndexedDB + encrypted SQLite for offline local-first persistence.
- **Testing:** Vitest `5.1.2` (unit, integration, security, native), Playwright `1.65.2` (E2E), ESLint `9.39.0`.

### 1.4 User Roles & Permission Hierarchy (`packages/domain/src/policy/policy-engine.ts`, `apps/api/src/modules/policy/policy.module.ts`)
- **Organisation Roles:** `Primary Owner` → `Owner` → `Admin` → `Member`.
- **Project Access Precedence (Fail-Closed):**
  1. Active `Owner` / `Admin` → inherent `Full Access`.
  2. Explicit individual Project grant (`project_direct_grants`) → overrides Team-derived grants even if lower.
  3. Highest live linked Team grant (`project_linked_teams` — Teams can grant at most `Edit`, never `Full Access`).
  4. Otherwise `none` (subject only to narrow authorised Task/Meeting participation rights).
- **Physical Storage Authority:** Independent of CWOS access; `Delete from Storage` requires `Full Access` + actual OS/provider delete permission + explicit confirmation.
- **Privacy Isolation:** Personal Boards (`private_boards`), Personal Pins (`user_pins`), Reminders (`reminders`), and Direct/Group Chat (`chat_conversations`) are strictly private to their owner/members — **never** accessible to Owners/Admins by role.

---

## 2. Complete Feature Inventory & Feature Status Matrix

| Feature ID | Feature Name | Roles | Source Paths | Status | Evidence |
|---|---|---|---|---|---|
| **FEAT-001** | Pre-Home Auth, Email Verification, PKCE & Invitations | All | `apps/api/src/modules/identity/`, `packages/ui/src/pre-home/` | **Fully implemented** | `tests/integration/phase01-auth-identity-prehome.test.ts` PASS |
| **FEAT-002** | Organisation Lifecycle, Billing & 30-Day Deletion Recovery | Owner, Admin | `apps/api/src/modules/organisations/`, `billing/` | **Fully implemented** | `tests/integration/phase18-org-settings-and-governance.test.ts` PASS |
| **FEAT-003** | Adaptive & Responsive Home Shell + Layout 08 Floating AI | All (role-filtered) | `packages/ui/src/shell/HomeHub.tsx`, `AdaptiveHome.tsx`, `GlobalHeader.tsx` | **Fully implemented** | `tests/unit/phase04-home-and-shell.test.ts` & `adaptive-home-option03.test.tsx` PASS |
| **FEAT-004** | Connections & Storage (Local, NAS, Cloud) + Native Picker + Live Browse | Owner, Admin, Member | `packages/ui/src/storage/ConnectionsStorageWorkspace.tsx`, `apps/api/src/modules/sources/sources.module.ts`, `apps/desktop/main/ipc/ipc-broker.ts` | **Fully implemented** (Local); **Partially implemented** (Live NAS/Cloud OAuth) | `tests/native/storage-first-local-disk.test.ts` & `cloud-storage-providers.test.ts` PASS |
| **FEAT-005** | Storage-First Project Creation (`Create New Folder` & `Use Existing Folder`) | Active Members | `apps/web/src/App.tsx`, `apps/api/src/modules/projects/`, `sources.module.ts` | **Fully implemented** | `tests/native/storage-first-local-disk.test.ts` PASS |
| **FEAT-006** | Work Space File Browser, Flexible Reorderable Columns & Inline `Stages ⌄` | Project View/Edit/Full | `packages/ui/src/projects/WorkSpaceView.tsx`, `FlexibleWorkspaceTable.tsx`, `InlineStageEditor.tsx` | **Fully implemented** | `tests/unit/storage-first-and-floating-ui.test.tsx` & `phase07-workspace-domain-and-ui.test.ts` PASS |
| **FEAT-007** | File Connection Engine & Real Native File Ops (Rename, Move, Copy, Delete, Reveal) | Project Edit/Full | `apps/desktop/main/source-registry/`, `apps/desktop/main/ipc/file-operations-broker.ts` | **Fully implemented** | `tests/native/phase06-file-connection-engine.test.ts` & `file-connection-engine.test.ts` PASS |
| **FEAT-008** | Project Overview, About (Rich Text) & Project Notes + Categories + Attachments | Project View/Edit/Full | `packages/ui/src/projects/ProjectOverviewView.tsx`, `apps/api/src/modules/notes/` | **Fully implemented** | `tests/integration/phase08-overview-notes-api-sync.test.ts` PASS |
| **FEAT-009** | Project Documents (Filename-Only Real-Folder Browser) | Project View/Edit/Full | `packages/ui/src/projects/ProjectDocumentsBrowserView.tsx`, `sources.module.ts` | **Fully implemented** | `tests/native/phase09-documents-permission-and-fs.test.ts` PASS |
| **FEAT-010** | Organisation Library & Project Library (Copy-First Master Protection) | All / Admin | `packages/ui/src/projects/LibraryView.tsx`, `packages/domain/src/library/` | **Fully implemented** | `tests/native/phase10-library-master-protection-fs.test.ts` PASS |
| **FEAT-011** | Organisation Contacts & Project Contacts (People/Companies, Merge, Archive) | All / Owner-Admin | `packages/ui/src/contacts/`, `apps/api/src/modules/contacts/` | **Fully implemented** | `tests/integration/phase11-contacts-api.test.ts` PASS |
| **FEAT-012** | Tasks (CRUD, Comments, Followers, Reminders, Reassignment, Offline Sync) | All / Project Access | `packages/ui/src/tasks/`, `apps/api/src/modules/tasks/` | **Fully implemented** | `tests/integration/phase12-tasks-api-sync.test.ts` & `tests/native/phase12-tasks-local-store.test.ts` PASS |
| **FEAT-013** | Schedule & Calendar (Month/Week/Day, RSVP, External Participants) | All | `packages/ui/src/schedule/`, `apps/api/src/modules/schedule/` | **Fully implemented** | `tests/unit/phase13-schedule-domain.test.ts` PASS |
| **FEAT-014** | Meetings (Shared Schedule Identity, Agenda/Minutes Conflicts, Related Tasks) | All / Project Access | `packages/ui/src/meetings/`, `apps/api/src/modules/meetings/` | **Fully implemented** | `tests/integration/phase14-meetings-api.test.ts` PASS |
| **FEAT-015** | Personal Reminders & Idempotent Worker Dispatch | Owner of Reminder | `apps/api/src/modules/reminders/`, `apps/worker/` | **Fully implemented** | `tests/integration/phase15-reminders-api.test.ts` PASS |
| **FEAT-016** | Personal Boards (Stacked/Grid, Sections, Drag-Drop, Undo, Live Progress Editing) | Board Owner (Private) | `packages/ui/src/boards/BoardsWorkspace.tsx`, `apps/api/src/modules/boards-pins/` | **Fully implemented** | `tests/unit/boards-live-progress.test.tsx` & `tests/integration/phase16-boards-pins-api.test.ts` PASS |
| **FEAT-017** | Visual Board Studio (Ant Design 6.7.4 Toolbar Icons, Freeform Canvas) | Board Owner / Shared | `packages/ui/src/boards/VisualBoardStudio.tsx`, `visual-boards.service.ts` | **Fully implemented** | `tests/unit/visual-boards-domain.test.ts` & `tests/integration/visual-boards-api.test.ts` PASS |
| **FEAT-018** | Conditional Sidebar Pin (No Separate Pin Page) | Account Owner | `apps/api/src/modules/boards-pins/`, `packages/ui/src/components/PinToggle.tsx` | **Fully implemented** | `tests/unit/phase16-boards-pins-domain.test.ts` PASS |
| **FEAT-019** | Project Dashboard (Live Work Space Counts, Progress, Up Next, Tasks) | Project View/Edit/Full | `packages/ui/src/projects/ProjectDashboardView.tsx`, `apps/api/src/modules/dashboard/` | **Fully implemented** | `tests/integration/phase17-project-dashboard-api.test.ts` PASS |
| **FEAT-020** | People, Organisation Teams, Project Team & Offboarding Continuity | Owner, Admin, Member | `packages/ui/src/people/`, `apps/api/src/modules/people-teams/` | **Fully implemented** | `tests/integration/phase02-people-teams-governance.test.ts` PASS |
| **FEAT-021** | Notification Centre (Unread/Read/Clear, Mandatory Overrides, Redaction) | All | `apps/api/src/modules/notifications/` | **Fully implemented** | `tests/integration/phase20-notifications-delivery-api.test.ts` PASS |
| **FEAT-022** | Profile, Preferences, Sessions, Appearance (Light/Dark/System) & Account Deletion | Account Owner | `apps/api/src/modules/identity/`, `packages/ui/src/shell/GlobalHeader.tsx` | **Fully implemented** | `tests/integration/phase19-profile-and-account-settings.test.ts` PASS |
| **FEAT-023** | Integrated Chat (Direct, Group, Project, Team, Attachments, Reactions, SSE) | Approved Members | `packages/ui/src/chat/`, `apps/api/src/modules/chat/` | **Fully implemented** | `tests/unit/chat-layout-drag.test.tsx` PASS |
| **FEAT-024** | Unified Search & AI (Floating AI, ChatGPT-Style `AiSearchWindow`, Conversation Pin) | All (Permission-Filtered) | `packages/ui/src/shell/AiSearchWindow.tsx`, `FloatingAISearch.tsx`, `apps/api/src/modules/search-ai/` | **Fully implemented** (UI/Search); **Partially implemented** (Local SLM binary) | `tests/unit/ai-search-window.test.tsx` & `tests/integration/phase22-search-runtime.test.ts` PASS |
| **FEAT-025** | Local-First `.cwos/` Persistence, Encrypted SQLite & Universal Sync Engine | All | `apps/desktop/main/storage/cwos-data-dir.ts`, `apps/api/src/modules/sync/` | **Fully implemented** | `tests/native/cwos-data-dir.test.ts` & `tests/integration/phase03-sync-engine.test.ts` PASS |
| **FEAT-026** | Archive, Trash, Restore & Data Export | Owner, Admin, Authorised | `apps/api/src/modules/lifecycle-export/` | **Fully implemented** | `tests/unit/phase24-lifecycle-recovery-domain.test.ts` PASS |
| **FEAT-027** | Hybrid AI Router, 1.5 GB Budget Validator & Safe Content Element Schema | Internal / AI | `packages/domain/src/ai-intelligence/hybrid-router.ts` | **Partially implemented** (Domain verified; SLM weights not bundled) | `tests/unit/wp05-to-wp10-platform-engines.test.tsx` PASS |
| **FEAT-028** | AI Credit Pricing Policy, Immutable Ledger & Signed Offline Allowances | Billing / AI | `packages/domain/src/billing/ai-credits.ts` | **Partially implemented** (Domain verified; DB/Stripe wiring pending) | `tests/unit/wp05-to-wp10-platform-engines.test.tsx` PASS |
| **FEAT-029** | CWOS Control Center (21 Admin Modules, 10 Roles, MFA Gate, Privacy Boundary) | Platform Staff | `packages/ui/src/control-center/ControlCenterWorkspace.tsx` | **UI only** (Component verified; dedicated admin API pending) | `tests/unit/wp05-to-wp10-platform-engines.test.tsx` PASS |
| **FEAT-030** | Windows Packaging (`Standard`, `Local Demo`, `creative os populate` EXEs) | QA / Desktop | `scripts/package-desktop.mjs`, `apps/desktop/packaging/` | **Fully implemented** (Unsigned QA); **Not implemented** (Code signing / macOS / iOS / Android CI) | 3 Windows NSIS installers built & hashed |

---

## 3. Product Gap Analysis
1. **Local SLM Runtime & Weights (WP05):** Hybrid router and 1.5 GB budget validator are implemented, but `llama.cpp` inference binary + Qwen3.5-0.8B quantized weights + OCR/audio/video decoders are not yet bundled.
2. **Control Center Backend (WP08):** `ControlCenterWorkspace.tsx` (21 modules + MFA gate + privacy notice) is implemented and unit-tested, but dedicated internal admin API routes and staff auth are not yet wired.
3. **AI Credit Ledger DB & Stripe Top-Up (WP07):** Domain logic (`ai-credits.ts`) is verified; central PostgreSQL ledger migration and live Stripe top-up webhook remain pending.
4. **External Live Providers & Signing (WP09–WP10):** Live Auth0 production tenant, Stripe production keys, EV code-signing certificates, live NAS hardware, live Cloud OAuth apps, macOS/iOS/Android native builds, and live 500 RPS cloud load tests require external credentials/infrastructure.
