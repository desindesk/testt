# Ant Design 6.7.4 Migration & Governance Report

## Resolved Dependencies
- `antd`: **6.7.4** (exact pin in root `package.json`, `packages/ui/package.json`, and verified in `node_modules/antd/package.json`)
- `@ant-design/icons`: **6.3.4** (exact pin)

## Permanent Governance Established
- Created [DESIGN-SYSTEM-RULES.md](DESIGN-SYSTEM-RULES.md) with all 18 permanent rules.
- Created `.agent/rules/design-system-antd-6.7.4.md` persistent Antigravity project rule.
- Updated `AGENTS.md` to declare official Ant Design 6.7.4 (`antd@6.7.4`) as the sole permanent design system.
- Strengthened automated CI/unit enforcement in `tests/unit/design-system.test.tsx` to verify exact `antd@6.7.4` pinning, zero competing UI/icon libraries, zero hardcoded `#hex`/`rgba()` literals in `tokens.css`, single `ConfigProvider`/`DesignSystemProvider`, and presence of governance docs.

## Verification
- `npm.cmd run typecheck`: **PASS** (0 TypeScript errors across all workspaces)
- `npx.cmd vitest run tests/unit/design-system.test.tsx ...`: **PASS** (5 files, 25/25 tests passed)
- `npm.cmd run build --workspace=apps/web`: **PASS** (Vite 8.4.1 built in 2.76s)
