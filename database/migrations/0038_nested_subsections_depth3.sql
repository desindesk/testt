-- 3-Level Section Hierarchy Support (Level 1 Section -> Level 2 Subsection -> Level 3 Nested Subsection)
-- Enforces parent consistency within the same org & section and prevents self-referencing rows.
-- Maximum depth of 3 is additionally validated server-side across REST, Sync, and Import paths.

ALTER TABLE project_subsections
  ADD COLUMN IF NOT EXISTS parent_subsection_id uuid NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'project_subsections_parent_subsection_fk'
  ) THEN
    ALTER TABLE project_subsections
      ADD CONSTRAINT project_subsections_parent_subsection_fk
      FOREIGN KEY (parent_subsection_id, section_id, org_id)
      REFERENCES project_subsections(id, section_id, org_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'project_subsections_no_self_parent'
  ) THEN
    ALTER TABLE project_subsections
      ADD CONSTRAINT project_subsections_no_self_parent
      CHECK (parent_subsection_id IS NULL OR parent_subsection_id <> id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS project_subsections_parent_idx
  ON project_subsections (org_id, section_id, parent_subsection_id)
  WHERE deleted_at IS NULL;
