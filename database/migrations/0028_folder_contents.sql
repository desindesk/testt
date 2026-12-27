-- The desktop app tells the server which files are in a registered folder. A file that is no longer in the folder is kept
-- with its details and marked, so it comes back complete when the file does. A file a person removed is not marked.
ALTER TABLE source_inclusions ADD COLUMN IF NOT EXISTS gone_from_storage boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS source_inclusions_connection_idx ON source_inclusions (connection_id);
CREATE INDEX IF NOT EXISTS source_inclusions_identity_idx ON source_inclusions (physical_identity_id);
