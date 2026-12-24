-- Creative Work OS — Migration 0014: Phase 13 Schedule, Calendar, Events & Invitation Infrastructure
-- Authority: Product §§17, 18.4-18.5, 20, 22-24; UX §§14.1, 20C, 25.1-25.12; Tech §§9, 20, 25, 33-36, 38-39

-- 1. Extend existing continuity_schedule_items so Phase 02 offboarding, Phase 05 policy,
--    Phase 13 Schedule/Calendar, and Phase 14 Meetings share ONE scheduling identity.
ALTER TABLE continuity_schedule_items
  ADD COLUMN IF NOT EXISTS is_all_day boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS all_day_start_date date,
  ADD COLUMN IF NOT EXISTS all_day_end_date date,
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'UTC',
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS location text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS link_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_org_wide boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS recurrence_rule jsonb,
  ADD COLUMN IF NOT EXISTS series_id uuid,
  ADD COLUMN IF NOT EXISTS occurrence_date date,
  ADD COLUMN IF NOT EXISTS ical_uid text,
  ADD COLUMN IF NOT EXISTS ical_sequence integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS communication_revision bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_sent_revision bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS lifecycle text NOT NULL DEFAULT 'active'
    CHECK (lifecycle IN ('active', 'archived', 'trashed')),
  ADD COLUMN IF NOT EXISTS trashed_at timestamptz,
  ADD COLUMN IF NOT EXISTS row_revision bigint NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  ADD COLUMN IF NOT EXISTS updated_by_account_id uuid REFERENCES accounts(id);

UPDATE continuity_schedule_items
   SET ical_uid = id::text || '@creativeworkos.local'
 WHERE ical_uid IS NULL;

ALTER TABLE continuity_schedule_items
  ALTER COLUMN ical_uid SET NOT NULL;

ALTER TABLE continuity_schedule_items
  DROP CONSTRAINT IF EXISTS continuity_schedule_items_time_order_check;

ALTER TABLE continuity_schedule_items
  ADD CONSTRAINT continuity_schedule_items_time_order_check
    CHECK (ends_at >= starts_at);

CREATE INDEX IF NOT EXISTS continuity_schedule_items_org_range_idx
  ON continuity_schedule_items (org_id, lifecycle, starts_at, ends_at);

CREATE INDEX IF NOT EXISTS continuity_schedule_items_project_idx
  ON continuity_schedule_items (org_id, project_id, lifecycle, starts_at);

-- 2. Extend continuity_schedule_participants with explicit invitation state & individual RSVP
ALTER TABLE continuity_schedule_participants
  ADD COLUMN IF NOT EXISTS invitation_state text NOT NULL DEFAULT 'not_sent'
    CHECK (invitation_state IN ('not_sent', 'sent', 'cancelled')),
  ADD COLUMN IF NOT EXISTS rsvp_status text NOT NULL DEFAULT 'no_response'
    CHECK (rsvp_status IN ('not_sent', 'no_response', 'accepted', 'tentative', 'declined')),
  ADD COLUMN IF NOT EXISTS last_sent_revision bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rsvp_updated_at timestamptz;

-- 3. Multi-Team dynamic participants
CREATE TABLE IF NOT EXISTS schedule_team_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  schedule_item_id uuid NOT NULL,
  team_id uuid NOT NULL,
  participant_role text NOT NULL DEFAULT 'required' CHECK (participant_role IN ('required', 'optional')),
  invitation_state text NOT NULL DEFAULT 'not_sent' CHECK (invitation_state IN ('not_sent', 'sent', 'cancelled')),
  last_sent_revision bigint NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  removed_at timestamptz,
  UNIQUE (schedule_item_id, team_id),
  FOREIGN KEY (schedule_item_id, org_id) REFERENCES continuity_schedule_items(id, org_id) ON DELETE CASCADE,
  FOREIGN KEY (team_id, org_id) REFERENCES org_teams(id, org_id)
);

-- 4. External Contact / email participants (standards-based iTIP + secure no-sign-up browser RSVP fallback)
CREATE TABLE IF NOT EXISTS schedule_external_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  schedule_item_id uuid NOT NULL,
  contact_person_id uuid REFERENCES person_contacts(id) ON DELETE SET NULL,
  email text NOT NULL CHECK (length(btrim(email)) > 0),
  display_name text NOT NULL DEFAULT '',
  participant_role text NOT NULL DEFAULT 'required' CHECK (participant_role IN ('required', 'optional')),
  invitation_state text NOT NULL DEFAULT 'not_sent' CHECK (invitation_state IN ('not_sent', 'sent', 'cancelled')),
  rsvp_status text NOT NULL DEFAULT 'not_sent'
    CHECK (rsvp_status IN ('not_sent', 'no_response', 'accepted', 'tentative', 'declined')),
  rsvp_token_hash text,
  last_sent_revision bigint NOT NULL DEFAULT 0,
  delivery_status text NOT NULL DEFAULT 'pending'
    CHECK (delivery_status IN ('pending', 'queued', 'sent', 'failed')),
  is_active boolean NOT NULL DEFAULT true,
  rsvp_updated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (schedule_item_id, email),
  FOREIGN KEY (schedule_item_id, org_id) REFERENCES continuity_schedule_items(id, org_id) ON DELETE CASCADE
);

-- 5. Event / Meeting attachments (references to verified customer-controlled files; never binaries)
CREATE TABLE IF NOT EXISTS schedule_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  schedule_item_id uuid NOT NULL,
  source_identity_id uuid NOT NULL REFERENCES physical_source_identities(id),
  display_name_snapshot text NOT NULL,
  created_by_account_id uuid NOT NULL REFERENCES accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (schedule_item_id, source_identity_id),
  FOREIGN KEY (schedule_item_id, org_id) REFERENCES continuity_schedule_items(id, org_id) ON DELETE CASCADE
);

-- 6. Contextual Schedule Reminders (fixed or relative to starts_at; stopped on Cancel/Trash)
CREATE TABLE IF NOT EXISTS schedule_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  schedule_item_id uuid NOT NULL,
  owner_account_id uuid NOT NULL REFERENCES accounts(id),
  reminder_kind text NOT NULL CHECK (reminder_kind IN ('fixed', 'relative')),
  remind_at timestamptz,
  relative_offset_minutes integer,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'dismissed', 'stopped')),
  dismissed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (schedule_item_id, org_id) REFERENCES continuity_schedule_items(id, org_id) ON DELETE CASCADE
);

-- 7. Explicit Send operation ledger (stable operation IDs & consolidated delivery audit)
CREATE TABLE IF NOT EXISTS schedule_send_operations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  schedule_item_id uuid NOT NULL,
  operation_id text NOT NULL UNIQUE,
  actor_account_id uuid NOT NULL REFERENCES accounts(id),
  communication_revision bigint NOT NULL,
  new_invites_count integer NOT NULL DEFAULT 0,
  updates_count integer NOT NULL DEFAULT 0,
  cancellations_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (schedule_item_id, org_id) REFERENCES continuity_schedule_items(id, org_id) ON DELETE CASCADE
);

-- 8. Extend in_app_notifications category check for Schedule invitations/updates/cancellations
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
        'schedule_cancellation'
      )
    );
