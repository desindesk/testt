-- Creative Work OS — Migration 0022: Integrated Chat and personal layout preferences
-- Authority: product owner approval 2026-12-16 (supersedes the MVP exclusion of native chat).

CREATE TABLE IF NOT EXISTS chat_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  kind text NOT NULL CHECK (kind IN ('direct', 'group', 'project', 'team')),
  title text,
  project_id uuid,
  team_id uuid,
  -- Sorted account pair, so two people can only ever have one direct conversation.
  direct_key text,
  created_by_account_id uuid NOT NULL REFERENCES accounts(id),
  -- last_seq orders messages. change_seq also moves on edits, deletions, reactions and pins.
  last_seq bigint NOT NULL DEFAULT 0,
  change_seq bigint NOT NULL DEFAULT 0,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, org_id),
  FOREIGN KEY (project_id, org_id) REFERENCES projects(id, org_id),
  FOREIGN KEY (team_id, org_id) REFERENCES org_teams(id, org_id),
  CHECK (
    (kind = 'direct' AND direct_key IS NOT NULL AND project_id IS NULL AND team_id IS NULL) OR
    (kind = 'group' AND length(btrim(title)) > 0 AND project_id IS NULL AND team_id IS NULL) OR
    (kind = 'project' AND project_id IS NOT NULL AND team_id IS NULL) OR
    (kind = 'team' AND team_id IS NOT NULL AND project_id IS NULL)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS chat_conversations_direct_idx ON chat_conversations (org_id, direct_key) WHERE kind = 'direct';
CREATE UNIQUE INDEX IF NOT EXISTS chat_conversations_project_idx ON chat_conversations (org_id, project_id) WHERE kind = 'project';
CREATE UNIQUE INDEX IF NOT EXISTS chat_conversations_team_idx ON chat_conversations (org_id, team_id) WHERE kind = 'team';
CREATE INDEX IF NOT EXISTS chat_conversations_recent_idx ON chat_conversations (org_id, last_message_at DESC, id DESC);

-- For direct and group conversations a live row IS the membership. For project and team conversations access comes
-- from the Project or Team, and this row only holds personal state such as the read position.
CREATE TABLE IF NOT EXISTS chat_members (
  conversation_id uuid NOT NULL,
  org_id uuid NOT NULL,
  account_id uuid NOT NULL REFERENCES accounts(id),
  membership_id uuid NOT NULL,
  member_generation bigint NOT NULL CHECK (member_generation > 0),
  is_owner boolean NOT NULL DEFAULT false,
  left_at timestamptz,
  -- A person added later sees messages after this point only.
  visible_from_seq bigint NOT NULL DEFAULT 0,
  last_read_seq bigint NOT NULL DEFAULT 0,
  last_delivered_seq bigint NOT NULL DEFAULT 0,
  muted boolean NOT NULL DEFAULT false,
  pinned_at timestamptz,
  archived_at timestamptz,
  PRIMARY KEY (conversation_id, account_id),
  FOREIGN KEY (conversation_id, org_id) REFERENCES chat_conversations(id, org_id) ON DELETE CASCADE,
  FOREIGN KEY (membership_id, org_id) REFERENCES memberships(id, org_id)
);
CREATE INDEX IF NOT EXISTS chat_members_account_idx ON chat_members (org_id, account_id) WHERE left_at IS NULL;

CREATE TABLE IF NOT EXISTS chat_messages (
  -- Chosen by the sender's device, so a retried send cannot create a second message.
  id uuid PRIMARY KEY,
  conversation_id uuid NOT NULL,
  org_id uuid NOT NULL,
  seq bigint NOT NULL CHECK (seq > 0),
  change_seq bigint NOT NULL CHECK (change_seq > 0),
  sender_account_id uuid NOT NULL REFERENCES accounts(id),
  body text NOT NULL DEFAULT '' CHECK (length(body) <= 8000),
  reply_to_id uuid,
  is_forwarded boolean NOT NULL DEFAULT false,
  mentions uuid[] NOT NULL DEFAULT '{}',
  linked_project_id uuid,
  pinned_at timestamptz,
  pinned_by_account_id uuid REFERENCES accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  UNIQUE (conversation_id, seq),
  UNIQUE (id, conversation_id),
  FOREIGN KEY (conversation_id, org_id) REFERENCES chat_conversations(id, org_id) ON DELETE CASCADE,
  FOREIGN KEY (linked_project_id, org_id) REFERENCES projects(id, org_id)
);
CREATE INDEX IF NOT EXISTS chat_messages_changes_idx ON chat_messages (conversation_id, change_seq);
CREATE INDEX IF NOT EXISTS chat_messages_pinned_idx ON chat_messages (conversation_id, pinned_at DESC) WHERE pinned_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS chat_messages_created_idx ON chat_messages (org_id, created_at);
CREATE INDEX IF NOT EXISTS chat_messages_search_idx ON chat_messages USING gin (to_tsvector('simple', body)) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS chat_reactions (
  message_id uuid NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounts(id),
  emoji text NOT NULL CHECK (length(emoji) BETWEEN 1 AND 32),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, account_id, emoji)
);

