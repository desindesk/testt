# PostgreSQL Database Foundation (`database/`)

Implements Technical Specification §§20 and 33 as the authoritative database foundation for Phase 00.

## Migration Strategy

- Explicit SQL migrations in `database/migrations/` tracked by `schema_migrations` checksums.
- Forward-compatible expand/contract design supporting skewed desktop/mobile clients during rollout.
- Executed and verified in CI/local tests against PostgreSQL (via `pg` when `DATABASE_URL` is configured, and via embedded PostgreSQL 17 `@electric-sql/pglite` when running standalone tests without an external PostgreSQL daemon).

## Implemented Tables & Invariants (Phase 00)

### `0001_phase00_foundation.sql`
- **`accounts`**: Stable UUID `id`, `canonical_email citext NOT NULL UNIQUE`, `email_verified_at`, `account_status`. Never uses mutable email/name as primary record key.
- **`auth_identities`**: Explicit `(issuer, provider_subject)` uniqueness and `(account_id, issuer, provider_subject)` uniqueness. No implicit same-email joining.
- **`auth_sessions`**: Device-scoped session tracking with `reauthenticated_at` and `revoked_at` for fresh-auth and remote sign-out gates.
- **`organisations` & `memberships`**:
  - Composite key `UNIQUE (id, org_id)` on `memberships` enables strict same-tenant foreign keys across child tables.
  - Partial unique index `memberships_one_active_org_per_account ON memberships (account_id) WHERE state = 'active'` enforces at most one active Organisation per account.
  - `activation_generation bigint CHECK (activation_generation > 0)` invalidates stale grants, team links, and offline leases upon reactivation.
  - **Primary Owner Invariant Trigger (`enforce_primary_owner_invariant`)**: A `DEFERRABLE INITIALLY DEFERRED` constraint trigger verifying that every `active`, `restricted`, or `pending_deletion` Organisation references an `active` membership in that same `org_id` with `role = 'owner'`. Solves the gap noted in Tech Spec §33.2 where an FK alone cannot guarantee active owner status or same-org membership.
- **`project_sections`, `project_subsections`, `projects`**:
  - Composite `(id, org_id)` foreign keys prevent cross-tenant hierarchy references at the database layer.
- **`org_teams`, `team_memberships`, `project_direct_grants`, `project_linked_teams`, `project_team_members`, `project_groups`, `project_group_members`**:
  - `project_linked_teams.level` has a strict `CHECK (level IN ('view', 'edit'))` constraint enforcing that Teams can never be granted `full`.
  - `project_groups` carries zero permission columns or grant edges.

### `0002_phase00_sync_audit_outbox_sources.sql`
- **`project_notes` & `project_note_revisions`**: Minimal native collaborative record vertical slice for proving local save, versioned sync, and non-destructive conflict preservation.
- **`sync_operations`**: Idempotency ledger keyed by `UNIQUE (issuer_account_id, device_id, op_id)` storing `payload_digest` (SHA-256) and stored result payload.
- **`sync_change_log` & `sync_client_cursors`**: Monotonic `seq` partitioned by `org_id` and `owner_account_id` (supporting private streams and `redaction_directive` tombstones on revocation).
- **`offline_leases`**: Tracks `SEC-OFF-01` 14-day leases bound to `activation_generation` and `entitlement_expires_at`.
- **`audit_events` & `transactional_outbox`**: Targeted append-only provenance and durable worker job queue committed atomically inside aggregate transactions.
- **`storage_connections`, `physical_source_identities`, `source_inclusions`, `section_file_contexts`, `device_source_mappings`**: Three-layer File Connection Engine tables; `device_source_mappings` stores per-device path/fingerprint evidence and explicitly excludes NAS passwords/tokens.
- **`export_jobs`**: Scoped export job tracking with prepare/download authorisation boundaries.
- **Full-Text Search GIN Indexes**: `to_tsvector` indexes on `projects(name)` and `project_notes(title, content)` establishing the PostgreSQL structured + FTS starting architecture (`SEARCH-01`).

### `0006_phase03_sync_hierarchy_quarantine.sql` (Phase 03)
- **Shared Hierarchy & Project About**: Extends `project_sections` & `project_subsections` (`row_revision`, `updated_at`, `deleted_at`), extends `projects` with `about_content`, `about_revision`, `name_revision`, `hierarchy_revision`, `previous_section_id`, `previous_subsection_id`, and adds `project_about_revisions`.
- **Field-Level Task Merge**: Extends `continuity_task_records` with `description`, `due_date`, `priority`, `lifecycle`, and `field_revisions` (`jsonb`) enabling safe non-conflicting scalar merges (`evaluateTaskScalarFieldMerge`).
- **Recoverable Conflict Ledger (`sync_conflicts`)**: Stores open and resolved conflicts (`open`, `resolved_authoritative`, `resolved_local`, `resolved_merged`, `dismissed`) linking recoverable revisions (`project_note_revisions` / snapshots) without blind last-write-wins.
- **Board Placement & Pin Access Invalidations (`T-PERS-07`)**: Adds `board_placements` (`status IN ('active', 'unavailable')`, `unavailable_reason`) and `user_pins`, reconciled atomically by `PolicyService.reconcileAccessInvalidationInTx`.
- **90-Day Sync Ledger & Lease Signing**: Adds `expires_at` on `sync_operations`, `sync_stream_watermarks` (`earliest_valid_seq` for `412 CURSOR_REBOOTSTRAP_REQUIRED`), `sync_compacted_op_tombstones`, and `signature_key_id` + `signature` columns on `offline_leases`.
