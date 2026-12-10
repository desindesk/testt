-- Creative Work OS — Migration 0013: Phase 12 Tasks (Single Task Identity, Multi-Team Assignment, Comments, Following, Reminders, Reassignment Requests)
-- Authority: Product §§16, 20, 22-24; UX §§14.1, 20C, 24; Tech §§4.2, 5.3, 20-23, 25, 33-36, 38

-- 1. Extend existing continuity_task_records so Phase 02 offboarding, Phase 03 sync, Phase 05 policy,
--    and Phase 12 Tasks share one authoritative Task table.
ALTER TABLE continuity_task_records
  ADD COLUMN IF NOT EXISTS start_date date,
  ADD COLUMN IF NOT EXISTS trashed_at timestamptz,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_by_account_id uuid REFERENCES accounts(id),
  ADD COLUMN IF NOT EXISTS meeting_id uuid;

ALTER TABLE continuity_task_records
  DROP CONSTRAINT IF EXISTS continuity_task_records_priority_check;

ALTER TABLE continuity_task_records
  ADD CONSTRAINT continuity_task_records_priority_check
    CHECK (priority IN ('none', 'low', 'medium', 'high', 'normal', 'urgent'));

ALTER TABLE continuity_task_records
  DROP CONSTRAINT IF EXISTS continuity_task_records_date_order_check;

ALTER TABLE continuity_task_records
  ADD CONSTRAINT continuity_task_records_date_order_check
    CHECK (start_date IS NULL OR due_date IS NULL OR start_date <= due_date);

CREATE INDEX IF NOT EXISTS continuity_task_records_org_proj_idx
  ON continuity_task_records (org_id, project_id, lifecycle, status, due_date);

CREATE INDEX IF NOT EXISTS continuity_task_records_owner_idx
  ON continuity_task_records (org_id, owner_account_id, lifecycle);

-- 2. Multi-Team assignment join table (complements assigned_team_id on continuity_task_records)
CREATE TABLE IF NOT EXISTS continuity_task_team_assignees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  task_id uuid NOT NULL,
  team_id uuid NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  UNIQUE (task_id, team_id),
  FOREIGN KEY (task_id, org_id) REFERENCES continuity_task_records(id, org_id) ON DELETE CASCADE,
  FOREIGN KEY (team_id, org_id) REFERENCES org_teams(id, org_id)
);

CREATE INDEX IF NOT EXISTS continuity_task_team_assignees_team_idx
  ON continuity_task_team_assignees (org_id, team_id) WHERE is_active = true;

-- Backfill any existing assigned_team_id rows into continuity_task_team_assignees
INSERT INTO continuity_task_team_assignees (org_id, task_id, team_id, is_active)
SELECT org_id, id, assigned_team_id, true
  FROM continuity_task_records
 WHERE assigned_team_id IS NOT NULL
ON CONFLICT (task_id, team_id) DO NOTHING;

-- 3. Task Comments (chronological oldest -> newest, 1-level replies, @mentions, soft-delete preserving thread integrity)
CREATE TABLE IF NOT EXISTS task_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  task_id uuid NOT NULL,
  parent_comment_id uuid,
  author_account_id uuid NOT NULL REFERENCES accounts(id),
  author_membership_id uuid NOT NULL,
  body text NOT NULL CHECK (length(btrim(body)) > 0),
  mention_membership_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  mention_team_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (task_id, org_id) REFERENCES continuity_task_records(id, org_id) ON DELETE CASCADE,
  FOREIGN KEY (author_membership_id, org_id) REFERENCES memberships(id, org_id),
  FOREIGN KEY (parent_comment_id) REFERENCES task_comments(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS task_comments_task_idx
  ON task_comments (org_id, task_id, created_at ASC);

-- 4. Task Followers (explicit follow/unfollow preferences; unfollow suppresses general activity but not @mentions/assignment)
CREATE TABLE IF NOT EXISTS task_followers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  task_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  account_id uuid NOT NULL REFERENCES accounts(id),
  is_following boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (task_id, membership_id),
  FOREIGN KEY (task_id, org_id) REFERENCES continuity_task_records(id, org_id) ON DELETE CASCADE,
  FOREIGN KEY (membership_id, org_id) REFERENCES memberships(id, org_id)
);

-- 5. Contextual Task Reminders (fixed or relative to start_date/due_date; Dismiss only, no Snooze; stopped on Done/Cancelled/Trash)
CREATE TABLE IF NOT EXISTS task_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  task_id uuid NOT NULL,
  owner_account_id uuid NOT NULL REFERENCES accounts(id),
  reminder_kind text NOT NULL CHECK (reminder_kind IN ('fixed', 'relative')),
  remind_at timestamptz,
  relative_field text CHECK (relative_field IN ('start_date', 'due_date')),
  relative_offset_minutes integer,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'dismissed', 'stopped')),
  dismissed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (task_id, org_id) REFERENCES continuity_task_records(id, org_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS task_reminders_task_idx
  ON task_reminders (org_id, task_id, status);

-- 6. Reassignment Requests (for Assigned View users without granting reassignment authority)
CREATE TABLE IF NOT EXISTS task_reassignment_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  task_id uuid NOT NULL,
  requester_membership_id uuid NOT NULL,
  requester_account_id uuid NOT NULL REFERENCES accounts(id),
  note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (task_id, org_id) REFERENCES continuity_task_records(id, org_id) ON DELETE CASCADE,
  FOREIGN KEY (requester_membership_id, org_id) REFERENCES memberships(id, org_id)
);

-- 7. Extend in_app_notifications category check for Task notifications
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
        'task_reassignment_request'
      )
    );
