# 02 — Root Cause Analysis

1. **Missing Board Notification Emission:** `VisualBoardsService` (`apps/api/src/modules/boards-pins/visual-boards.service.ts`) did not inject `NotifyService`, so `upsertShare` and `createComment` produced zero in-app notifications.
2. **Missing DB Notification Categories:** `in_app_notifications_category_check` lacked `board_share` and `board_comment` (fixed in migration `0040_board_notification_categories.sql`).
3. **Missing Board Revocation Redaction:** `NotificationDeliveryService.listPersonalNotifications` only checked `project_id` and did not check live Board access for `target_kind = 'board'`.
4. **Missing Live Notification Polling & Auto-Refresh:** `apps/web/src/App.tsx` fetched `listConsolidatedNotifications()` only once on mount with no interval polling or automatic workspace refresh when new notifications arrived.
