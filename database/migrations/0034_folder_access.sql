-- Owner, 2026-12-27: a folder of a Project can be open to chosen people only. Admins, Owners and people with Full Access always open it.
CREATE TABLE IF NOT EXISTS folder_locks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  project_id uuid NOT NULL,
  inclusion_id uuid NOT NULL UNIQUE,
  created_by_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id) ON DELETE CASCADE,
  FOREIGN KEY (inclusion_id, org_id) REFERENCES source_inclusions(id, org_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS folder_locks_org ON folder_locks (org_id);

CREATE TABLE IF NOT EXISTS folder_lock_people (
  lock_id uuid NOT NULL REFERENCES folder_locks(id) ON DELETE CASCADE,
  membership_id uuid REFERENCES memberships(id) ON DELETE CASCADE,
  member_generation bigint,
  team_id uuid REFERENCES org_teams(id) ON DELETE CASCADE,
  CHECK ((membership_id IS NULL) <> (team_id IS NULL)),
  UNIQUE (lock_id, membership_id),
  UNIQUE (lock_id, team_id)
);

-- The account a person uses in Windows, so the same access can be set on the folder itself.
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS windows_account text;

-- The folders this member may not open.
CREATE OR REPLACE FUNCTION closed_folders(reader uuid) RETURNS TABLE (inclusion_id uuid, connection_id uuid, path text)
LANGUAGE sql STABLE AS $$
  SELECT f.id, f.connection_id, f.relative_path
    FROM memberships m
    JOIN folder_locks l ON l.org_id = m.org_id
    JOIN source_inclusions f ON f.id = l.inclusion_id
   WHERE m.id = reader
     AND m.role NOT IN ('admin', 'owner')
     AND NOT EXISTS (SELECT 1 FROM project_direct_grants g WHERE g.project_id = l.project_id AND g.membership_id = m.id AND g.member_generation = m.activation_generation AND g.is_active AND g.level = 'full')
     AND NOT EXISTS (SELECT 1 FROM folder_lock_people p WHERE p.lock_id = l.id AND p.membership_id = m.id AND p.member_generation = m.activation_generation)
     AND NOT EXISTS (SELECT 1 FROM folder_lock_people p JOIN org_teams t ON t.id = p.team_id AND t.archived_at IS NULL
                       JOIN team_memberships tm ON tm.team_id = t.id AND tm.membership_id = m.id AND tm.member_generation = m.activation_generation AND tm.is_active
                      WHERE p.lock_id = l.id)
$$;

-- Every query that reads files for a person reads them from here, never from the table. A file in a closed folder is closed
-- wherever else the same registered file stands: on a Note, a Meeting, a Board or in another Project.
CREATE OR REPLACE FUNCTION open_files(reader uuid) RETURNS SETOF source_inclusions
LANGUAGE sql STABLE AS $$
  SELECT si.* FROM source_inclusions si
   WHERE EXISTS (SELECT 1 FROM memberships m WHERE m.id = reader AND m.org_id = si.org_id AND m.state = 'active')
     AND NOT EXISTS (
       SELECT 1 FROM closed_folders(reader) c
         JOIN source_inclusions x ON x.connection_id = c.connection_id AND (x.id = c.inclusion_id OR c.path = '' OR left(x.relative_path, length(c.path) + 1) = c.path || '/')
        WHERE x.physical_identity_id = si.physical_identity_id AND NOT x.gone_from_storage)
$$;

-- For what only points to a file and keeps its name: a Pin, a card on a Board, an answer of AI.
CREATE OR REPLACE FUNCTION is_closed_file(reader uuid, file uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM source_inclusions WHERE id = file) AND NOT EXISTS (SELECT 1 FROM open_files(reader) o WHERE o.id = file)
$$;
