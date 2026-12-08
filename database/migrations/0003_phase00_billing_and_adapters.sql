-- Creative Work OS — Migration 0003: Adapter Protocol Tables (Billing Events, AI Consents, Delivery Journal)
-- Authority: Technical Specification §§14, 15, 32 (BILL-01, AI-DATA-01, EMAIL-VENDOR-01)

CREATE TABLE IF NOT EXISTS org_billing_subscriptions (
  org_id uuid PRIMARY KEY REFERENCES organisations(id),
  provider text NOT NULL DEFAULT 'stripe' CHECK (provider IN ('stripe')),
  external_customer_id text,
  external_subscription_id text,
  subscription_status text NOT NULL DEFAULT 'active'
    CHECK (subscription_status IN ('trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused')),
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  current_period_end timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS billing_events (
  provider text NOT NULL CHECK (provider IN ('stripe')),
  provider_event_id text PRIMARY KEY CHECK (length(btrim(provider_event_id)) > 0),
  org_id uuid REFERENCES organisations(id),
  event_type text NOT NULL CHECK (length(btrim(event_type)) > 0),
  payload jsonb NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS billing_events_org_idx
  ON billing_events (org_id, processed_at DESC);

CREATE TABLE IF NOT EXISTS ai_source_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  connection_id uuid NOT NULL,
  consent_mode text NOT NULL DEFAULT 'metadata_only'
    CHECK (consent_mode IN ('metadata_only', 'cloud_content_authorised')),
  granted_by_account_id uuid NOT NULL REFERENCES accounts(id),
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  UNIQUE (org_id, connection_id),
  FOREIGN KEY (connection_id, org_id) REFERENCES storage_connections(id, org_id)
);

CREATE TABLE IF NOT EXISTS email_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid REFERENCES organisations(id),
  idempotency_key text NOT NULL UNIQUE CHECK (length(btrim(idempotency_key)) > 0),
  recipient_email citext NOT NULL,
  template_name text NOT NULL,
  provider_name text NOT NULL,
  provider_message_id text,
  status text NOT NULL CHECK (status IN ('recorded_boundary', 'sent', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
