# 15 — Database Data Dictionary (117 Tables & Stores)

- **PostgreSQL 17 (Central Authoritative Store):** 94 tables across `database/migrations/` (checksum-verified via `database/migrate.ts`)
- **Desktop & Mobile SQLite (Encrypted Local Store):** 18 tables (`AES-256-GCM` + DPAPI/Keychain `safeStorage`)
- **Web IndexedDB (`DB_VERSION=3`):** 5 object stores (`apps/web/src/offline/indexedDbStore.ts`)

## PostgreSQL Tables (94)
| Table Name | Columns | Tenant Scope | Migration Source | Primary Key | Constraints / Indexes |
|---|---:|---|---|---|---|
| `schema_migrations` | 3 | Account/Global | `database/migrations/0001_phase00_foundation.sql:9` | version | 0 FKs, 0 Idx |
| `accounts` | 7 | Account/Global | `database/migrations/0001_phase00_foundation.sql:15` | id | 0 FKs, 0 Idx |
| `auth_identities` | 5 | Account/Global | `database/migrations/0001_phase00_foundation.sql:26` | id | 1 FKs, 0 Idx |
| `auth_sessions` | 7 | Account/Global | `database/migrations/0001_phase00_foundation.sql:36` | id | 1 FKs, 0 Idx |
| `organisations` | 9 | Account/Global | `database/migrations/0001_phase00_foundation.sql:46` | id | 0 FKs, 0 Idx |
| `memberships` | 8 | Yes (org_id) | `database/migrations/0001_phase00_foundation.sql:59` | id | 2 FKs, 1 Idx |
| `org_invitations` | 7 | Yes (org_id) | `database/migrations/0001_phase00_foundation.sql:153` | id | 2 FKs, 1 Idx |
| `project_sections` | 5 | Yes (org_id) | `database/migrations/0001_phase00_foundation.sql:169` | id | 1 FKs, 0 Idx |
| `project_subsections` | 6 | Yes (org_id) | `database/migrations/0001_phase00_foundation.sql:178` | id | 2 FKs, 0 Idx |
| `projects` | 13 | Yes (org_id) | `database/migrations/0001_phase00_foundation.sql:190` | id | 4 FKs, 0 Idx |
| `org_teams` | 5 | Yes (org_id) | `database/migrations/0001_phase00_foundation.sql:213` | id | 1 FKs, 0 Idx |
| `team_memberships` | 7 | Yes (org_id) | `database/migrations/0001_phase00_foundation.sql:222` | id | 2 FKs, 0 Idx |
| `project_direct_grants` | 9 | Yes (org_id) | `database/migrations/0001_phase00_foundation.sql:235` | id | 2 FKs, 0 Idx |
| `project_linked_teams` | 7 | Yes (org_id) | `database/migrations/0001_phase00_foundation.sql:250` | id | 2 FKs, 0 Idx |
| `project_team_members` | 6 | Yes (org_id) | `database/migrations/0001_phase00_foundation.sql:264` | id | 2 FKs, 0 Idx |
| `project_groups` | 4 | Yes (org_id) | `database/migrations/0001_phase00_foundation.sql:278` | id | 1 FKs, 0 Idx |
| `project_group_members` | 5 | Yes (org_id) | `database/migrations/0001_phase00_foundation.sql:287` | id | 2 FKs, 0 Idx |
| `project_notes` | 11 | Yes (org_id) | `database/migrations/0002_phase00_sync_audit_outbox_sources.sql:4` | id | 2 FKs, 0 Idx |
| `project_note_revisions` | 9 | Yes (org_id) | `database/migrations/0002_phase00_sync_audit_outbox_sources.sql:21` | id | 2 FKs, 0 Idx |
| `private_boards` | 9 | Yes (org_id) | `database/migrations/0002_phase00_sync_audit_outbox_sources.sql:35` | id | 2 FKs, 0 Idx |
| `sync_operations` | 11 | Yes (org_id) | `database/migrations/0002_phase00_sync_audit_outbox_sources.sql:48` | id | 2 FKs, 0 Idx |
| `sync_change_log` | 13 | Yes (org_id) | `database/migrations/0002_phase00_sync_audit_outbox_sources.sql:63` | seq | 2 FKs, 1 Idx |
| `sync_client_cursors` | 6 | Yes (org_id) | `database/migrations/0002_phase00_sync_audit_outbox_sources.sql:84` | PRIMARY KEY (account_id, device_id, org_id) | 2 FKs, 0 Idx |
| `offline_leases` | 11 | Yes (org_id) | `database/migrations/0002_phase00_sync_audit_outbox_sources.sql:94` | lease_id | 3 FKs, 0 Idx |
| `audit_events` | 10 | Yes (org_id) | `database/migrations/0002_phase00_sync_audit_outbox_sources.sql:110` | id | 2 FKs, 0 Idx |
| `transactional_outbox` | 11 | Yes (org_id) | `database/migrations/0002_phase00_sync_audit_outbox_sources.sql:123` | id | 1 FKs, 1 Idx |
| `storage_connections` | 8 | Yes (org_id) | `database/migrations/0002_phase00_sync_audit_outbox_sources.sql:143` | id | 2 FKs, 0 Idx |
| `physical_source_identities` | 10 | Yes (org_id) | `database/migrations/0002_phase00_sync_audit_outbox_sources.sql:157` | id | 1 FKs, 0 Idx |
| `device_source_mappings` | 9 | Yes (org_id) | `database/migrations/0002_phase00_sync_audit_outbox_sources.sql:173` | id | 2 FKs, 0 Idx |
| `source_inclusions` | 10 | Yes (org_id) | `database/migrations/0002_phase00_sync_audit_outbox_sources.sql:187` | id | 3 FKs, 0 Idx |
| `section_file_contexts` | 9 | Yes (org_id) | `database/migrations/0002_phase00_sync_audit_outbox_sources.sql:205` | id | 1 FKs, 0 Idx |
| `export_jobs` | 9 | Yes (org_id) | `database/migrations/0002_phase00_sync_audit_outbox_sources.sql:218` | id | 3 FKs, 0 Idx |
| `org_billing_subscriptions` | 8 | Yes (org_id) | `database/migrations/0003_phase00_billing_and_adapters.sql:4` | org_id | 1 FKs, 0 Idx |
| `billing_events` | 6 | Yes (org_id) | `database/migrations/0003_phase00_billing_and_adapters.sql:16` | provider_event_id | 1 FKs, 1 Idx |
| `ai_source_consents` | 7 | Yes (org_id) | `database/migrations/0003_phase00_billing_and_adapters.sql:28` | id | 2 FKs, 0 Idx |
| `email_deliveries` | 9 | Yes (org_id) | `database/migrations/0003_phase00_billing_and_adapters.sql:41` | id | 1 FKs, 0 Idx |
| `auth_email_verifications` | 9 | Account/Global | `database/migrations/0004_phase01_auth_identity_prehome.sql:27` | id | 1 FKs, 1 Idx |
| `auth_password_resets` | 7 | Account/Global | `database/migrations/0004_phase01_auth_identity_prehome.sql:42` | id | 1 FKs, 1 Idx |
| `auth_rate_limits` | 3 | Account/Global | `database/migrations/0004_phase01_auth_identity_prehome.sql:55` | bucket_key | 0 FKs, 0 Idx |
| `org_trial_notice_schedules` | 6 | Yes (org_id) | `database/migrations/0004_phase01_auth_identity_prehome.sql:79` | id | 1 FKs, 0 Idx |
| `ownership_governance_requests` | 11 | Yes (org_id) | `database/migrations/0005_phase02_people_teams_governance.sql:50` | id | 3 FKs, 2 Idx |
| `ownership_recovery_requests` | 10 | Yes (org_id) | `database/migrations/0005_phase02_people_teams_governance.sql:80` | id | 3 FKs, 0 Idx |
| `continuity_task_records` | 12 | Yes (org_id) | `database/migrations/0005_phase02_people_teams_governance.sql:100` | id | 4 FKs, 0 Idx |
| `continuity_task_assignees` | 8 | Yes (org_id) | `database/migrations/0005_phase02_people_teams_governance.sql:119` | id | 2 FKs, 0 Idx |
| `continuity_schedule_items` | 18 | Yes (org_id) | `database/migrations/0005_phase02_people_teams_governance.sql:133` | id | 4 FKs, 0 Idx |
| `continuity_schedule_participants` | 8 | Yes (org_id) | `database/migrations/0005_phase02_people_teams_governance.sql:159` | id | 2 FKs, 0 Idx |
| `offboarding_review_flags` | 10 | Yes (org_id) | `database/migrations/0005_phase02_people_teams_governance.sql:173` | id | 2 FKs, 1 Idx |
| `in_app_notifications` | 15 | Yes (org_id) | `database/migrations/0005_phase02_people_teams_governance.sql:191` | id | 3 FKs, 1 Idx |
| `project_about_revisions` | 8 | Yes (org_id) | `database/migrations/0006_phase03_sync_hierarchy_quarantine.sql:33` | id | 2 FKs, 0 Idx |
| `sync_conflicts` | 18 | Yes (org_id) | `database/migrations/0006_phase03_sync_hierarchy_quarantine.sql:56` | id | 2 FKs, 1 Idx |
| `board_placements` | 14 | Yes (org_id) | `database/migrations/0006_phase03_sync_hierarchy_quarantine.sql:82` | id | 3 FKs, 1 Idx |
| `user_pins` | 8 | Yes (org_id) | `database/migrations/0006_phase03_sync_hierarchy_quarantine.sql:105` | id | 2 FKs, 1 Idx |
| `sync_stream_watermarks` | 4 | Yes (org_id) | `database/migrations/0006_phase03_sync_hierarchy_quarantine.sql:127` | org_id | 1 FKs, 0 Idx |
| `sync_compacted_op_tombstones` | 5 | Yes (org_id) | `database/migrations/0006_phase03_sync_hierarchy_quarantine.sql:134` | PRIMARY KEY (issuer_account_id, device_id, op_id) | 2 FKs, 0 Idx |
| `physical_file_operations` | 18 | Yes (org_id) | `database/migrations/0009_phase06_file_connection_engine.sql:42` | id | 2 FKs, 1 Idx |
| `org_work_space_stages` | 6 | Yes (org_id) | `database/migrations/0010_phase07_workspace_stage_progress.sql:20` | id | 1 FKs, 0 Idx |
| `user_workspace_preferences` | 4 | Yes (org_id) | `database/migrations/0010_phase07_workspace_stage_progress.sql:31` | PRIMARY KEY (account_id, org_id) | 2 FKs, 0 Idx |
| `project_note_categories` | 7 | Yes (org_id) | `database/migrations/0011_phase08_overview_notes_categories_attachments.sql:7` | id | 2 FKs, 2 Idx |
| `project_note_attachments` | 13 | Yes (org_id) | `database/migrations/0011_phase08_overview_notes_categories_attachments.sql:53` | id | 6 FKs, 2 Idx |
| `project_note_attachment_defaults` | 6 | Yes (org_id) | `database/migrations/0011_phase08_overview_notes_categories_attachments.sql:84` | PRIMARY KEY (org_id, project_id) | 3 FKs, 0 Idx |
| `company_contacts` | 14 | Yes (org_id) | `database/migrations/0012_phase11_contacts_and_project_contacts.sql:5` | id | 2 FKs, 1 Idx |
| `person_contacts` | 13 | Yes (org_id) | `database/migrations/0012_phase11_contacts_and_project_contacts.sql:28` | id | 3 FKs, 2 Idx |
| `project_contacts` | 12 | Yes (org_id) | `database/migrations/0012_phase11_contacts_and_project_contacts.sql:55` | id | 4 FKs, 3 Idx |
| `contact_duplicate_flags` | 11 | Yes (org_id) | `database/migrations/0012_phase11_contacts_and_project_contacts.sql:88` | id | 3 FKs, 1 Idx |
| `continuity_task_team_assignees` | 7 | Yes (org_id) | `database/migrations/0013_phase12_tasks.sql:35` | id | 2 FKs, 1 Idx |
| `task_comments` | 12 | Yes (org_id) | `database/migrations/0013_phase12_tasks.sql:59` | id | 5 FKs, 1 Idx |
| `task_followers` | 7 | Yes (org_id) | `database/migrations/0013_phase12_tasks.sql:81` | id | 4 FKs, 0 Idx |
| `task_reminders` | 12 | Yes (org_id) | `database/migrations/0013_phase12_tasks.sql:95` | id | 3 FKs, 1 Idx |
| `task_reassignment_requests` | 8 | Yes (org_id) | `database/migrations/0013_phase12_tasks.sql:115` | id | 4 FKs, 0 Idx |
| `schedule_team_participants` | 9 | Yes (org_id) | `database/migrations/0014_phase13_schedule_calendar.sql:58` | id | 2 FKs, 0 Idx |
| `schedule_external_participants` | 16 | Yes (org_id) | `database/migrations/0014_phase13_schedule_calendar.sql:74` | id | 3 FKs, 0 Idx |
| `schedule_attachments` | 7 | Yes (org_id) | `database/migrations/0014_phase13_schedule_calendar.sql:98` | id | 4 FKs, 0 Idx |
| `schedule_reminders` | 11 | Yes (org_id) | `database/migrations/0014_phase13_schedule_calendar.sql:111` | id | 3 FKs, 0 Idx |
| `schedule_send_operations` | 10 | Yes (org_id) | `database/migrations/0014_phase13_schedule_calendar.sql:127` | id | 3 FKs, 0 Idx |
| `meeting_document_revisions` | 9 | Yes (org_id) | `database/migrations/0015_phase14_meetings_content_and_relations.sql:12` | id | 3 FKs, 1 Idx |
| `meeting_related_tasks` | 6 | Yes (org_id) | `database/migrations/0015_phase14_meetings_content_and_relations.sql:29` | id | 4 FKs, 1 Idx |
| `meeting_related_items` | 9 | Yes (org_id) | `database/migrations/0015_phase14_meetings_content_and_relations.sql:45` | id | 3 FKs, 0 Idx |
| `reminders` | 23 | Yes (org_id) | `database/migrations/0016_phase15_reminders_and_occurrences.sql:4` | id | 4 FKs, 2 Idx |
| `reminder_occurrences` | 14 | Yes (org_id) | `database/migrations/0016_phase15_reminders_and_occurrences.sql:41` | id | 4 FKs, 1 Idx |
| `board_sections` | 9 | Yes (org_id) | `database/migrations/0017_phase16_boards_sections_and_pins.sql:8` | id | 3 FKs, 1 Idx |
| `account_preferences` | 5 | Account/Global | `database/migrations/0019_phase19_profile_preferences_and_account_deletion.sql:4` | account_id | 1 FKs, 0 Idx |
| `board_canvas_items` | 26 | Yes (org_id) | `database/migrations/0020_milanote_visual_boards.sql:21` | id | 5 FKs, 3 Idx |
| `board_connectors` | 20 | Yes (org_id) | `database/migrations/0020_milanote_visual_boards.sql:84` | id | 4 FKs, 1 Idx |
| `board_shares` | 8 | Yes (org_id) | `database/migrations/0020_milanote_visual_boards.sql:110` | id | 4 FKs, 1 Idx |
| `board_comments` | 11 | Yes (org_id) | `database/migrations/0020_milanote_visual_boards.sql:125` | id | 5 FKs, 1 Idx |
| `board_templates` | 8 | Yes (org_id) | `database/migrations/0020_milanote_visual_boards.sql:142` | id | 2 FKs, 0 Idx |
| `chat_conversations` | 16 | Yes (org_id) | `database/migrations/0022_integrated_chat_and_layouts.sql:4` | id | 4 FKs, 4 Idx |
| `chat_members` | 13 | Yes (org_id) | `database/migrations/0022_integrated_chat_and_layouts.sql:36` | PRIMARY KEY (conversation_id, account_id) | 3 FKs, 1 Idx |
| `chat_messages` | 16 | Yes (org_id) | `database/migrations/0022_integrated_chat_and_layouts.sql:57` | id | 4 FKs, 3 Idx |
| `chat_reactions` | 4 | Account/Global | `database/migrations/0022_integrated_chat_and_layouts.sql:85` | PRIMARY KEY (message_id, account_id, emoji) | 2 FKs, 0 Idx |
| `chat_attachments` | 16 | Yes (org_id) | `database/migrations/0022_integrated_chat_and_layouts.sql:93` | id | 3 FKs, 3 Idx |
| `chat_org_settings` | 5 | Yes (org_id) | `database/migrations/0022_integrated_chat_and_layouts.sql:122` | org_id | 2 FKs, 0 Idx |
| `chat_account_settings` | 4 | Account/Global | `database/migrations/0022_integrated_chat_and_layouts.sql:130` | account_id | 1 FKs, 0 Idx |
| `user_layout_preferences` | 5 | Yes (org_id) | `database/migrations/0022_integrated_chat_and_layouts.sql:150` | PRIMARY KEY (account_id, org_id, layout_key) | 2 FKs, 0 Idx |

