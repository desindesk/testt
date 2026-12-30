-- Collaboration & Notification Fix: add board_share and board_comment categories to in_app_notifications.
ALTER TABLE in_app_notifications DROP CONSTRAINT IF EXISTS in_app_notifications_category_check;
ALTER TABLE in_app_notifications ADD CONSTRAINT in_app_notifications_category_check CHECK (category IN (
  'member_offboarded', 'team_impact', 'ownership_governance', 'mandatory_security', 'billing_expiry',
  'task_activity', 'task_assignment', 'task_mention', 'task_reassignment_request', 'meeting_mention',
  'schedule_invitation', 'schedule_update', 'schedule_cancellation', 'reminder_due', 'project_access',
  'chat_message', 'board_share', 'board_comment'
));
