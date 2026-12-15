-- Creative Work OS — Migration 0015: Phase 14 Meetings, Agenda, Minutes, Related Tasks & Supporting Relations
-- Authority: Product §§17.2-17.6, 18, 20, 22-24; UX §§14.1, 20C, 25, 26; Tech §§5.3, 9, 20, 24-25

-- 1. Extend continuity_schedule_items with separate Agenda/Minutes content & revision counters
--    (One single Meeting identity shared between Schedule and Meetings!)
ALTER TABLE continuity_schedule_items
  ADD COLUMN IF NOT EXISTS minutes_text text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS agenda_revision bigint NOT NULL DEFAULT 1 CHECK (agenda_revision > 0),
  ADD COLUMN IF NOT EXISTS minutes_revision bigint NOT NULL DEFAULT 1 CHECK (minutes_revision > 0);

-- 2. Recoverable rich-text revisions for concurrent Agenda / Minutes edits (never silent overwrite)
CREATE TABLE IF NOT EXISTS meeting_document_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  meeting_id uuid NOT NULL,
  doc_kind text NOT NULL CHECK (doc_kind IN ('agenda', 'minutes')),
  revision bigint NOT NULL CHECK (revision > 0),
  content_html text NOT NULL DEFAULT '',
  is_conflict_copy boolean NOT NULL DEFAULT false,
  author_account_id uuid NOT NULL REFERENCES accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (meeting_id, org_id) REFERENCES continuity_schedule_items(id, org_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS meeting_document_revisions_idx
  ON meeting_document_revisions (org_id, meeting_id, doc_kind, created_at DESC);

-- 3. Meeting <-> Task relationship (references normal continuity_task_records; never Meeting-only Tasks)
CREATE TABLE IF NOT EXISTS meeting_related_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  meeting_id uuid NOT NULL,
  task_id uuid NOT NULL,
  created_by_account_id uuid NOT NULL REFERENCES accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (meeting_id, task_id),
  FOREIGN KEY (meeting_id, org_id) REFERENCES continuity_schedule_items(id, org_id) ON DELETE CASCADE,
  FOREIGN KEY (task_id, org_id) REFERENCES continuity_task_records(id, org_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS meeting_related_tasks_meeting_idx
  ON meeting_related_tasks (org_id, meeting_id);

-- 4. Generic Related items (strictly excludes Tasks, Projects, People/Contacts, and other Meetings)
CREATE TABLE IF NOT EXISTS meeting_related_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  meeting_id uuid NOT NULL,
  target_kind text NOT NULL
    CHECK (
      target_kind IN (
        'work_space_file',
        'project_library_item',
        'organisation_library_item',
        'project_document',
        'schedule_event'
      )
    ),
  target_id uuid NOT NULL,
  display_label_snapshot text NOT NULL DEFAULT '',
  created_by_account_id uuid NOT NULL REFERENCES accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (meeting_id, target_kind, target_id),
  FOREIGN KEY (meeting_id, org_id) REFERENCES continuity_schedule_items(id, org_id) ON DELETE CASCADE
);
