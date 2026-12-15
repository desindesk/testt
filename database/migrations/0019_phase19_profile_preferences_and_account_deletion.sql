-- Creative Work OS — Migration 0019: Phase 19 Account Preferences (Appearance & Independent Notifications)
-- Authority: Product §§3A.1-3A.2, 3A.6-3A.7, 6, 20.1, 23-25; UX §§14.1, 39.1-39.4, 40, 45

CREATE TABLE IF NOT EXISTS account_preferences (
  account_id uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  appearance_mode text NOT NULL DEFAULT 'system'
    CHECK (appearance_mode IN ('light', 'dark', 'system')),
  notification_in_app jsonb NOT NULL DEFAULT '{"tasks":true,"comments":true,"mentions":true,"schedule":true,"reminders":true}'::jsonb,
  notification_email jsonb NOT NULL DEFAULT '{"tasks":true,"comments":false,"mentions":true,"schedule":true,"reminders":true}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
