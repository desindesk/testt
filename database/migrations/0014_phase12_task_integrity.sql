-- Creative Work OS — Migration 0014: Phase 12 Task integrity
-- Authority: Product §§6.1.2, 16, 20.2; Tech §§21.1, 25.2, 35.4, 35.5

-- 1. Accepted Priority vocabulary only: No Priority, Low, Medium, High.
UPDATE continuity_task_records SET priority = 'none' WHERE priority = 'normal';
UPDATE continuity_task_records SET priority = 'high' WHERE priority = 'urgent';
ALTER TABLE continuity_task_records ALTER COLUMN priority SET DEFAULT 'none';
ALTER TABLE continuity_task_records DROP CONSTRAINT IF EXISTS continuity_task_records_priority_check;
ALTER TABLE continuity_task_records
  ADD CONSTRAINT continuity_task_records_priority_check CHECK (priority IN ('none', 'low', 'medium', 'high'));

-- 2. Start participates in field-level merge like the other scalar fields.
UPDATE continuity_task_records
   SET field_revisions = field_revisions || '{"startDate":1}'::jsonb
 WHERE NOT (field_revisions ? 'startDate');
ALTER TABLE continuity_task_records
  ALTER COLUMN field_revisions
  SET DEFAULT '{"title":1,"description":1,"status":1,"startDate":1,"dueDate":1,"priority":1}'::jsonb;

-- 3. Creation idempotency is a database guarantee, not an audit-log lookup.
ALTER TABLE continuity_task_records ADD COLUMN IF NOT EXISTS creation_key text;
CREATE UNIQUE INDEX IF NOT EXISTS continuity_task_records_creation_key_idx
  ON continuity_task_records (org_id, owner_account_id, creation_key)
  WHERE creation_key IS NOT NULL;

-- 4. Archiving a Team ends its Task assignments for good. The reason keeps the Team's name readable
--    on finished Tasks without leaving a live row that Team restore could revive.
ALTER TABLE continuity_task_team_assignees ADD COLUMN IF NOT EXISTS removal_reason text;
UPDATE continuity_task_team_assignees tta
   SET is_active = false, removed_at = now(), removal_reason = 'team_archived'
  FROM org_teams ot
 WHERE ot.id = tta.team_id AND ot.org_id = tta.org_id
   AND ot.archived_at IS NOT NULL AND tta.is_active = true;

-- 5. A Task date has no clock time: relative reminders store the chosen wall time and IANA zone.
ALTER TABLE task_reminders
  ADD COLUMN IF NOT EXISTS wall_time text,
  ADD COLUMN IF NOT EXISTS time_zone text,
  ADD COLUMN IF NOT EXISTS stop_reason text CHECK (stop_reason IN ('finished', 'trashed'));

-- 6. One open reassignment request per requester and Task.
UPDATE task_reassignment_requests r
   SET status = 'resolved'
 WHERE status = 'open'
   AND EXISTS (
     SELECT 1 FROM task_reassignment_requests newer
      WHERE newer.task_id = r.task_id
        AND newer.requester_membership_id = r.requester_membership_id
        AND newer.status = 'open'
        AND (newer.created_at, newer.id) > (r.created_at, r.id)
   );
CREATE UNIQUE INDEX IF NOT EXISTS task_reassignment_requests_open_idx
  ON task_reassignment_requests (task_id, requester_membership_id)
  WHERE status = 'open';
