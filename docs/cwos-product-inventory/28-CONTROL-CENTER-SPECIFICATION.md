# 28 — CWOS Control Center Specification & Audit

- **Source File:** `packages/ui/src/control-center/ControlCenterWorkspace.tsx` (193 lines)
- **Mounted App:** **NONE** (exported from `@cwos/ui` and tested in `wp05-to-wp10-platform-engines.test.tsx`, not mounted in `apps/web` or a standalone `apps/control-center`).
- **Implemented Controls:** Ant Design `Layout` + `Menu`, 10 internal `ControlCenterRole` types, client-side MFA gate (`mfaVerified`), role restriction map for `read_only_auditor`, `customer_support`, and `finance_billing`, and persistent Customer Privacy Boundary alert.
- **Backend Admin APIs:** **ZERO** (no admin controllers, no admin auth guard, no operational telemetry queries).

## All 21 Control Center Modules
| Key | Module Label | Current UI Content | Implementation Status |
|---|---|---|---|
| `overview` | Overview (Founder KPIs) | 4 Statistic cards (default 'Unavailable' when null) | `UI ONLY (Props Only)` |
| `organisations` | Organisations | Empty placeholder | `PLACEHOLDER` |
| `users` | Users and Accounts | Empty placeholder | `PLACEHOLDER` |
| `devices` | Devices | Empty placeholder | `PLACEHOLDER` |
| `subscriptions` | Subscriptions | Empty placeholder | `PLACEHOLDER` |
| `billing` | Billing and Payments | Empty placeholder | `PLACEHOLDER` |
| `ai_credits` | AI Credits | Empty placeholder | `PLACEHOLDER` |
| `ai_models` | AI Models | Empty placeholder | `PLACEHOLDER` |
| `releases` | Product Releases | Empty placeholder | `PLACEHOLDER` |
| `remote_config` | Remote Configuration | Empty placeholder | `PLACEHOLDER` |
| `feature_flags` | Feature Management | Empty placeholder | `PLACEHOLDER` |
| `analytics` | Product Analytics | Empty placeholder | `PLACEHOLDER` |
| `infrastructure` | Infrastructure | Empty placeholder | `PLACEHOLDER` |
| `security` | Security | Empty placeholder | `PLACEHOLDER` |
| `support` | Customer Support | Empty placeholder | `PLACEHOLDER` |
| `incidents` | Incidents | Empty placeholder | `PLACEHOLDER` |
| `announcements` | Announcements | Empty placeholder | `PLACEHOLDER` |
| `backup_recovery` | Backup and Recovery | Empty placeholder | `PLACEHOLDER` |
| `audit_logs` | Audit Logs | Empty placeholder | `PLACEHOLDER` |
| `platform_settings` | Platform Settings | Empty placeholder | `PLACEHOLDER` |
| `internal_staff` | Internal Staff and Permissions | Empty placeholder | `PLACEHOLDER` |
