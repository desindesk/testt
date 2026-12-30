# 04 — Boards Collaboration Audit

Wired `NotifyService` into `VisualBoardsService.upsertShare` (`board_share`) and `createComment` (`board_comment`), added live revocation redaction in `NotificationDeliveryService`, and verified with `visual-boards-api.test.ts` (3/3 PASS) and `collaboration-notifications-e2e.test.ts` (PASS).
