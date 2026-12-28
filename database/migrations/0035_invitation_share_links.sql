ALTER TABLE org_invitations ADD COLUMN share_token_hash text;

CREATE UNIQUE INDEX org_invitations_share_token_hash_idx
  ON org_invitations (share_token_hash) WHERE share_token_hash IS NOT NULL;
