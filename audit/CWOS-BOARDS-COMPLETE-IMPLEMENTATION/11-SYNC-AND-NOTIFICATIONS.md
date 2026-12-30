# 11 — Sync and Notifications

`board_share` and `board_comment` notifications emitted via `NotifyService` (`0040_board_notification_categories.sql`), live 3s UI polling + `window.focus` auto-sync, and live Board revocation redaction in `NotificationDeliveryService`.