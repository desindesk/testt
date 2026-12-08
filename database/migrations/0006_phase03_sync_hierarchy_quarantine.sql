-- Creative Work OS — Migration 0006: Phase 03 Local-First Sync, Hierarchy, Conflicts & Quarantine Contracts
-- Authority: Product §§8–8.3, 22–24; UX §§2.4, 9, 22.2, 31, 44; Tech §§5–6, 20, 29–30, 32–36

-- 1. Shared Project Hierarchy metadata & soft-deletion / restore recovery (Product §8.3)
ALTER TABLE project_sections
  ADD COLUMN IF NOT EXISTS row_revision bigint NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

ALTER TABLE project_subsections
  ADD COLUMN IF NOT EXISTS row_revision bigint NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS about_content text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS about_revision bigint NOT NULL DEFAULT 1 CHECK (about_revision > 0),
  ADD COLUMN IF NOT EXISTS name_revision bigint NOT NULL DEFAULT 1 CHECK (name_revision > 0),
  ADD COLUMN IF NOT EXISTS hierarchy_revision bigint NOT NULL DEFAULT 1 CHECK (hierarchy_revision > 0),
  ADD COLUMN IF NOT EXISTS previous_section_id uuid,
  ADD COLUMN IF NOT EXISTS previous_subsection_id uuid,
  ADD COLUMN IF NOT EXISTS about_updated_by_account_id uuid REFERENCES accounts(id),
  ADD COLUMN IF NOT EXISTS about_updated_at timestamptz;

CREATE INDEX IF NOT EXISTS project_sections_org_sort_idx
  ON project_sections (org_id, sort_order ASC, name ASC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS project_subsections_section_sort_idx
  ON project_subsections (org_id, section_id, sort_order ASC, name ASC)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS project_about_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  project_id uuid NOT NULL,
  author_account_id uuid NOT NULL REFERENCES accounts(id),
  base_revision bigint NOT NULL CHECK (base_revision >= 0),
  content text NOT NULL,
  is_conflict_copy boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id)
);

-- 2. Extend Task continuity aggregate for SYNC-01 field-level safe scalar merges
ALTER TABLE continuity_task_records
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS due_date date,
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  ADD COLUMN IF NOT EXISTS lifecycle text NOT NULL DEFAULT 'active'
    CHECK (lifecycle IN ('active', 'archived', 'trashed')),
  ADD COLUMN IF NOT EXISTS field_revisions jsonb NOT NULL DEFAULT '{"title":1,"description":1,"status":1,"dueDate":1,"priority":1}'::jsonb;

-- 3. Explicit server-side recoverable Sync Conflicts (never silent blind LWW on conflicting values)
CREATE TABLE IF NOT EXISTS sync_conflicts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  op_id uuid NOT NULL,
  actor_account_id uuid NOT NULL REFERENCES accounts(id),
  device_id uuid NOT NULL,
  record_kind text NOT NULL,
  record_id uuid NOT NULL,
  project_id uuid,
  conflict_kind text NOT NULL,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'resolved_authoritative', 'resolved_local', 'resolved_merged', 'dismissed')),
  authoritative_revision bigint NOT NULL CHECK (authoritative_revision >= 0),
  authoritative_snapshot jsonb NOT NULL,
  local_base_revision bigint NOT NULL CHECK (local_base_revision >= 0),
  local_snapshot jsonb NOT NULL,
  recoverable_revision_id uuid,
  resolved_by_op_id uuid,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sync_conflicts_actor_open_idx
  ON sync_conflicts (org_id, actor_account_id, status, created_at DESC);

-- 4. Personal Board placements & User Pins invalidation contracts (T-PERS-04, T-PERS-07, SYNC-10)
CREATE TABLE IF NOT EXISTS board_placements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  board_id uuid NOT NULL REFERENCES private_boards(id),
  owner_account_id uuid NOT NULL REFERENCES accounts(id),
  section_name text NOT NULL DEFAULT '',
  target_kind text NOT NULL
    CHECK (target_kind IN ('project', 'project_note', 'task', 'source_inclusion')),
  target_id uuid NOT NULL,
  project_id uuid,
  label_snapshot text NOT NULL,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'unavailable')),
  unavailable_reason text,
  row_revision bigint NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (board_id, section_name, target_kind, target_id)
);

CREATE INDEX IF NOT EXISTS board_placements_owner_project_idx
  ON board_placements (org_id, owner_account_id, project_id);

CREATE TABLE IF NOT EXISTS user_pins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  owner_account_id uuid NOT NULL REFERENCES accounts(id),
  target_kind text NOT NULL
    CHECK (target_kind IN ('project', 'project_note', 'board', 'task')),
  target_id uuid NOT NULL,
  project_id uuid,
  label_snapshot text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, owner_account_id, target_kind, target_id)
);

CREATE INDEX IF NOT EXISTS user_pins_owner_project_idx
  ON user_pins (org_id, owner_account_id, project_id);

-- 5. Sync ledger retention (90d default), compaction watermarks, and lease signatures (Tech §§35.4, 36.1)
ALTER TABLE sync_operations
  ADD COLUMN IF NOT EXISTS operation_type text,
  ADD COLUMN IF NOT EXISTS base_revision bigint,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz NOT NULL DEFAULT (now() + interval '90 days');

CREATE TABLE IF NOT EXISTS sync_stream_watermarks (
  org_id uuid PRIMARY KEY REFERENCES organisations(id),
  earliest_valid_seq bigint NOT NULL DEFAULT 0 CHECK (earliest_valid_seq >= 0),
  compacted_at timestamptz,
  retention_days integer NOT NULL DEFAULT 90 CHECK (retention_days > 0)
);

CREATE TABLE IF NOT EXISTS sync_compacted_op_tombstones (
  issuer_account_id uuid NOT NULL REFERENCES accounts(id),
  device_id uuid NOT NULL,
  op_id uuid NOT NULL,
  org_id uuid NOT NULL REFERENCES organisations(id),
  compacted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (issuer_account_id, device_id, op_id)
);

ALTER TABLE offline_leases
  ADD COLUMN IF NOT EXISTS signature_key_id text NOT NULL DEFAULT 'phase03-lease-hmac-v1',
  ADD COLUMN IF NOT EXISTS signature text;
