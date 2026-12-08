# Electron Desktop Security & Process Architecture

Implements Technical Specification §40 (`T-DESK-01` closed: **Electron** selected).

## Process Isolation & Trust Boundaries

1. **Untrusted Sandboxed Renderer (`apps/desktop/renderer` -> `apps/web`):**
   - `nodeIntegration: false`
   - `contextIsolation: true`
   - `sandbox: true`
   - `webSecurity: true`
   - `allowRunningInsecureContent: false`
   - Strict CSP enforcing `default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`.
   - `will-navigate` and `setWindowOpenHandler` block untrusted navigations and popups.
2. **Restricted Preload (`apps/desktop/preload`):**
   - Exposes `window.creativeWorkDesktop` via `contextBridge.exposeInMainWorld`.
   - Zero exposure of `ipcRenderer`, Node modules, raw filesystem paths, `shell`, credential secrets, or generic `invoke(channel, ...)` helpers.
3. **Main Process Coordinator (`apps/desktop/main`):**
   - Validates every IPC caller frame origin, active authenticated session, active offline lease, Zod payload schema, and bound capability tokens (`selectionToken`, `preparedActionId`, `confirmationId`).
   - Serves bundled renderer dist via a path-contained `127.0.0.1` loopback HTTP handler in Electron so `webRequest.onHeadersReceived` injects real `Content-Security-Policy` headers (avoiding Chromium `file://` header bypass).
   - Coordinates the **single-writer device-local SQLite service** (`apps/desktop/main/local-data`). Explicitly refuses network/UNC/SMB paths (`\\\\host\\share`, `smb://`, `/Volumes/...`, mapped network volumes) for SQLite storage.
   - Wraps sensitive local payloads, drafts, pending operations, and quarantined items with authenticated `AES-256-GCM` encryption keyed by an OS-backed key provider interface (`SafeStorageKeyProvider`), supporting transactional per-account key rotation (`rekeyActiveAccount` + `rotateAccountDataKey` / `commitRotatedAccountDataKey`). Fails closed if secure key protection is unavailable (never silently downgrades to plaintext).
   - Enforces fail-closed `REC-01` quarantine retry/discard (`RETRY_QUARANTINED_OP`, `DISCARD_QUARANTINED_OP`) verifying `orgLifecycle === 'active'`, matching `activationGeneration`, and `'edit' | 'full'` Project access before resubmitting exact `op_id`.
4. **Bounded Utility Process (`apps/desktop/utility`):**
   - Runs directory enumeration, `fs.watch` + periodic reconciliation, OS inode/size/fingerprint identity extraction, metadata-only indexing (`AI-DATA-01`), and verified physical file operations outside both renderer and main event loops.
   - Enforces concurrency, entry-count, and file-size bounds, plus checkpointed restart recovery after crashes.
