-- Creative Work OS — Migration 0004: Phase 01 Authentication, Identity, Pre-Home & Invitations
-- Authority: Product §§3A.1–3A.5; UX §§39, 41; Technical §§4, 20, 33, 34

ALTER TABLE accounts
  ADD COLUMN IF NOT EXISTS primary_auth_method text
    CHECK (primary_auth_method IS NULL OR primary_auth_method IN ('email_password', 'google', 'microsoft')),
  ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS privacy_acknowledged_at timestamptz,
  ADD COLUMN IF NOT EXISTS marketing_opt_in boolean NOT NULL DEFAULT false;

ALTER TABLE auth_identities
  ADD COLUMN IF NOT EXISTS provider_kind text NOT NULL DEFAULT 'email_password'
    CHECK (provider_kind IN ('email_password', 'google', 'microsoft')),
  ADD COLUMN IF NOT EXISTS verified_provider_email citext,
  ADD COLUMN IF NOT EXISTS is_primary boolean NOT NULL DEFAULT false;

ALTER TABLE auth_sessions
  ADD COLUMN IF NOT EXISTS session_token_hash char(64) UNIQUE,
  ADD COLUMN IF NOT EXISTS auth_method text
    CHECK (auth_method IS NULL OR auth_method IN ('email_password', 'google', 'microsoft')),
  ADD COLUMN IF NOT EXISTS last_seen_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS auth_sessions_account_active_idx
  ON auth_sessions (account_id, expires_at DESC)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS auth_email_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id),
  purpose text NOT NULL CHECK (purpose IN ('signup_verification', 'email_change')),
  target_email citext NOT NULL CHECK (length(btrim(target_email::text)) > 0),
  token_hash char(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  superseded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auth_email_verifications_account_idx
  ON auth_email_verifications (account_id, purpose, created_at DESC);

CREATE TABLE IF NOT EXISTS auth_password_resets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id),
  token_hash char(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  superseded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auth_password_resets_account_idx
  ON auth_password_resets (account_id, created_at DESC);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  bucket_key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 1 CHECK (request_count >= 0)
);

ALTER TABLE organisations
  ADD COLUMN IF NOT EXISTS created_by_account_id uuid REFERENCES accounts(id),
  ADD COLUMN IF NOT EXISTS create_idempotency_key uuid,
  ADD COLUMN IF NOT EXISTS trial_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS organisations_create_idempotency_idx
  ON organisations (created_by_account_id, create_idempotency_key)
  WHERE created_by_account_id IS NOT NULL AND create_idempotency_key IS NOT NULL;

ALTER TABLE org_invitations
  ADD COLUMN IF NOT EXISTS invite_token_hash char(64) UNIQUE,
  ADD COLUMN IF NOT EXISTS accepted_by_account_id uuid REFERENCES accounts(id),
  ADD COLUMN IF NOT EXISTS accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS resend_count integer NOT NULL DEFAULT 0 CHECK (resend_count >= 0),
  ADD COLUMN IF NOT EXISTS last_sent_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS org_trial_notice_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  days_before_expiry integer NOT NULL CHECK (days_before_expiry IN (14, 7, 3, 1, 0)),
  scheduled_for timestamptz NOT NULL,
  sent_at timestamptz,
  cancelled_at timestamptz,
  UNIQUE (org_id, days_before_expiry)
);
