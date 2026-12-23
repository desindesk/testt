-- Creative Work OS — Migration 0024: Terms acceptance, first sign-in guide, AI use ledger
-- Authority: owner decisions 2026-12-22 (UX-031, UX-007, UX-024)

-- One row per account and terms version. A row is written only when the person accepts, and is never changed.
CREATE TABLE IF NOT EXISTS terms_acceptances (
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  terms_version text NOT NULL CHECK (length(btrim(terms_version)) > 0),
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, terms_version)
);

ALTER TABLE account_preferences
  ADD COLUMN IF NOT EXISTS onboarding jsonb NOT NULL DEFAULT '{}'::jsonb;

-- One row per question AI answered. The key is made from the request id and the question itself, so a retry counts
-- once and one id cannot hide several questions.
CREATE TABLE IF NOT EXISTS ai_usage_events (
  org_id uuid NOT NULL REFERENCES organisations(id),
  account_id uuid NOT NULL REFERENCES accounts(id),
  request_key char(64) NOT NULL,
  kind text NOT NULL CHECK (kind IN ('ask', 'ask_files', 'chat')),
  model text,
  input_tokens integer CHECK (input_tokens >= 0),
  output_tokens integer CHECK (output_tokens >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, account_id, request_key)
);

CREATE INDEX IF NOT EXISTS ai_usage_events_org_month_idx ON ai_usage_events (org_id, created_at DESC);
