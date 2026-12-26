-- Signing in with Apple, beside Google and Microsoft (owner, 2026-12-25).
ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_primary_auth_method_check;
ALTER TABLE accounts ADD CONSTRAINT accounts_primary_auth_method_check
  CHECK (primary_auth_method IS NULL OR primary_auth_method IN ('email_password', 'google', 'microsoft', 'apple'));
ALTER TABLE auth_identities DROP CONSTRAINT IF EXISTS auth_identities_provider_kind_check;
ALTER TABLE auth_identities ADD CONSTRAINT auth_identities_provider_kind_check
  CHECK (provider_kind IN ('email_password', 'google', 'microsoft', 'apple'));
ALTER TABLE auth_sessions DROP CONSTRAINT IF EXISTS auth_sessions_auth_method_check;
ALTER TABLE auth_sessions ADD CONSTRAINT auth_sessions_auth_method_check
  CHECK (auth_method IS NULL OR auth_method IN ('email_password', 'google', 'microsoft', 'apple'));