CREATE TABLE IF NOT EXISTS chat_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  conversation_id uuid NOT NULL,
  -- Null between upload and send. Unsent uploads are removed after a day.
  message_id uuid REFERENCES chat_messages(id) ON DELETE CASCADE,
  uploaded_by_account_id uuid NOT NULL REFERENCES accounts(id),
  kind text NOT NULL CHECK (kind IN ('upload', 'reference')),
  -- A reference never carries access. The target is authorised again for each reader.
  ref_kind text CHECK (ref_kind IN ('project', 'task', 'meeting', 'note', 'project_file', 'library_document')),
  ref_id uuid,
  ref_project_id uuid,
  file_name text,
  media_type text,
  byte_size bigint CHECK (byte_size >= 0),
  storage_key text,
  -- clock_timestamp keeps items added in one transaction in the order the sender chose.
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (conversation_id, org_id) REFERENCES chat_conversations(id, org_id) ON DELETE CASCADE,
  CHECK (
    (kind = 'upload' AND storage_key IS NOT NULL AND file_name IS NOT NULL AND ref_kind IS NULL) OR
    (kind = 'reference' AND ref_kind IS NOT NULL AND ref_id IS NOT NULL AND storage_key IS NULL)
  )
);
CREATE INDEX IF NOT EXISTS chat_attachments_message_idx ON chat_attachments (message_id);
CREATE INDEX IF NOT EXISTS chat_attachments_storage_idx ON chat_attachments (storage_key) WHERE storage_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS chat_attachments_unsent_idx ON chat_attachments (created_at) WHERE message_id IS NULL;

-- Uploads stay off until an Owner or Admin approves the configured storage location.
CREATE TABLE IF NOT EXISTS chat_org_settings (
  org_id uuid PRIMARY KEY REFERENCES organisations(id),
  uploads_enabled boolean NOT NULL DEFAULT false,
  retention_days integer CHECK (retention_days BETWEEN 30 AND 3650),
  updated_by_account_id uuid REFERENCES accounts(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chat_account_settings (
  account_id uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  share_read_receipts boolean NOT NULL DEFAULT true,
  notify text NOT NULL DEFAULT 'mentions' CHECK (notify IN ('all', 'mentions', 'none')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE in_app_notifications DROP CONSTRAINT IF EXISTS in_app_notifications_category_check;
ALTER TABLE in_app_notifications
  ADD CONSTRAINT in_app_notifications_category_check
    CHECK (
      category IN (
        'member_offboarded', 'team_impact', 'ownership_governance', 'mandatory_security',
        'task_activity', 'task_assignment', 'task_mention', 'task_reassignment_request',
        'schedule_invitation', 'schedule_update', 'schedule_cancellation', 'reminder_due',
        'chat_message'
      )
    );

-- Personal arrangement of sections and tabs. Never affects anyone else.
CREATE TABLE IF NOT EXISTS user_layout_preferences (
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES organisations(id),
  layout_key text NOT NULL CHECK (layout_key ~ '^[a-z_]{1,40}$'),
  layout jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, org_id, layout_key)
);
