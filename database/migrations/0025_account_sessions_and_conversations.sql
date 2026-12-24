-- Active Sessions shows which app each session was opened from (UX §39.2).
ALTER TABLE auth_sessions ADD COLUMN client_label text NOT NULL DEFAULT '';

-- Ask and Search conversations belong to one account and follow it between devices (Product §21.6).
CREATE TABLE ask_conversations (
  id uuid PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  scope_key text NOT NULL CHECK (length(scope_key) BETWEEN 1 AND 200),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  turns jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ask_conversations_owner_idx ON ask_conversations (account_id, org_id, updated_at DESC);

-- Repeating Events and Meetings: every occurrence is its own record (Product §18.5), linked by series_id.
ALTER TABLE continuity_schedule_items ADD COLUMN IF NOT EXISTS series_extended_through date;
CREATE INDEX IF NOT EXISTS schedule_items_series_idx ON continuity_schedule_items (org_id, series_id, occurrence_date) WHERE series_id IS NOT NULL;
-- Items made before occurrences existed held only a rule. Each becomes the first occurrence, and the scheduler adds the rest.
UPDATE continuity_schedule_items
   SET series_id = id, occurrence_date = COALESCE(all_day_start_date, (starts_at AT TIME ZONE timezone)::date)
 WHERE recurrence_rule IS NOT NULL AND recurrence_rule->>'frequency' <> 'never' AND series_id IS NULL;

-- A Team member's own answer. It gives no participation of its own, so leaving the Team ends it.
ALTER TABLE continuity_schedule_participants ADD COLUMN IF NOT EXISTS via_team boolean NOT NULL DEFAULT false;

-- When an attached reminder was really delivered. Late delivery is shown as late.
ALTER TABLE schedule_reminders ADD COLUMN IF NOT EXISTS delivered_at timestamptz;
ALTER TABLE task_reminders ADD COLUMN IF NOT EXISTS delivered_at timestamptz;
CREATE INDEX IF NOT EXISTS schedule_reminders_due_idx ON schedule_reminders (remind_at) WHERE status = 'active' AND delivered_at IS NULL;
CREATE INDEX IF NOT EXISTS task_reminders_due_idx ON task_reminders (remind_at) WHERE status = 'active' AND delivered_at IS NULL;
CREATE INDEX IF NOT EXISTS reminder_occurrences_due_idx ON reminder_occurrences (scheduled_at) WHERE delivery_status = 'pending' AND dismissed_at IS NULL AND cancelled_at IS NULL;

ALTER TABLE in_app_notifications DROP CONSTRAINT IF EXISTS in_app_notifications_category_check;
ALTER TABLE in_app_notifications ADD CONSTRAINT in_app_notifications_category_check CHECK (category IN (
  'member_offboarded', 'team_impact', 'ownership_governance', 'mandatory_security', 'billing_expiry',
  'task_activity', 'task_assignment', 'task_mention', 'task_reassignment_request',
  'schedule_invitation', 'schedule_update', 'schedule_cancellation', 'reminder_due', 'project_access', 'chat_message'
));
