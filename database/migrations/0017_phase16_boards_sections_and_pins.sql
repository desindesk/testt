-- Creative Work OS — Migration 0017: Phase 16 Personal Boards, Ordered Sections, Placements & Pinned
-- Authority: Product §§5.1-5.2, 21-24; UX §§20A.1-20A.8, 27, 34.3; Tech §§20, 22.1-22.2

ALTER TABLE private_boards
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS trashed_at timestamptz;

CREATE TABLE IF NOT EXISTS board_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  board_id uuid NOT NULL REFERENCES private_boards(id) ON DELETE CASCADE,
  owner_account_id uuid NOT NULL REFERENCES accounts(id),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  sort_order integer NOT NULL DEFAULT 0,
  is_collapsed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS board_sections_board_idx
  ON board_sections (board_id, sort_order ASC);

ALTER TABLE board_placements
  ADD COLUMN IF NOT EXISTS section_id uuid REFERENCES board_sections(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

ALTER TABLE board_placements
  DROP CONSTRAINT IF EXISTS board_placements_target_kind_check;

ALTER TABLE board_placements
  ADD CONSTRAINT board_placements_target_kind_check
    CHECK (
      target_kind IN (
        'project',
        'work_space_file',
        'work_space_folder',
        'project_document',
        'project_note',
        'task',
        'schedule_event',
        'meeting',
        'project_library_item',
        'organisation_library_item',
        'member',
        'team',
        'contact_person',
        'contact_company',
        'source_inclusion'
      )
    );

-- Enforce one placement per source identity per destination (unsectioned area or named Section)
CREATE UNIQUE INDEX IF NOT EXISTS board_placements_unsectioned_uniq
  ON board_placements (board_id, target_kind, target_id)
  WHERE section_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS board_placements_section_uniq
  ON board_placements (board_id, section_id, target_kind, target_id)
  WHERE section_id IS NOT NULL;

ALTER TABLE user_pins
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

ALTER TABLE user_pins
  DROP CONSTRAINT IF EXISTS user_pins_target_kind_check;

ALTER TABLE user_pins
  ADD CONSTRAINT user_pins_target_kind_check
    CHECK (
      target_kind IN (
        'project',
        'work_space_file',
        'work_space_folder',
        'project_library_item',
        'organisation_library_item',
        'project_document',
        'source_inclusion',
        'project_note',
        'board',
        'task'
      )
    );
