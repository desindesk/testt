# Creative Work OS — Hybrid Local-First Studio Workspace Platform (Phase 00–02)

Hybrid local-first workspace for creative studios, synchronized across the studio.

## Authority Hierarchy

1. [Product Specification (v5)](./doc/Creative-Work-OS-Product-Spec-2026-11-17-v5.md)
2. [UX Specification (v5)](./doc/Creative-Work-OS-UX-Spec-2026-11-17-v5.md)
3. [Master Technical / Build Specification (Draft v4, Electron)](./doc/Creative-Work-OS-Master-Technical-Build-Spec-2026-11-17-Draft-v4-Electron.md)

Authoritative files in `doc/` are unmodified. All architectural decisions, open validation gates, and requirement traceability are documented in `docs/`.

## Monorepo Layout

- `packages/domain` — Framework-neutral domain entities, Policy Engine, Phase 02 People/Teams/Governance policies, `SEC-OFF-01` offline lease, File Connection Engine & Billing evaluators
- `packages/api-contracts` — Typed `/v1` REST/JSON DTOs and Zod validation schemas
- `packages/sync-contracts` — Versioned incremental sync contracts, operation states, canonical digests
- `packages/desktop-contracts` — Narrow allowlisted Electron `contextBridge` API schemas
- `packages/ui` — Shared React design tokens, accessible components, Pre-Home authentication views, Home/Project shells & People/Teams UI
- `database/` — Tenant-safe PostgreSQL migrations (`0001`–`0005`), migration runner (`pg` + embedded PGlite 17), and non-production test fixtures
- `apps/api` — NestJS modular monolith backend (`/v1`) with transaction-aware Policy Engine, Auth0/OIDC verification, People/Teams, Ownership Governance & Continuity Reconciliation
- `apps/worker` — Separate background worker process polling PostgreSQL transactional outbox with Resend, Postmark & HTTP Webhook email adapters
- `apps/web` — Vite + React + TypeScript web application with IndexedDB offline persistence
- `apps/desktop` — Secure Electron shell (sandboxed renderer, restricted `contextBridge` preload, single-writer AES-256-GCM + OS DPAPI/Keychain `LocalSqliteStore`, bounded utility worker)
- `apps/mobile` — React + Capacitor mobile shell with system-browser PKCE S256 auth, custom-scheme deep links, and encrypted native SQLite adapter
- `scripts/doctor.ts` & `compose.yaml` — Runtime configuration preflight (`AUTH-01`, `EMAIL-VENDOR-01`, `OPS-01`, `SQLITE-BINDING`) and local PostgreSQL 17 Docker service
- `tests/` — Unit, integration/concurrency, security, Electron/File-Engine native, and Playwright E2E test suites

## Common Commands

```bash
npm run doctor         # Preflight env, Auth0 audience check, SQLite crypto probe & PostgreSQL migration check
npm run lint
npm run typecheck
npm run build
npm run test:sandbox   # All sandbox-safe unit, integration, security & file-engine tests
npm run test:native    # Includes real Electron shell & DPAPI safeStorage test (requires GUI/Chromium allowance)
npm run test:e2e       # Playwright Chromium browser E2E suite (requires local loopback TCP bind)
```

To run against local PostgreSQL 17 via Docker:

```bash
docker compose up -d postgres
DATABASE_URL=postgres://postgres:postgres@localhost:5432/creative_work_os npm run doctor
```
"# testt" 
"# testt" 
