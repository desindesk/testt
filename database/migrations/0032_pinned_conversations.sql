-- A conversation with AI & Search can be pinned. This is not the Pin of the workspace sidebar (owner, 2026-12-25).
ALTER TABLE ask_conversations ADD COLUMN IF NOT EXISTS pinned boolean NOT NULL DEFAULT false;
