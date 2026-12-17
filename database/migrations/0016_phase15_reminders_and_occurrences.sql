-- Creative Work OS — Migration 0016: Phase 15 Reminders, Recurrence, Occurrences & Idempotent Dispatch
-- Authority: Product §§17.8, 20.1-20.2, 22-24; UX §§24.6, 25.8, 25.13, 40, 42; Tech §§9, 20, 25.2, 25.4, 28

CREATE TABLE IF NOT EXISTS reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  owner_account_id uuid NOT NULL REFERENCES accounts(id),
  owner_membership_id uuid NOT NULL,
  source_kind text NOT NULL DEFAULT 'standalone'
    CHECK (source_kind IN ('standalone', 'task', 'event', 'meeting', 'project')),
  source_id uuid,
  project_id uuid,
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  timing_kind text NOT NULL DEFAULT 'fixed' CHECK (timing_kind IN ('fixed', 'relative')),
  scheduled_at timestamptz,
  local_date date,
  local_time text CHECK (local_time IS NULL OR local_time ~ '^\d{2}:\d{2}$'),
  timezone text NOT NULL DEFAULT 'UTC',
  dst_resolution text NOT NULL DEFAULT 'shift_forward'
    CHECK (dst_resolution IN ('shift_forward', 'earlier', 'later')),
  relative_field text CHECK (relative_field IN ('start_date', 'due_date', 'starts_at')),
  relative_offset_minutes integer,
  recurrence_rule jsonb,
  recipient_membership_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  recipient_team_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  lifecycle text NOT NULL DEFAULT 'active'
    CHECK (lifecycle IN ('active', 'paused', 'cancelled', 'deleted')),
  row_revision bigint NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (owner_membership_id, org_id) REFERENCES memberships(id, org_id),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id)
);

CREATE INDEX IF NOT EXISTS reminders_org_owner_idx
  ON reminders (org_id, owner_account_id, lifecycle, scheduled_at);

CREATE INDEX IF NOT EXISTS reminders_source_idx
  ON reminders (org_id, source_kind, source_id) WHERE lifecycle = 'active';

CREATE TABLE IF NOT EXISTS reminder_occurrences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  reminder_id uuid NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
  occurrence_key text NOT NULL,
  scheduled_at timestamptz NOT NULL,
  recipient_membership_id uuid NOT NULL,
  recipient_account_id uuid NOT NULL REFERENCES accounts(id),
  dismissed_at timestamptz,
  cancelled_at timestamptz,
  delivery_status text NOT NULL DEFAULT 'pending'
    CHECK (delivery_status IN ('pending', 'queued', 'delivered', 'delivered_late', 'failed', 'suppressed')),
  delivered_at timestamptz,
  dedupe_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reminder_id, occurrence_key, recipient_membership_id),
  FOREIGN KEY (recipient_membership_id, org_id) REFERENCES memberships(id, org_id)
);

CREATE INDEX IF NOT EXISTS reminder_occurrences_recipient_idx
  ON reminder_occurrences (org_id, recipient_membership_id, scheduled_at);

ALTER TABLE in_app_notifications
  DROP CONSTRAINT IF EXISTS in_app_notifications_category_check;

ALTER TABLE in_app_notifications
  ADD CONSTRAINT in_app_notifications_category_check
    CHECK (
      category IN (
        'member_offboarded',
        'team_impact',
        'ownership_governance',
        'mandatory_security',
        'task_activity',
        'task_assignment',
        'task_mention',
        'task_reassignment_request',
        'schedule_invitation',
        'schedule_update',
        'schedule_cancellation',
        'reminder_due'
      )
    );
