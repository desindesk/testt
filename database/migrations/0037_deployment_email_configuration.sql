ALTER TABLE auth_sessions ADD COLUMN platform_mfa_at timestamptz;

CREATE TABLE deployment_email_configuration (
  provider text PRIMARY KEY CHECK (provider = 'resend'),
  encrypted_api_key text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  revision integer NOT NULL DEFAULT 1
);

CREATE TABLE deployment_security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_account_id uuid NOT NULL REFERENCES accounts(id),
  action text NOT NULL CHECK (action IN ('resend_credential_replaced', 'email_test_accepted', 'email_test_failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE email_worker_health (
  id integer PRIMARY KEY CHECK (id = 1),
  last_seen timestamptz NOT NULL
);
