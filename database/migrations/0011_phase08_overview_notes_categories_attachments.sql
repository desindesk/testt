-- Creative Work OS — Migration 0011: Phase 08 Overview, About, Project Notes, Categories & Attachments
-- Authority: Product §§8.1, 9, 13, 22.2–24; UX §§14.1, 20C, 21.3, 29, 31–32; Tech §§20, 27, 31.1–31.5, 33–35
-- Audit note: `projects` already uses `about_content` / `about_revision` (migration 0006) with no legacy
-- Project Description or structured Project Information columns, so no legacy data migration is required.

-- 1. Project-specific flat optional Note Categories (Product §9; UX §31.1)
CREATE TABLE IF NOT EXISTS project_note_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  project_id uuid NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0 AND length(name) <= 120),
  created_by_account_id uuid NOT NULL REFERENCES accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS project_note_categories_unique_name_idx
  ON project_note_categories (org_id, project_id, lower(btrim(name)));

CREATE INDEX IF NOT EXISTS project_note_categories_project_idx
  ON project_note_categories (org_id, project_id, name ASC);

-- 2. Extend project_notes with optional Category reference and Trash timestamp
ALTER TABLE project_notes
  ADD COLUMN IF NOT EXISTS category_id uuid,
  ADD COLUMN IF NOT EXISTS trashed_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'project_notes_category_fk'
  ) THEN
    ALTER TABLE project_notes
      ADD CONSTRAINT project_notes_category_fk
      FOREIGN KEY (category_id, org_id)
      REFERENCES project_note_categories(id, org_id)
      ON DELETE SET NULL (category_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS project_notes_project_lifecycle_updated_idx
  ON project_notes (org_id, project_id, lifecycle, updated_at DESC);

CREATE INDEX IF NOT EXISTS project_notes_category_idx
  ON project_notes (org_id, project_id, category_id)
  WHERE lifecycle = 'active';

-- 3. Note-to-File Attachment relationships (references customer-controlled storage via File Connection Engine)
CREATE TABLE IF NOT EXISTS project_note_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  project_id uuid NOT NULL,
  note_id uuid NOT NULL,
  source_inclusion_id uuid NOT NULL,
  physical_identity_id uuid NOT NULL,
  connection_id uuid NOT NULL,
  attachment_mode text NOT NULL DEFAULT 'linked'
    CHECK (attachment_mode IN ('linked', 'uploaded')),
  operation_id uuid,
  display_name_snapshot text NOT NULL CHECK (length(btrim(display_name_snapshot)) > 0),
  relative_path text NOT NULL DEFAULT '',
  created_by_account_id uuid NOT NULL REFERENCES accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id),
  FOREIGN KEY (note_id, org_id) REFERENCES project_notes(id, org_id),
  FOREIGN KEY (source_inclusion_id, org_id) REFERENCES source_inclusions(id, org_id),
  FOREIGN KEY (physical_identity_id, org_id) REFERENCES physical_source_identities(id, org_id),
  FOREIGN KEY (connection_id, org_id) REFERENCES storage_connections(id, org_id)
);

CREATE INDEX IF NOT EXISTS project_note_attachments_note_idx
  ON project_note_attachments (org_id, note_id, created_at ASC);

CREATE UNIQUE INDEX IF NOT EXISTS project_note_attachments_operation_id_idx
  ON project_note_attachments (org_id, note_id, operation_id)
  WHERE operation_id IS NOT NULL;

-- 4. Optional remembered Project Notes attachment upload destination (convenience only, never mandatory)
CREATE TABLE IF NOT EXISTS project_note_attachment_defaults (
  org_id uuid NOT NULL,
  project_id uuid NOT NULL,
  connection_id uuid NOT NULL,
  destination_relative_path text NOT NULL DEFAULT '',
  updated_by_account_id uuid NOT NULL REFERENCES accounts(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, project_id),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id),
  FOREIGN KEY (connection_id, org_id) REFERENCES storage_connections(id, org_id)
);

-- 5. Full-text search index for Project About content (authorised Project context)
CREATE INDEX IF NOT EXISTS projects_about_fts_idx
  ON projects USING GIN (to_tsvector('english', coalesce(about_content, '')));
