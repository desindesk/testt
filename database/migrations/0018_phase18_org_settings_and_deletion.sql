-- Creative Work OS — Migration 0018: Phase 18 Organisation Settings, Billing Details & 30-Day Deletion Recovery
-- Authority: Product §§3A.4-3A.6, 4.5, 22.1, 24-25; UX §§10.1-10.7, 14.1, 45; Tech §§4, 20-21, 26-27

ALTER TABLE organisations
  ADD COLUMN IF NOT EXISTS website text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS contact_email text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS phone_number text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS address text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS billing_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS billing_address text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS billing_tax_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS billing_invoice_email text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS subscription_cancel_at_period_end boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS deletion_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS deletion_recovery_deadline timestamptz,
  ADD COLUMN IF NOT EXISTS deletion_requested_by_account_id uuid REFERENCES accounts(id);
