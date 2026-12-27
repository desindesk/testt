-- Notes and Documents a Project keeps at the head of its lists, for everyone in the Project (owner decision UX-116).
-- This is not Pin: Pin is personal and lives in the sidebar.
CREATE TABLE IF NOT EXISTS project_kept_items (
  org_id uuid NOT NULL,
  project_id uuid NOT NULL,
  target_kind text NOT NULL CHECK (target_kind IN ('note', 'document')),
  target_id uuid NOT NULL,
  kept_by_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, target_kind, target_id),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id) ON DELETE CASCADE
);
