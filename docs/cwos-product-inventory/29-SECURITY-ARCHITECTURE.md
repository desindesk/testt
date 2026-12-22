# 29 — Security Architecture Inventory

| Security Mechanism | Implementation Location | Status | Verification Evidence |
|---|---|---|---|
| OIDC RS256 JWKS & Opaque Sessions | `apps/api/src/modules/identity/`, `auth-context.guard.ts` | COMPLETE (Local) / GATE `AUTH-01` (Live) | `phase01-auth-identity-prehome.test.ts` (PASS) |
| Zero Silent Same-Email Auto-Linking | `apps/api/src/modules/identity/identity.service.ts` | COMPLETE | `phase01-auth-identity-prehome.test.ts` (PASS) |
| Fail-Closed Multi-Tenant & Project Policy Engine | `apps/api/src/modules/policy/`, `packages/domain/src/policy/` | COMPLETE | `domain-policy-and-billing.test.ts`, `identity-and-governance.test.ts` (PASS) |
| Private Record Isolation (Boards, AI, Reminders, Direct/Group Chat) | API modules + Policy Engine | COMPLETE | `phase16-boards-pins-api.test.ts`, `phase15-reminders-api.test.ts` (PASS) |
| Electron Sandbox, Context Isolation, CSP & Origin-Validated IPC | `apps/desktop/main/index.ts`, `ipc-broker.ts`, `preload/index.ts` | COMPLETE | `ipc-and-renderer-security.test.ts` (5/5 PASS) |
| Desktop DPAPI `safeStorage` + AES-256-GCM Encrypted SQLite | `apps/desktop/main/local-data/sqlite-store.ts`, `key-provider.ts` | COMPLETE (Win) / GATE (macOS/Linux) | `phase03-offline-security-and-sqlite.test.ts` (PASS); `electron-shell.test.ts` blocked in sandbox |
| HMAC-SHA256 14-Day Offline Lease & Monotonic Clock Check | `packages/domain/src/offline/lease.ts` | COMPLETE | `offline-lease-and-quarantine.test.ts` (PASS) |
| Path Traversal, Symlink Escape & Pre-Execution Revalidation | `apps/desktop/main/operations/file-operations-broker.ts`, `sources.module.ts` | COMPLETE | `phase09-documents-permission-and-fs.test.ts`, `storage-first-local-disk.test.ts` (PASS) |
| Prompt Injection Escaping (`<untrusted_source_evidence>`) & NAS Consent | `apps/api/src/modules/search-ai/` | COMPLETE | `adapter-protocols.test.ts` (PASS) |
| Stripe Webhook HMAC-SHA256 & Replay Guard | `apps/api/src/modules/billing/` | COMPLETE | `adapter-protocols.test.ts` (PASS) |
| Desktop Code Signing (EV / Apple Developer ID) & Signed Updater | `apps/desktop/packaging/` | MISSING (`GAP-008`) | Unsigned builds only |
| AI Credit Tamper Resistance (End-to-End) | Domain only (`GAP-005`) | PARTIAL | Domain unit test only; API unmetered |
| Control Center Administrative MFA & Audit Logs | UI prop only (`GAP-006`) | UI ONLY | No backend admin enforcement |
