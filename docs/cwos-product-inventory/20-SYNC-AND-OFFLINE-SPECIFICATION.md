# 20 — Synchronisation & Offline Specification

## Sync Engine Architecture (`ENG-05`)
- **Authoritative Server:** `apps/api/src/modules/sync/sync.module.ts` + `packages/sync-contracts/src/index.ts`.
- **8-Step Server Admission:** Authentication -> Active Org & Generation check -> Online-Only rejection -> Idempotent `op_id` ledger deduplication -> Causal dependency ordering -> Policy & Project ACL check -> `row_revision` optimistic concurrency & Task scalar field merge (`SYNC-01`) -> Commit + scoped cursor emit.
- **Conflict Handling (`SYNC-02`):** Non-mergeable collisions (Notes, About, Hierarchy, Task conflicting field) are preserved in `sync_conflicts` and surfaced in `DLG-SYNC-001` (never blind last-write-wins).
- **Cursor Compaction:** 90-day tombstones; stale cursors receive `412 CURSOR_REBOOTSTRAP_REQUIRED`.
- **Revocation & Redaction (`T-PERS-07`, `SYNC-10`):** Revoking Project access permanently deletes `user_pins`, marks `board_placements` unavailable with an `account_private` redaction delta, and moves unsynced local drafts into account-isolated encrypted quarantine (`REC-01`).

## Offline Persistence & Security (`ENG-04`, `SEC-OFF-01`)
- **Offline Lease:** HMAC-SHA256 server-signed lease capped at `min(14 days, entitlementExpiresAt)` with monotonic clock rollback detection (`packages/domain/src/offline/lease.ts`).
- **Desktop:** `node:sqlite` encrypted with `AES-256-GCM` + OS DPAPI/Keychain `safeStorage` (`apps/desktop/main/local-data/sqlite-store.ts`), multi-account isolated, UNC/SMB DB paths rejected, atomic key rotation (`rekeyActiveAccount`).
- **Web:** Browser IndexedDB `DB_VERSION=3` (`apps/web/src/offline/indexedDbStore.ts`) with eviction disclosure (`MOB-02`).
- **Mobile:** `MobileOfflinePersistenceService` TypeScript adapter (`apps/mobile/src/persistence/mobile-sqlite-adapter.ts`); native Android/iOS hardware runtime unverified.
