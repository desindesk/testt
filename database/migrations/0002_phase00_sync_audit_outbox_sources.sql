-- Creative Work OS — Migration 0002: Sync Slice, Audit, Outbox, Sources, Offline Lease & FTS
-- Authority: Technical Specification §§11–14, 20, 33, 35–37

CREATE TABLE project_notes (
  id uuid PRIMARY KEY,
  org_id uuid NOT NULL,
  project_id uuid NOT NULL,
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  content text NOT NULL DEFAULT '',
  lifecycle text NOT NULL DEFAULT 'active'
    CHECK (lifecycle IN ('active', 'trashed')),
  row_revision bigint NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  content_revision_id uuid NOT NULL,
  schema_version integer NOT NULL DEFAULT 1 CHECK (schema_version > 0),
  updated_by_account_id uuid NOT NULL REFERENCES accounts(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id)
);

CREATE TABLE project_note_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  note_id uuid NOT NULL,
  author_account_id uuid NOT NULL REFERENCES accounts(id),
  base_revision bigint NOT NULL CHECK (base_revision >= 0),
  title text NOT NULL,
  content text NOT NULL,
  is_conflict_copy boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (note_id, org_id) REFERENCES project_notes(id, org_id)
);

-- Account-private personal Boards (Admin/Owner role privileges never expose these)
CREATE TABLE private_boards (
  id uuid PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organisations(id),
  owner_account_id uuid NOT NULL REFERENCES accounts(id),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  description text NOT NULL DEFAULT '',
  layout text NOT NULL DEFAULT 'stacked' CHECK (layout IN ('stacked', 'grid')),
  row_revision bigint NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  lifecycle text NOT NULL DEFAULT 'active' CHECK (lifecycle IN ('active', 'trashed')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Idempotent sync admission ledger (Tech Spec §35.4)
CREATE TABLE sync_operations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issuer_account_id uuid NOT NULL REFERENCES accounts(id),
  device_id uuid NOT NULL,
  op_id uuid NOT NULL,
  org_id uuid NOT NULL REFERENCES organisations(id),
  payload_digest char(64) NOT NULL,
  record_kind text NOT NULL,
  record_id uuid NOT NULL,
  result_status text NOT NULL,
  result_payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (issuer_account_id, device_id, op_id)
);

CREATE TABLE sync_change_log (
  seq bigserial PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organisations(id),
  owner_account_id uuid REFERENCES accounts(id),
  stream_scope text NOT NULL CHECK (stream_scope IN ('org_shared', 'account_private')),
  record_kind text NOT NULL,
  record_id uuid NOT NULL,
  row_revision bigint NOT NULL CHECK (row_revision >= 0),
  change_kind text NOT NULL CHECK (change_kind IN ('upsert', 'tombstone', 'redaction_directive')),
  delta_payload jsonb,
  redaction_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (stream_scope = 'account_private' AND owner_account_id IS NOT NULL)
    OR stream_scope = 'org_shared'
  )
);

CREATE INDEX sync_change_log_org_seq_idx
  ON sync_change_log (org_id, seq);

CREATE TABLE sync_client_cursors (
  account_id uuid NOT NULL REFERENCES accounts(id),
  device_id uuid NOT NULL,
  org_id uuid NOT NULL REFERENCES organisations(id),
  last_seq bigint NOT NULL DEFAULT 0,
  authorization_epoch bigint NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, device_id, org_id)
);

CREATE TABLE offline_leases (
  lease_id uuid PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts(id),
  org_id uuid NOT NULL REFERENCES organisations(id),
  membership_id uuid NOT NULL,
  activation_generation bigint NOT NULL CHECK (activation_generation > 0),
  device_id uuid NOT NULL,
  issued_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  entitlement_expires_at timestamptz NOT NULL,
  authorization_epoch bigint NOT NULL,
  revoked_at timestamptz,
  FOREIGN KEY (membership_id, org_id) REFERENCES memberships(id, org_id)
);

