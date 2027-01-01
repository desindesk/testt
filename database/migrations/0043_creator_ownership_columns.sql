-- Migration 0043: Reliable creator attribution for creator-based deletion policy
-- Legacy rows remain NULL (unattributed) and are restricted to Admins/Owners until verified.

ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS created_by_account_id uuid;

ALTER TABLE project_sections
  ADD COLUMN IF NOT EXISTS created_by_account_id uuid;

ALTER TABLE project_subsections
  ADD COLUMN IF NOT EXISTS created_by_account_id uuid;
