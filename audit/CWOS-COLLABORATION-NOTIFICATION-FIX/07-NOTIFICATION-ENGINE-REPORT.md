# 07 — Notification Engine Report

Centralised `NotifyService` (`apps/api/src/modules/notifications/notify.module.ts`) enforces per-account in-app/email preferences, transactional `UNIQUE (org_id, recipient_membership_id, dedupe_key)` deduplication, and live access redaction in `NotificationDeliveryService`.
