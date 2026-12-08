-- Creative Work OS — Migration 0001: Identity, Organisations, Primary Owner, Projects & Grants
-- Authority: Technical Specification §§20, 33; Product §§3A, 6, 8, 22
-- Note: Uses composite (id, org_id) FKs and deferrable constraint triggers to enforce tenant
-- isolation and exactly-one-active-Primary-Owner invariants inside PostgreSQL transactions.

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version text PRIMARY KEY,
  checksum text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canonical_email citext NOT NULL UNIQUE CHECK (length(btrim(canonical_email::text)) > 0),
  email_verified_at timestamptz,
  display_name text,
  account_status text NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active', 'pending_deletion', 'deleted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE auth_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id),
  issuer text NOT NULL CHECK (length(btrim(issuer)) > 0),
  provider_subject text NOT NULL CHECK (length(btrim(provider_subject)) > 0),
  linked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (issuer, provider_subject),
  UNIQUE (account_id, issuer, provider_subject)
);

CREATE TABLE auth_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id),
  device_id uuid NOT NULL,
  reauthenticated_at timestamptz,
  revoked_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE organisations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL CHECK (length(btrim(display_name)) > 0),
  lifecycle text NOT NULL DEFAULT 'active'
    CHECK (lifecycle IN ('active', 'restricted', 'pending_deletion', 'deleted')),
  primary_owner_membership_id uuid,
  entitlement_verified_through timestamptz,
  pending_deletion_requested_at timestamptz,
  authorization_epoch bigint NOT NULL DEFAULT 1 CHECK (authorization_epoch > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  account_id uuid NOT NULL REFERENCES accounts(id),
  role text NOT NULL CHECK (role IN ('member', 'admin', 'owner')),
  state text NOT NULL CHECK (state IN ('active', 'former')),
  activation_generation bigint NOT NULL DEFAULT 1 CHECK (activation_generation > 0),
  joined_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  UNIQUE (id, org_id),
  UNIQUE (org_id, account_id)
);

-- Enforce at most one active Organisation membership per account in MVP.
CREATE UNIQUE INDEX memberships_one_active_org_per_account
  ON memberships (account_id)
  WHERE state = 'active';

ALTER TABLE organisations
  ADD CONSTRAINT organisations_primary_owner_fk
  FOREIGN KEY (primary_owner_membership_id)
  REFERENCES memberships(id)
  DEFERRABLE INITIALLY DEFERRED;

-- Transactional invariant trigger: every live Organisation (active, restricted, pending_deletion)
-- must designate exactly one active Owner membership belonging to that same Organisation.
CREATE OR REPLACE FUNCTION cwos_check_primary_owner_from_org()
RETURNS trigger AS $$
DECLARE
  po_org_id uuid;
  po_role text;
  po_state text;
BEGIN
  IF NEW.lifecycle IN ('active', 'restricted', 'pending_deletion') THEN
    IF NEW.primary_owner_membership_id IS NULL THEN
      RAISE EXCEPTION 'Organisation % in lifecycle % must have an active Primary Owner membership',
        NEW.id, NEW.lifecycle
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT m.org_id, m.role, m.state
      INTO po_org_id, po_role, po_state
      FROM memberships m
      WHERE m.id = NEW.primary_owner_membership_id;

    IF NOT FOUND OR po_org_id <> NEW.id OR po_state <> 'active' OR po_role <> 'owner' THEN
      RAISE EXCEPTION 'Primary Owner membership % must belong to org %, be active, and hold role owner',
        NEW.primary_owner_membership_id, NEW.id
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER organisations_primary_owner_invariant
  AFTER INSERT OR UPDATE ON organisations
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION cwos_check_primary_owner_from_org();

CREATE OR REPLACE FUNCTION cwos_check_primary_owner_from_membership()
RETURNS trigger AS $$
DECLARE
  org_rec RECORD;
