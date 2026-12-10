-- Phase 07: Work Space, Stage, Progress, Section Hierarchy, Personal View Preferences & Source Pins

-- 1. Extend section_file_contexts with field-level optimistic revision tracking (for Work Space metadata merge & conflict safety)
ALTER TABLE section_file_contexts
  ADD COLUMN IF NOT EXISTS row_revision bigint NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS field_revisions jsonb NOT NULL DEFAULT '{"description":1,"stage":1,"progress":1,"referenceNumber":1}'::jsonb;

-- 2. Track real folder/file tree coordinates & display name snapshots inside connected source inclusions
ALTER TABLE source_inclusions
  ADD COLUMN IF NOT EXISTS relative_path text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS parent_relative_path text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_directory boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS display_name_snapshot text,
  ADD COLUMN IF NOT EXISTS modified_at_source timestamptz;

CREATE INDEX IF NOT EXISTS source_inclusions_project_section_idx
  ON source_inclusions (org_id, project_id, section_scope);

-- 3. Studio-defined Organisation-approved Work Space Stages (optional; never auto-seeded with mandatory defaults)
CREATE TABLE IF NOT EXISTS org_work_space_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  label text NOT NULL CHECK (length(btrim(label)) > 0 AND length(label) <= 80),
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, label)
);

-- 4. Personal per-account Work Space view preferences (Show folder counts, Sort, Column order/widths, Collapsed folders)
CREATE TABLE IF NOT EXISTS user_workspace_preferences (
  account_id uuid NOT NULL REFERENCES accounts(id),
  org_id uuid NOT NULL REFERENCES organisations(id),
  preferences_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, org_id)
);

-- 5. Expand user_pins target_kind to support pinning Work Space files & real folders ('source_inclusion')
ALTER TABLE user_pins
  DROP CONSTRAINT IF EXISTS user_pins_target_kind_check;

ALTER TABLE user_pins
  ADD CONSTRAINT user_pins_target_kind_check
    CHECK (target_kind IN ('project', 'project_note', 'board', 'task', 'source_inclusion'));
