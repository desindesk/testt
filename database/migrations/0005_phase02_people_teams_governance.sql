-- Creative Work OS — Migration 0005: Phase 02 Organisation, People, Teams & Ownership Governance
-- Authority: Product §§3A.2, 3A.6–3A.7, 6, 8.2, 22–24; UX §§10.5, 14.1, 35–36, 39; Tech §§4, 20–21, 33

-- 1. Single authoritative Profile + Member Details columns (zero duplicate profile copies)
ALTER TABLE accounts
  ADD COLUMN IF NOT EXISTS avatar_url text,
  ADD COLUMN IF NOT EXISTS designation text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS profile_revision bigint NOT NULL DEFAULT 1 CHECK (profile_revision > 0);

ALTER TABLE memberships
  ADD COLUMN IF NOT EXISTS extension text,
  ADD COLUMN IF NOT EXISTS employee_id text,
  ADD COLUMN IF NOT EXISTS row_revision bigint NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS memberships_org_state_idx
  ON memberships (org_id, state, joined_at ASC);

-- 2. Organisation Teams metadata & membership lookup indexes
ALTER TABLE org_teams
  ADD COLUMN IF NOT EXISTS archived_by_membership_id uuid,
  ADD COLUMN IF NOT EXISTS restored_at timestamptz,
  ADD COLUMN IF NOT EXISTS row_revision bigint NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'org_teams_archived_by_fk'
  ) THEN
    ALTER TABLE org_teams
      ADD CONSTRAINT org_teams_archived_by_fk
      FOREIGN KEY (archived_by_membership_id, org_id) REFERENCES memberships(id, org_id);
  END IF;
END $$;

ALTER TABLE team_memberships
  ADD COLUMN IF NOT EXISTS removed_at timestamptz;

CREATE INDEX IF NOT EXISTS team_memberships_org_team_active_idx
  ON team_memberships (org_id, team_id, is_active);

CREATE INDEX IF NOT EXISTS team_memberships_org_member_active_idx
  ON team_memberships (org_id, membership_id, member_generation, is_active);

-- 3. Protected Ownership Governance two-step initiation + recipient acceptance workflow
CREATE TABLE IF NOT EXISTS ownership_governance_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  request_kind text NOT NULL
    CHECK (request_kind IN ('add_owner', 'transfer_primary_ownership')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'cancelled', 'declined', 'expired')),
  initiated_by_membership_id uuid NOT NULL,
  target_membership_id uuid NOT NULL,
  initiator_reauthenticated_at timestamptz NOT NULL,
  recipient_reauthenticated_at timestamptz,
  expires_at timestamptz NOT NULL,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (initiated_by_membership_id, org_id) REFERENCES memberships(id, org_id),
  FOREIGN KEY (target_membership_id, org_id) REFERENCES memberships(id, org_id),
  CHECK (expires_at > created_at)
);

-- Prevent duplicate simultaneous pending ownership requests for the same org/kind/target
CREATE UNIQUE INDEX IF NOT EXISTS ownership_requests_one_pending_per_target_idx
  ON ownership_governance_requests (org_id, request_kind, target_membership_id)
  WHERE status = 'pending';

-- Enforce at most one active pending Primary Ownership transfer per Organisation
CREATE UNIQUE INDEX IF NOT EXISTS ownership_requests_one_pending_primary_transfer_idx
  ON ownership_governance_requests (org_id)
  WHERE request_kind = 'transfer_primary_ownership' AND status = 'pending';

-- Verified support recovery request table for an unavailable Primary Owner (never majority voting)
CREATE TABLE IF NOT EXISTS ownership_recovery_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  requester_membership_id uuid NOT NULL,
  target_unavailable_po_membership_id uuid NOT NULL,
  verification_channel text NOT NULL DEFAULT 'verified_support_review'
    CHECK (verification_channel IN ('verified_support_review')),
  reason text NOT NULL CHECK (length(btrim(reason)) > 0),
  status text NOT NULL DEFAULT 'pending_verification'
    CHECK (status IN ('pending_verification', 'approved_by_support', 'rejected', 'cancelled')),
  reviewed_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (requester_membership_id, org_id) REFERENCES memberships(id, org_id),
  FOREIGN KEY (target_unavailable_po_membership_id, org_id) REFERENCES memberships(id, org_id)
);

