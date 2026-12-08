# Mobile & Browser Persistence Validation Plan (`MOBILE-01`)

Implements Technical Specification §§2, 14, 15.1, 32, 36.2, and Phase 00 Completion Criterion 12.

## Architectural Direction

- **Shared React UI & Domain Contracts:** Both `apps/web` (responsive mobile & desktop web) and `apps/mobile` (React + Capacitor shell) consume `@cwos/ui`, `@cwos/domain`, `@cwos/api-contracts`, and `@cwos/sync-contracts`.
- **Browser Offline (`apps/web`):** Uses IndexedDB (`IndexedDbOfflineStore`) with explicit storage quota/persistence inspection (`navigator.storage.estimate()`, `navigator.storage.persisted()`), atomic multi-store transaction commits (`records` + `pending_ops` in a single IDB readwrite tx), and explicit private/eviction disclosure.
- **Installed Mobile (`apps/mobile`):** Targets React + Capacitor with **native SQLite** (`NativeSqlitePersistenceAdapter` contract targeting `@capacitor-community/sqlite`) because browser IndexedDB eviction and Safari/iOS storage limits cannot guarantee long-form offline durability.

## Phase 00 Proof Work Implemented

1. `apps/web/src/offline/indexedDbStore.ts`:
   - Real IndexedDB transaction store supporting atomic draft + pending operation commits, session lock/wipe on sign-out, quota probing, and graceful fallback diagnostics when IndexedDB is blocked (e.g., private browsing).
2. `apps/mobile/`:
   - Capacitor configuration (`capacitor.config.ts`) and typed `NativeSqlitePersistenceAdapter` enforcing the identical atomic transaction, `op_id` outbox, account isolation, and quarantine boundaries as `apps/desktop`.
3. `tests/e2e/web-shell.spec.ts`:
   - Automated Playwright verification of IndexedDB draft persistence across page reload and lock/clear on sign-out in headless Chromium.

## Validation Gates Before Claiming Mobile/Browser Parity (`MOBILE-01`)

1. **Safari / iOS WebKit & Chrome Android Eviction Drill:** Test 7-day inactivity eviction, storage pressure, and private-mode refusal (`MOB-02`).
2. **Capacitor iOS/Android Suspend/Resume Drill:** Kill/background app mid-sync (`sending` state) and verify `op_id` idempotent resume without duplicate records (`MOB-01`).
3. **OS Keystore / Biometric Key Binding:** Validate native iOS Keychain / Android Keystore key wrapping for local mobile SQLite encryption (`OPS-01`).
4. **Offline Parity Gate:** Do **not** claim browser or mobile offline parity until all `MOB-01` and `MOB-02` physical device tests pass in CI/device labs.
