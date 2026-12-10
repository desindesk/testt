-- Phase 06: File Connection Engine & Desktop Companion enhancements
-- Enforces §5.2 3-layer separation, §12 availability states, §23 physical-op ledger, and FILE-NAS-01 reconciliation.

ALTER TABLE storage_connections
  ADD COLUMN IF NOT EXISTS scope_ownership text NOT NULL DEFAULT 'organisation'
    CHECK (scope_ownership IN ('personal', 'organisation'));

ALTER TABLE storage_connections
  ADD COLUMN IF NOT EXISTS disconnected_at timestamptz;

ALTER TABLE physical_source_identities
  ADD COLUMN IF NOT EXISTS source_revision bigint NOT NULL DEFAULT 1;

ALTER TABLE physical_source_identities
  ADD COLUMN IF NOT EXISTS is_directory boolean NOT NULL DEFAULT false;

ALTER TABLE device_source_mappings
  ADD COLUMN IF NOT EXISTS last_checkpoint text;

ALTER TABLE device_source_mappings
  ADD COLUMN IF NOT EXISTS observation_epoch bigint NOT NULL DEFAULT 0;

ALTER TABLE device_source_mappings
  DROP CONSTRAINT IF EXISTS device_source_mappings_availability_state_check;

ALTER TABLE device_source_mappings
  ADD CONSTRAINT device_source_mappings_availability_state_check
    CHECK (availability_state IN (
      'available',
      'temporarily_unavailable',
      'storage_unavailable',
      'reauth_required',
      'permission_revoked',
      'provider_permission_revoked',
      'disconnected',
      'physically_deleted',
      'identity_ambiguous',
      'unindexed_unsupported'
    ));

-- Authoritative physical file operation audit & reconciliation ledger (NEVER queued in sync_operations)
CREATE TABLE IF NOT EXISTS physical_file_operations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  actor_account_id uuid NOT NULL REFERENCES accounts(id),
  device_id uuid NOT NULL,
  operation_kind text NOT NULL
    CHECK (operation_kind IN ('create_folder', 'rename', 'copy', 'move', 'delete_from_storage')),
  source_identity_id uuid NOT NULL,
  source_connection_id uuid,
  destination_connection_id uuid NOT NULL,
  source_context_id uuid NOT NULL,
  destination_context_id uuid NOT NULL,
  target_name text NOT NULL,
  collision_policy text NOT NULL CHECK (collision_policy IN ('keep_both', 'skip', 'replace')),
  is_cross_provider boolean NOT NULL DEFAULT false,
  state text NOT NULL
    CHECK (state IN (
      'proposed',
      'precondition_checked',
      'approved',
      'executing',
      'verifying',
      'confirmed',
      'partial_requires_review',
      'uncertain',
      'needs_reconciliation',
      'blocked',
      'failed_precondition',
      'cancelled'
    )),
  diagnostic_code text,
  diagnostic_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS physical_file_operations_org_state_idx
  ON physical_file_operations (org_id, state, updated_at DESC);
