-- Creative Work OS — Migration 0008: Phase 05 Projects, Shared Hierarchy, Project Team, Groups & Grant Provenance
-- Authority: Product §§5, 6.2, 8, 22.2, 24.4; UX §§19, 20, 20B, 20C, 21, 36; Tech §§4.2, 20, 21.2, 33

ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS thumbnail_url text;

ALTER TABLE project_direct_grants
  ADD COLUMN IF NOT EXISTS grant_origin text NOT NULL DEFAULT 'direct_access'
    CHECK (grant_origin IN ('direct_access', 'project_team', 'project_creator'));

-- Preserve accurate provenance for existing Project creator grants created prior to Phase 05
UPDATE project_direct_grants pdg
   SET grant_origin = 'project_creator'
  FROM projects p
 WHERE p.id = pdg.project_id
   AND p.org_id = pdg.org_id
   AND p.creator_membership_id = pdg.membership_id
   AND pdg.grant_origin = 'direct_access';

CREATE INDEX IF NOT EXISTS project_team_members_org_proj_active_idx
  ON project_team_members (org_id, project_id, is_active);

CREATE INDEX IF NOT EXISTS project_groups_org_proj_idx
  ON project_groups (org_id, project_id);

CREATE INDEX IF NOT EXISTS project_group_members_group_idx
  ON project_group_members (org_id, project_id, group_id);