-- 4. Phase 02 Typed Downstream Continuity Contracts (Tasks, Schedule/Meetings, Review Flags)
-- Isolated contract schemas enabling transactional verification of offboarding & Team-impact
-- continuity before Phase 04+ UI/CRUD modules are built.
CREATE TABLE IF NOT EXISTS continuity_task_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  project_id uuid,
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  status text NOT NULL CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')),
  is_private boolean NOT NULL DEFAULT false,
  owner_account_id uuid NOT NULL REFERENCES accounts(id),
  assigned_team_id uuid,
  assignment_state text NOT NULL DEFAULT 'assigned'
    CHECK (assignment_state IN ('assigned', 'unassigned')),
  row_revision bigint NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id),
  FOREIGN KEY (assigned_team_id, org_id) REFERENCES org_teams(id, org_id)
);

CREATE TABLE IF NOT EXISTS continuity_task_assignees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  task_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  member_generation bigint NOT NULL CHECK (member_generation > 0),
  is_active boolean NOT NULL DEFAULT true,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  UNIQUE (task_id, membership_id, member_generation),
  FOREIGN KEY (task_id, org_id) REFERENCES continuity_task_records(id, org_id),
  FOREIGN KEY (membership_id, org_id) REFERENCES memberships(id, org_id)
);

CREATE TABLE IF NOT EXISTS continuity_schedule_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  project_id uuid,
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  item_kind text NOT NULL CHECK (item_kind IN ('event', 'meeting')),
  organizer_membership_id uuid NOT NULL,
  assigned_team_id uuid,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'cancelled', 'completed')),
  agenda_text text NOT NULL DEFAULT '',
  external_calendar_sent boolean NOT NULL DEFAULT false,
  external_attendee_emails text[] NOT NULL DEFAULT '{}',
  needs_review boolean NOT NULL DEFAULT false,
  review_reason text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id),
  FOREIGN KEY (organizer_membership_id, org_id) REFERENCES memberships(id, org_id),
  FOREIGN KEY (assigned_team_id, org_id) REFERENCES org_teams(id, org_id)
);

CREATE TABLE IF NOT EXISTS continuity_schedule_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  schedule_item_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  member_generation bigint NOT NULL CHECK (member_generation > 0),
  participant_role text NOT NULL CHECK (participant_role IN ('organizer', 'required', 'optional')),
  is_active boolean NOT NULL DEFAULT true,
  removed_at timestamptz,
  UNIQUE (schedule_item_id, membership_id, member_generation),
  FOREIGN KEY (schedule_item_id, org_id) REFERENCES continuity_schedule_items(id, org_id),
  FOREIGN KEY (membership_id, org_id) REFERENCES memberships(id, org_id)
);

CREATE TABLE IF NOT EXISTS offboarding_review_flags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  departed_membership_id uuid NOT NULL,
  departed_generation bigint NOT NULL CHECK (departed_generation > 0),
  target_kind text NOT NULL CHECK (target_kind IN ('task', 'schedule_item', 'project_team', 'team_impact')),
  target_id uuid NOT NULL,
  project_id uuid,
  summary text NOT NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (departed_membership_id, org_id) REFERENCES memberships(id, org_id)
);

CREATE INDEX IF NOT EXISTS offboarding_review_flags_org_idx
  ON offboarding_review_flags (org_id, resolved_at, created_at DESC);

-- 5. Minimal Consolidated Notification Ledger (permission rechecked on read; no activity feed)
CREATE TABLE IF NOT EXISTS in_app_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  recipient_membership_id uuid NOT NULL,
  recipient_account_id uuid NOT NULL REFERENCES accounts(id),
  category text NOT NULL
    CHECK (category IN ('member_offboarded', 'team_impact', 'ownership_governance', 'mandatory_security')),
  dedupe_key text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  target_kind text,
  target_id uuid,
  project_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  cleared_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, recipient_membership_id, dedupe_key),
  FOREIGN KEY (recipient_membership_id, org_id) REFERENCES memberships(id, org_id)
);

CREATE INDEX IF NOT EXISTS in_app_notifications_recipient_idx
  ON in_app_notifications (org_id, recipient_membership_id, cleared_at, created_at DESC);
