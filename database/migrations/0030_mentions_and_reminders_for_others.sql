-- A reminder on a Task, Event or Meeting can be set for someone else who can open it. The owner is the person reminded.
ALTER TABLE task_reminders ADD COLUMN IF NOT EXISTS created_by_account_id uuid REFERENCES accounts(id);
ALTER TABLE schedule_reminders ADD COLUMN IF NOT EXISTS created_by_account_id uuid REFERENCES accounts(id);

-- Someone was named in the Agenda or the Minutes of a Meeting.
ALTER TABLE in_app_notifications DROP CONSTRAINT IF EXISTS in_app_notifications_category_check;
ALTER TABLE in_app_notifications ADD CONSTRAINT in_app_notifications_category_check CHECK (category IN (
  'member_offboarded', 'team_impact', 'ownership_governance', 'mandatory_security', 'billing_expiry',
  'task_activity', 'task_assignment', 'task_mention', 'task_reassignment_request', 'meeting_mention',
  'schedule_invitation', 'schedule_update', 'schedule_cancellation', 'reminder_due', 'project_access', 'chat_message'
));
