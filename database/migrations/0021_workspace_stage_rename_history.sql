ALTER TABLE org_work_space_stages
  ADD COLUMN IF NOT EXISTS previous_labels text[] NOT NULL DEFAULT '{}';
