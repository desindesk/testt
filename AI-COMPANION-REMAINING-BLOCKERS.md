# AI Companion — Remaining Blockers
1. Pre-existing TS1117 duplicate property errors on `feature/antd-6-7-2-full-migration` in `packages/ui/src/contacts/ContactsWorkspace.tsx(683,196)` and `packages/ui/src/shell/NonHomeShell.tsx(327,218)` (outside scope).
2. Live browser screenshots, screen recordings, Electron desktop runtime, and native mobile runtime checks are **NOT RUN** in this automated pass; both web (`http://localhost:5173/`) and API (`http://localhost:3001/v1`) servers are running locally for immediate manual verification.