BEGIN
  FOR org_rec IN
    SELECT o.id, o.lifecycle, o.primary_owner_membership_id
      FROM organisations o
      WHERE o.primary_owner_membership_id = OLD.id
        AND o.lifecycle IN ('active', 'restricted', 'pending_deletion')
  LOOP
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Cannot delete Primary Owner membership % while Organisation % is live',
        OLD.id, org_rec.id
        USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.org_id <> org_rec.id OR NEW.state <> 'active' OR NEW.role <> 'owner' THEN
      RAISE EXCEPTION 'Cannot demote or deactivate Primary Owner membership % without atomic transfer first',
        OLD.id
        USING ERRCODE = 'check_violation';
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER memberships_primary_owner_protection
  AFTER UPDATE OR DELETE ON memberships
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION cwos_check_primary_owner_from_membership();

CREATE TABLE org_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  invited_email citext NOT NULL CHECK (length(btrim(invited_email::text)) > 0),
  state text NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'accepted', 'cancelled', 'expired')),
  invited_by_membership_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  FOREIGN KEY (invited_by_membership_id, org_id) REFERENCES memberships(id, org_id)
);

CREATE UNIQUE INDEX org_invitations_one_pending_per_email
  ON org_invitations (org_id, invited_email)
  WHERE state = 'pending';

CREATE TABLE project_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id)
);

CREATE TABLE project_subsections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  section_id uuid NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id),
  UNIQUE (id, section_id, org_id),
  FOREIGN KEY (section_id, org_id) REFERENCES project_sections(id, org_id)
);

CREATE TABLE projects (
  id uuid PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organisations(id),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  section_id uuid,
  subsection_id uuid,
  lifecycle text NOT NULL DEFAULT 'active'
    CHECK (lifecycle IN ('active', 'archived', 'trashed')),
  creator_membership_id uuid NOT NULL,
  create_idempotency_key uuid,
  row_revision bigint NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  schema_version integer NOT NULL DEFAULT 1 CHECK (schema_version > 0),
  trashed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id),
  UNIQUE (org_id, create_idempotency_key),
  FOREIGN KEY (creator_membership_id, org_id) REFERENCES memberships(id, org_id),
  FOREIGN KEY (section_id, org_id) REFERENCES project_sections(id, org_id),
  FOREIGN KEY (subsection_id, section_id, org_id) REFERENCES project_subsections(id, section_id, org_id),
  CHECK (subsection_id IS NULL OR section_id IS NOT NULL)
);

CREATE TABLE org_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id)
);

CREATE TABLE team_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  team_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  member_generation bigint NOT NULL CHECK (member_generation > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, membership_id, member_generation),
  FOREIGN KEY (team_id, org_id) REFERENCES org_teams(id, org_id),
  FOREIGN KEY (membership_id, org_id) REFERENCES memberships(id, org_id)
);

CREATE TABLE project_direct_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  project_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  member_generation bigint NOT NULL CHECK (member_generation > 0),
  level text NOT NULL CHECK (level IN ('view', 'edit', 'full')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, membership_id, member_generation),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id),
  FOREIGN KEY (membership_id, org_id) REFERENCES memberships(id, org_id)
);

CREATE TABLE project_linked_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  project_id uuid NOT NULL,
  team_id uuid NOT NULL,
  -- Linked Organisation Teams can grant View or Edit ONLY, never Full Access.
  level text NOT NULL CHECK (level IN ('view', 'edit')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, team_id),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id),
  FOREIGN KEY (team_id, org_id) REFERENCES org_teams(id, org_id)
);

CREATE TABLE project_team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  project_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  member_generation bigint NOT NULL CHECK (member_generation > 0),
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (project_id, membership_id, member_generation),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id),
  FOREIGN KEY (membership_id, org_id) REFERENCES memberships(id, org_id)
);

-- Project Groups are organisation/visual groupings of involved Project Team members
-- and carry ZERO permission columns or grant semantics.
CREATE TABLE project_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  project_id uuid NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  UNIQUE (id, project_id, org_id),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id)
);

CREATE TABLE project_group_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  project_id uuid NOT NULL,
  group_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  UNIQUE (group_id, membership_id),
  FOREIGN KEY (group_id, project_id, org_id) REFERENCES project_groups(id, project_id, org_id),
  FOREIGN KEY (membership_id, org_id) REFERENCES memberships(id, org_id)
);
