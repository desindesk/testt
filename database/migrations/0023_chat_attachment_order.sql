-- Keeps a message's attachments in the order the sender chose.
-- Rows inserted in one transaction share created_at, so it cannot order them.
ALTER TABLE chat_attachments
  ADD COLUMN IF NOT EXISTS position integer;
