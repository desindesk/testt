# 27 — Billing & Entitlements Specification

- **Trial:** 30-day full Organisation trial without card (`OrganisationsService`), automated expiry reminder schedule `[14, 7, 3, 1, 0]` days (`OwnerExpiryReminderModal.tsx`).
- **Self-Service Seat Bands (`PROD-BILL-50`):** `1`, `up to 5`, `up to 10`, `up to 20`, `21–50` active Members; `51+` routes to `Contact us`. Pending invitations and Former Members do not consume seats.
- **Restricted Mode:** Immediate read-only enforcement on trial/subscription expiry without grace period (`PolicyService` + `SYS-ERR-001`).
- **Stripe Integration:** `StripeBillingAdapter` enforces HMAC-SHA256 `Stripe-Signature`, 300s replay window, Express `rawBody: true`, and idempotent `billing_events` deduplication (`tests/integration/adapter-protocols.test.ts`).
- **Open Commercial Gate (`BILL-01`):** Live Stripe product IDs, webhook secrets, and production pricing tiers are not yet configured.
