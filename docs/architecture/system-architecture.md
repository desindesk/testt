# System Architecture — Phase 00 Foundation

Creative Work OS is a **hybrid local-first studio workspace with central cloud coordination**.

## System Context

```text
  [Desktop: Electron (apps/desktop)]     [Web: Vite/React (apps/web)]     [Mobile: Capacitor (apps/mobile)]
   - Sandboxed React Renderer             - Shared @cwos/ui                - Shared @cwos/ui
   - Narrow contextBridge Preload         - IndexedDB Offline Cache        - Native SQLite Adapter
   - Main Process Coordinator             - Platform Capability Guard      - Mobile Lifecycle Hooks
   - Single-Writer Encrypted SQLite
   - Bounded Utility Worker (NAS/FS)
                  \                                  |                                 /
                   \_______________ Typed /v1 REST + Versioned Sync __________________/
                                                     |
                                  [NestJS Modular Monolith (apps/api)]
                                   16 Explicit Domain Module Boundaries
                                   Central Transaction-Aware Policy Engine
                                                     |
                                   [PostgreSQL Cloud Store (database/)]
                                   Authoritative Shared Records & Grants
                                   Sync Ledger, Audit, Transactional Outbox
                                                     |
                                 [Background Worker Process (apps/worker)]
                                  Polls Transactional Outbox Idempotently
                                  Re-checks Permissions Before Execution
```

## Core Architectural Invariants Enforced in Phase 00

1. **Authoritative Split:** PostgreSQL owns accepted native records, governance invariants, grants, sync revisions, and outbox intents. Customer storage (Local disk, SMB/NAS, Google Drive, OneDrive, Dropbox) remains the sole physical file/directory hierarchy.
2. **Modular Monolith + Separate Worker:** `apps/api` and `apps/worker` deploy as separate processes sharing `@cwos/domain`, `@cwos/api-contracts`, `@cwos/sync-contracts`, and PostgreSQL transactional primitives. Zero premature microservices.
3. **Single Source of Truth Across Views:** Shared `@cwos/domain` encapsulates record models, permission precedence, sync state transitions, and billing band logic without duplicating business rules across `web`, `desktop`, and `mobile`.
4. **Honest Observability:** Local persistence (`Saved locally` after SQLite/IndexedDB commit) is strictly separate from server acceptance (`server_accepted` after `POST /v1/sync/push` acknowledgement).
5. **Fail-Closed Security:** Deny by default across API routes, sync admission, Electron IPC handlers, export prepare/download checks, and background worker jobs.
