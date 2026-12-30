# 13 — Defects & Fixes

1. Added `NotifyModule` to `BoardsPinsModule` and `NotifyService` to `VisualBoardsService`.
2. Added DB migration `0040_board_notification_categories.sql` for `board_share` and `board_comment`.
3. Added live Board-access redaction in `NotificationDeliveryService`.
4. Added 3s live notification polling + `window.focus` + automatic `syncWorkspaceState()` refresh in `apps/web/src/App.tsx`.
