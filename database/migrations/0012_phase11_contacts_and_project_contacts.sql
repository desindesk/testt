-- Creative Work OS — Migration 0012: Phase 11 Organisation Contacts & Project Contacts
-- Authority: Product §§7.1–7.4, 8, 22–24; UX §§14.1, 37–38, 44; Tech §§20–21.3, 33–36

-- 1. Shared Organisation Company Contacts (never has global Client/Contractor classification)
CREATE TABLE IF NOT EXISTS company_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  name text NOT NULL CHECK (length(btrim(name)) > 0 AND length(name) <= 200),
  description text NOT NULL DEFAULT '',
  website text NOT NULL DEFAULT '',
  general_email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  lifecycle text NOT NULL DEFAULT 'active'
    CHECK (lifecycle IN ('active', 'archived')),
  archived_at timestamptz,
  row_revision bigint NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  updated_by_account_id uuid NOT NULL REFERENCES accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id)
);

CREATE INDEX IF NOT EXISTS company_contacts_org_lifecycle_name_idx
  ON company_contacts (org_id, lifecycle, lower(name) ASC);

-- 2. Shared Organisation Person Contacts (independent of internal Accounts/Memberships; Company-contextual)
CREATE TABLE IF NOT EXISTS person_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  name text NOT NULL CHECK (length(btrim(name)) > 0 AND length(name) <= 200),
  designation text NOT NULL DEFAULT '',
  company_id uuid,
  emails jsonb NOT NULL DEFAULT '[]'::jsonb,
  phones jsonb NOT NULL DEFAULT '[]'::jsonb,
  lifecycle text NOT NULL DEFAULT 'active'
    CHECK (lifecycle IN ('active', 'archived')),
  archived_at timestamptz,
  row_revision bigint NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  updated_by_account_id uuid NOT NULL REFERENCES accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id),
  FOREIGN KEY (company_id, org_id) REFERENCES company_contacts(id, org_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS person_contacts_org_lifecycle_name_idx
  ON person_contacts (org_id, lifecycle, lower(name) ASC);

CREATE INDEX IF NOT EXISTS person_contacts_company_idx
  ON person_contacts (org_id, company_id)
  WHERE company_id IS NOT NULL;

-- 3. Direct Project-to-Contact associations (one association per Contact identity per Project; free-text Project Role)
CREATE TABLE IF NOT EXISTS project_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  project_id uuid NOT NULL,
  contact_kind text NOT NULL CHECK (contact_kind IN ('person', 'company')),
  person_contact_id uuid,
  company_contact_id uuid,
  project_role text NOT NULL DEFAULT '',
  created_by_account_id uuid NOT NULL REFERENCES accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id) ON DELETE CASCADE,
  FOREIGN KEY (person_contact_id, org_id) REFERENCES person_contacts(id, org_id) ON DELETE RESTRICT,
  FOREIGN KEY (company_contact_id, org_id) REFERENCES company_contacts(id, org_id) ON DELETE RESTRICT,
  CHECK (
    (contact_kind = 'person' AND person_contact_id IS NOT NULL AND company_contact_id IS NULL) OR
    (contact_kind = 'company' AND company_contact_id IS NOT NULL AND person_contact_id IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS project_contacts_unique_person_idx
  ON project_contacts (org_id, project_id, person_contact_id)
  WHERE person_contact_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS project_contacts_unique_company_idx
  ON project_contacts (org_id, project_id, company_contact_id)
  WHERE company_contact_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS project_contacts_project_idx
  ON project_contacts (org_id, project_id, contact_kind);

-- 4. Duplicate flags raised by any active Member for Owner/Admin merge review (never auto-merged)
CREATE TABLE IF NOT EXISTS contact_duplicate_flags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  contact_kind text NOT NULL CHECK (contact_kind IN ('person', 'company')),
  primary_contact_id uuid NOT NULL,
  duplicate_contact_id uuid NOT NULL,
  reason text NOT NULL DEFAULT '',
  flagged_by_account_id uuid NOT NULL REFERENCES accounts(id),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'merged', 'dismissed')),
  resolved_by_account_id uuid REFERENCES accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CHECK (primary_contact_id <> duplicate_contact_id)
);

CREATE INDEX IF NOT EXISTS contact_duplicate_flags_org_open_idx
  ON contact_duplicate_flags (org_id, status, created_at DESC);
