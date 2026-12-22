# Creative Work OS — Part 3: Technical Design Document (TDD) — API, Database, Electron IPC & Security

## 1. Backend API Modules (23 NestJS Modules under `apps/api/src/modules/`)

| Prefix | Module File | Primary Endpoints & Auth Boundary |
|---|---|---|
| `/v1/auth` | `identity/` | Signup/login email, PKCE start/callback, bootstrap, verify-email, resend, reset-password, sign-out, sessions, account deletion. |
| `/v1/orgs` | `organisations/` | Create/list orgs, general settings, trial/deletion/recovery, invitations. |
| `/v1/people`, `/v1/teams` | `people-teams/` | Org members, role changes, offboarding continuity, Teams CRUD, membership management. |
| `/v1/projects` | `projects/` | Projects CRUD, sections/subsections, direct grants, linked teams, groups, archive/trash/restore. |
| `/v1/sources` | `sources/sources.module.ts` | Connections CRUD, device mappings, observe/status, disconnect/reconnect, Org Work Space Stages (`GET/POST/PATCH /orgs/stages`), Work Space/Documents/Library preferences, inclusions/metadata/locate/visibility, `POST /operations/authorise`, **`POST /storage/verify`**, **`POST /storage/create-project-dir`**, **`POST /storage/browse`**. |
| `/v1/notes` | `notes/` | Overview, About rich-text & conflicts, Notes CRUD/trash/restore, Categories, Attachments. |
| `/v1/contacts` | `contacts/contacts.module.ts` | People & Companies CRUD, archive/restore/delete, merge, Project Contacts. |
| `/v1/tasks`, `/v1/projects/:id/tasks` | `tasks/tasks.module.ts` | Tasks CRUD, restore, preferences, comments, followers, reminders, reassignment requests. |
| `/v1/schedule`, `/v1/public/schedule-rsvp` | `schedule/schedule.module.ts` | Schedule items CRUD, preferences, send invites, RSVP, convert-to-meeting, cancel, reminders. |
| `/v1/meetings` | `meetings/` | Project/My Work meetings, Agenda/Minutes revisions & conflicts, related tasks/items. |
| `/v1/reminders` | `reminders/reminders.module.ts` | Personal reminders CRUD, `confirm-ask`, occurrence dismiss. |
| `/v1/boards`, `/v1/pins` | `boards-pins/boards-pins.module.ts` | Personal Boards CRUD, trash/restore, duplicate, reorder, sections, placements, move, **`PATCH /:boardId/placements/:placementId/progress`**, Pins CRUD/reorder. |
| `/v1/visual-boards` | `boards-pins/visual-boards.service.ts` | Visual Boards CRUD, templates, canvas items, connectors, shares, comments/reactions. |
| `/v1/dashboard` | `dashboard/` | Project Dashboard live aggregations (Up Next, Work Space counts & Progress, Tasks, Needs Attention). |
| `/v1/chat` | `chat/chat.module.ts` | SSE `/events`, capabilities, unread, settings, org-settings, search, conversations CRUD, participants, receipts, typing, summarise, messages CRUD, reactions, pin, attachments. |
| `/v1/search` | `search-ai/search-ai.module.ts` | `POST /`, `POST /ask`, `GET /capabilities`, `POST /ask-files`, `POST /ai-consent`. |
| `/v1/sync` | `sync/sync.module.ts` | `POST /push`, `GET /pull`, `GET /bootstrap`, `GET /conflicts`, `POST /conflicts/:id/resolve`, `POST /compact`, `POST /lease`. |
| `/v1/notifications` | `notifications/` | List All/Unread, mark read, clear read, preferences. |
| `/v1/billing` | `billing/billing.module.ts` | `GET /status`, `POST /webhooks/stripe` (HMAC signature verified). |
| `/v1/lifecycle`, `/v1/exports` | `lifecycle-export/` | Archive/Trash/Restore orchestration, authorised data export jobs. |
| `/v1/layouts` | `layouts/` | Per-account personal layout preferences (`user_layout_preferences`). |

---

## 2. Database Architecture (24 Migrations · 93 Tables)

- **Migration Runner:** `database/migrate.ts` (tracks checksums in `schema_migrations`; refuses to re-run modified historical migrations).
- **Migrations (`0001`–`0023`):**
  - `0001`–`0004`: `accounts`, `auth_identities`, `auth_sessions`, `organisations`, `memberships`, `org_invitations`, `projects`, `org_teams`, `team_memberships`, `project_direct_grants`, `project_linked_teams`, `project_notes`, `private_boards`, `sync_operations`, `sync_change_log`, `sync_client_cursors`, `offline_leases`, `audit_events`, `transactional_outbox`, `storage_connections`, `physical_source_identities`, `device_source_mappings`, `source_inclusions`, `org_billing_subscriptions`, `billing_events`, `ai_source_consents`, `email_deliveries`, `auth_email_verifications`, `auth_password_resets`, `auth_rate_limits`.
  - `0005`–`0011`: `ownership_governance_requests`, `continuity_task_records`, `in_app_notifications`, `sync_conflicts`, `board_placements`, `user_pins`, `physical_file_operations`, `org_work_space_stages`, `user_workspace_preferences`, `project_note_categories`, `project_note_attachments`.
  - `0012`–`0019`: `company_contacts`, `person_contacts`, `project_contacts`, `task_comments`, `task_followers`, `task_reminders`, `task_reassignment_requests`, `schedule_*`, `meeting_*`, `reminders`, `reminder_occurrences`, `board_sections`, `account_preferences`.
  - `0020`–`0023`: `board_canvas_items`, `board_connectors`, `board_shares`, `board_comments`, `board_templates`, `chat_conversations`, `chat_members`, `chat_messages`, `chat_reactions`, `chat_attachments`, `chat_org_settings`, `chat_account_settings`, `user_layout_preferences`.

---

## 3. Electron IPC Security Architecture (`apps/desktop/preload/index.ts`, `main/ipc/ipc-broker.ts`)
- **42 Typed Allowlisted Channels** across 5 namespaces:
  - `cwos:source:*` (20 channels: `select-folder`, `select-files`, `connect`, `authorize-cloud`, `connect-cloud`, `revoke-cloud`, `disconnect`, `reconnect`, `remove-inclusion`, `set-visibility`, `locate`, `list-entries`, `list-connections`, `update-metadata`, `show-in-folder`, `discard-metadata`, `get-status`, `open-verified`, `read-for-attachment`, `observe`)
  - `cwos:file-op:*` (6 channels: `prepare`, `execute`, `cancel`, `get-state`, `set-clipboard`, `clear-clipboard`)
  - `cwos:auth:*` (6 channels: `get-offline-lease`, `start`, `cancel`, `get-state`, `sign-out`, `lock-session`)
  - `cwos:local:*` (8 channels: `save-draft-and-enqueue`, `list-records`, `get-quarantined-summary`, `retry-quarantined-op`, `discard-quarantined-op`, `list-conflicts`, `list-hierarchy`, `list-boards-and-pins`)
  - `cwos:sync:*` (2 channels: `get-status`, `run-now`)
- **Hardening Verified (`tests/native/electron-shell.test.ts` & `tests/security/ipc-and-renderer-security.test.ts`):** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP, DPAPI `safeStorage` encryption for SQLite keys, 14-day max offline lease, immediate revocation quarantine.
