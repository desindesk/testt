# Versioned Sync, Offline Lease & Quarantine Contract

Implements Technical Specification §§35–36, `SYNC-01`, and `SEC-OFF-01`.

## Local Atomic Persistence & Operation States

1. Every local edit commits atomically inside a single SQLite transaction:
   - Local materialised record row
   - Draft / content revision (for Notes / long-form content)
   - Immutable pending operation in `local_sync_operations` with `op_id`, `payload_digest`, and `depends_on`
2. UI reports **Saved locally** only after the SQLite transaction commits.
3. Durable operation states:
   `pending_local` | `sending` | `server_accepted` | `conflict` | `held_restricted` | `held_revoked` | `auth_expired` | `retryable_failure` | `permanent_validation_failure`.
4. Crash recovery during `sending` retries using the **exact same `op_id`**, never minting a duplicate create operation.

## Server Admission & Conflict Preservation

- `POST /v1/sync/push` evaluates operations in dependency order inside serialised transactions (8-step admission in `apps/api/src/modules/sync/sync.module.ts`):
  - Authenticates session, `device_id`, `org_id`, optional bound `lease_id` (`LEASE_STALE_GENERATION`), and current `activation_generation` (`ACTIVATION_GENERATION_MISMATCH`).
  - Validates canonical `payloadDigest` and rejects `ONLINE_ONLY_SYNC_OPERATIONS` (`grant_project_access`, `revoke_project_access`, `link_org_team`, `unlink_org_team`, `change_member_role`, ownership/billing/export/delete mutations) fail-closed with `ONLINE_ONLY_OPERATION_FORBIDDEN`.
  - Enforces current Policy Engine rights and Organisation lifecycle (`restricted` / `pending_deletion` reject normal shared writes as `held_restricted` / `held_revoked`).
  - Checks `sync_operations` idempotency ledger & `sync_compacted_op_tombstones` (90-day ledger retention with compacted tombstone guard):
    - Same `(issuer_account_id, device_id, op_id)` + identical `payload_digest` -> revalidates current Project access, then returns stored result (`ACCESS_REVOKED_SINCE_EXECUTION` if revoked).
    - Same `op_id` + different `payload_digest` -> rejects tampered reuse (`permanent_validation_failure`).
  - Checks `base_revision` & field-level versions:
    - Simple Tasks evaluate scalar fields independently (`title`, `description`, `status`, `dueDate`, `priority`) via `evaluateTaskScalarFieldMerge` so non-overlapping fields merge cleanly while same-field races emit `conflict`.
    - Notes, Project Name/About, Hierarchy moves, and Boards create explicit recoverable entries in `sync_conflicts` + `project_note_revisions` / snapshots resolved explicitly via `POST /v1/sync/conflicts/:conflictId/resolve` (`keep_authoritative`, `apply_local`, `apply_merged`).
- `GET /v1/sync/pull` delivers permitted deltas, tombstones, and **redaction directives** (`reconcileAccessInvalidationInTx` deletes `user_pins` and marks `board_placements` `'unavailable'`, restored without recreating deleted Pins if Project access is re-granted); expired cursors behind `sync_stream_watermarks.earliest_valid_seq` fail cleanly with HTTP `412 CURSOR_REBOOTSTRAP_REQUIRED` so clients automatically rebootstrap while preserving local pending ops.

## `SEC-OFF-01` Offline Lease, Access Cache & Client Stores

- Four independent checks: (1) Online server session, (2) HMAC-SHA256 signed 14-day offline workspace lease capped at `entitlement_expires_at` (`signOfflineLeaseBody` / `verifyOfflineLeaseSignature`), (3) Fail-closed object visibility & known revocation (`local_project_access` cache + provisional creator `full` on offline `project_create` in `apps/desktop/main/local-data/sqlite-store.ts`), (4) Storage-provider OS ACL probe (`FileOperationsBroker.authorizeConnectSource` / `authorizeAndVerifyOpen` in `apps/desktop/main/operations/file-operations-broker.ts`).
- Desktop SQLite (`node:sqlite` + DPAPI `safeStorage` `AES-256-GCM`) supports schema upgrades (`0001_local_init` -> `0002_local_access_cache` -> `0003_phase03_materialisation`), atomic key rotation (`rekeyActiveAccount`), `401 auth_expired` pause/recovery (`recoverAuthExpiredOps`), monotonic causal ordering, and loopback HTTP renderer serving for Electron `webRequest.onHeadersReceived` CSP enforcement.
- Browser IndexedDB (`apps/web/src/offline/indexedDbStore.ts`, `cwos_browser_offline_v1` `DB_VERSION = 3`) provides scoped atomic storage (`local_records_v2`, monotonic `pending_ops_v2`, `sync_conflicts_v3`, `quarantine_v3`, `sync_meta_v3`), reconnect sync, mobile `390x844` responsive support + eviction disclosure (`MOB-02`), and sign-out wipe; Mobile (`apps/mobile/src/persistence/mobile-sqlite-adapter.ts`) mirrors the desktop SQLite state machine (`MobileOfflinePersistenceService`).
- Sign-out, account switch, lease expiry, or known revocation locks cached shared records immediately and preserves unsynchronised rejected edits in **account-isolated encrypted quarantine**.
- **Supervised `REC-01` Quarantine Recovery & Discard**: `retryQuarantinedOpIfPermitted` (Desktop SQLite + IPC, Browser IndexedDB + `held-quarantine-notice` UI, and Mobile SQLite) re-enqueues held edits with the original `op_id` **only** when live org lifecycle is `'active'`, `activationGeneration` matches, and Project access is `'edit'` or `'full'`, failing closed otherwise; `discardQuarantinedOp` explicitly clears unrecoverable entries without granting unrestricted export of revoked shared drafts (Product policy gate `REC-01`).