-- Targeted append-only audit provenance (not full event sourcing or global activity feed)
CREATE TABLE audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  actor_account_id uuid NOT NULL REFERENCES accounts(id),
  target_kind text NOT NULL,
  target_id uuid NOT NULL,
  action text NOT NULL,
  row_revision bigint,
  schema_version integer NOT NULL DEFAULT 1,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE transactional_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid REFERENCES organisations(id),
  topic text NOT NULL,
  idempotency_key text NOT NULL UNIQUE,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'completed', 'failed_dead')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

CREATE INDEX transactional_outbox_pending_idx
  ON transactional_outbox (status, next_attempt_at)
  WHERE status = 'pending';

-- File Connection Engine 3-layer foundation (no customer binaries, no NAS credentials)
CREATE TABLE storage_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  owner_account_id uuid NOT NULL REFERENCES accounts(id),
  provider_kind text NOT NULL
    CHECK (provider_kind IN ('local_fs', 'nas_smb', 'google_drive', 'onedrive', 'dropbox')),
  display_name text NOT NULL CHECK (length(btrim(display_name)) > 0),
  provider_account_ref text NOT NULL,
  connection_state text NOT NULL DEFAULT 'connected'
    CHECK (connection_state IN ('connected', 'temporarily_unavailable', 'reauth_required', 'permission_revoked', 'disconnected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id)
);

CREATE TABLE physical_source_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  provider_kind text NOT NULL
    CHECK (provider_kind IN ('local_fs', 'nas_smb', 'google_drive', 'onedrive', 'dropbox')),
  provider_object_id text,
  os_device_id text,
  os_inode text,
  size_bytes bigint,
  header_sha256 char(64),
  last_verified_name text NOT NULL,
  last_verified_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id)
);

-- Per-device NAS/local path mapping; NEVER stores NAS passwords or SMB session tokens
CREATE TABLE device_source_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  connection_id uuid NOT NULL,
  device_id uuid NOT NULL,
  account_id uuid NOT NULL REFERENCES accounts(id),
  local_path_hint text NOT NULL,
  verified_fingerprint text,
  availability_state text NOT NULL DEFAULT 'available',
  last_observed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (connection_id, device_id, account_id),
  FOREIGN KEY (connection_id, org_id) REFERENCES storage_connections(id, org_id)
);

CREATE TABLE source_inclusions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  connection_id uuid NOT NULL,
  project_id uuid,
  section_scope text NOT NULL
    CHECK (section_scope IN ('work_space', 'project_documents', 'organisation_library', 'project_library', 'note_attachment', 'meeting_attachment')),
  physical_identity_id uuid NOT NULL,
  is_folder_root boolean NOT NULL,
  hidden_from_section boolean NOT NULL DEFAULT false,
  disconnected_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id),
  FOREIGN KEY (connection_id, org_id) REFERENCES storage_connections(id, org_id),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id),
  FOREIGN KEY (physical_identity_id, org_id) REFERENCES physical_source_identities(id, org_id)
);

CREATE TABLE section_file_contexts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  inclusion_id uuid NOT NULL UNIQUE,
  description text,
  stage text,
  progress text CHECK (progress IS NULL OR progress IN ('Not Started', 'In Progress', 'Nearly Complete', 'Complete')),
  reference_number text,
  detected_application text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (inclusion_id, org_id) REFERENCES source_inclusions(id, org_id)
);

CREATE TABLE export_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  requested_by_account_id uuid NOT NULL REFERENCES accounts(id),
  scope text NOT NULL CHECK (scope IN ('project', 'organisation', 'personal')),
  project_id uuid,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'preparing', 'ready', 'partial', 'failed', 'expired')),
  manifest jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id)
);

-- PostgreSQL structured + full-text search baseline (SEARCH-01)
CREATE INDEX projects_fts_idx
  ON projects USING GIN (to_tsvector('english', name));

CREATE INDEX project_notes_fts_idx
  ON project_notes USING GIN (to_tsvector('english', title || ' ' || content));