## SQLite Tables (18)
| Table Name | Engine | Source File |
|---|---|---|
| `local_schema_migrations` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:105` |
| `local_records` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:110` |
| `local_draft_revisions` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:123` |
| `local_sync_operations` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:134` |
| `local_offline_leases` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:153` |
| `local_quarantine` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:162` |
| `local_sync_cursors` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:173` |
| `local_project_access` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:181` |
| `local_hierarchy_sections` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:195` |
| `local_hierarchy_subsections` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:207` |
| `local_boards` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:220` |
| `local_board_placements` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:230` |
| `local_pins` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:247` |
| `local_conflicts` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:259` |
| `local_physical_operations` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:278` |
| `local_source_metadata` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:292` |
| `local_cloud_provider_tokens` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:304` |
| `native_project_pins` | Desktop SQLite | `apps/desktop/main/local-data/sqlite-store.ts:378` |

## Web IndexedDB Object Stores (5)
| Store Name | Engine | Source File |
|---|---|---|
| `local_records_v2` | Web IndexedDB | `apps/web/src/offline/indexedDbStore.ts` |
| `pending_ops_v2` | Web IndexedDB | `apps/web/src/offline/indexedDbStore.ts` |
| `sync_conflicts_v3` | Web IndexedDB | `apps/web/src/offline/indexedDbStore.ts` |
| `quarantine_v3` | Web IndexedDB | `apps/web/src/offline/indexedDbStore.ts` |
| `meta_v1` | Web IndexedDB | `apps/web/src/offline/indexedDbStore.ts` |
