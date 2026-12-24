-- Creative Work OS — Migration 0020: Milanote-Style Visual Boards (Freeform Infinite Canvas)
-- Supersedes Phase 16 stacked/grid/reference-only limitations while preserving all existing Boards, Sections, and Placements.
-- Personal Board privacy remains the default; sharing is strictly explicit and never grants Project or physical storage access.

ALTER TABLE private_boards
  ADD COLUMN IF NOT EXISTS parent_board_id uuid REFERENCES private_boards(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS icon text NOT NULL DEFAULT 'board',
  ADD COLUMN IF NOT EXISTS cover_color text NOT NULL DEFAULT '#182137',
  ADD COLUMN IF NOT EXISTS background_style text NOT NULL DEFAULT 'dots'
    CHECK (background_style IN ('dots', 'grid', 'plain')),
  ADD COLUMN IF NOT EXISTS sharing_mode text NOT NULL DEFAULT 'private'
    CHECK (sharing_mode IN ('private', 'shared')),
  ADD COLUMN IF NOT EXISTS is_template boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS template_category text,
  ADD COLUMN IF NOT EXISTS migrated_to_canvas boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS private_boards_parent_idx
  ON private_boards (org_id, parent_board_id);

CREATE TABLE IF NOT EXISTS board_canvas_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  board_id uuid NOT NULL REFERENCES private_boards(id) ON DELETE CASCADE,
  created_by_account_id uuid NOT NULL REFERENCES accounts(id),
  kind text NOT NULL CHECK (
    kind IN (
      'note',
      'sticky_note',
      'text',
      'link',
      'todo_list',
      'nested_board',
      'board_shortcut',
      'column',
      'image',
      'file_ref',
      'folder_ref',
      'shape',
      'drawing',
      'swatch',
      'table',
      'document',
      'video',
      'audio',
      'map',
      'comment_pin',
      'cwos_record'
    )
  ),
  x double precision NOT NULL DEFAULT 0,
  y double precision NOT NULL DEFAULT 0,
  width double precision NOT NULL DEFAULT 260,
  height double precision,
  z_index integer NOT NULL DEFAULT 1,
  rotation double precision NOT NULL DEFAULT 0,
  locked boolean NOT NULL DEFAULT false,
  group_id uuid,
  parent_column_id uuid REFERENCES board_canvas_items(id) ON DELETE SET NULL,
  column_sort_order integer NOT NULL DEFAULT 0,
  in_unsorted boolean NOT NULL DEFAULT false,
  synced_note_group_id uuid,
  linked_board_id uuid REFERENCES private_boards(id) ON DELETE SET NULL,
  source_target_kind text,
  source_target_id uuid,
  source_project_id uuid,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  row_revision bigint NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS board_canvas_items_board_idx
  ON board_canvas_items (board_id, in_unsorted, z_index ASC);

CREATE INDEX IF NOT EXISTS board_canvas_items_column_idx
  ON board_canvas_items (parent_column_id, column_sort_order ASC)
  WHERE parent_column_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS board_canvas_items_synced_note_idx
  ON board_canvas_items (org_id, synced_note_group_id)
  WHERE synced_note_group_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS board_connectors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  board_id uuid NOT NULL REFERENCES private_boards(id) ON DELETE CASCADE,
  source_item_id uuid REFERENCES board_canvas_items(id) ON DELETE CASCADE,
  target_item_id uuid REFERENCES board_canvas_items(id) ON DELETE CASCADE,
  source_anchor text NOT NULL DEFAULT 'auto',
  target_anchor text NOT NULL DEFAULT 'auto',
  x1 double precision NOT NULL DEFAULT 0,
  y1 double precision NOT NULL DEFAULT 0,
  x2 double precision NOT NULL DEFAULT 180,
  y2 double precision NOT NULL DEFAULT 80,
  curve_type text NOT NULL DEFAULT 'curved' CHECK (curve_type IN ('straight', 'curved', 'elbow')),
  stroke_color text NOT NULL DEFAULT '#182137',
  stroke_width double precision NOT NULL DEFAULT 2,
  line_style text NOT NULL DEFAULT 'solid' CHECK (line_style IN ('solid', 'dashed', 'dotted')),
  start_head text NOT NULL DEFAULT 'none' CHECK (start_head IN ('none', 'arrow', 'dot')),
  end_head text NOT NULL DEFAULT 'arrow' CHECK (end_head IN ('none', 'arrow', 'dot')),
  label text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS board_connectors_board_idx
  ON board_connectors (board_id);

CREATE TABLE IF NOT EXISTS board_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  board_id uuid NOT NULL REFERENCES private_boards(id) ON DELETE CASCADE,
  shared_with_account_id uuid NOT NULL REFERENCES accounts(id),
  granted_by_account_id uuid NOT NULL REFERENCES accounts(id),
  access_level text NOT NULL CHECK (access_level IN ('view', 'comment', 'edit')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (board_id, shared_with_account_id)
);

CREATE INDEX IF NOT EXISTS board_shares_account_idx
  ON board_shares (org_id, shared_with_account_id);

CREATE TABLE IF NOT EXISTS board_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  board_id uuid NOT NULL REFERENCES private_boards(id) ON DELETE CASCADE,
  item_id uuid REFERENCES board_canvas_items(id) ON DELETE CASCADE,
  parent_comment_id uuid REFERENCES board_comments(id) ON DELETE CASCADE,
  author_account_id uuid NOT NULL REFERENCES accounts(id),
  body text NOT NULL CHECK (length(btrim(body)) > 0),
  reactions jsonb NOT NULL DEFAULT '{}'::jsonb,
  resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS board_comments_board_idx
  ON board_comments (board_id, created_at ASC);

CREATE TABLE IF NOT EXISTS board_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organisations(id),
  created_by_account_id uuid NOT NULL REFERENCES accounts(id),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  category text NOT NULL DEFAULT 'Studio',
  description text NOT NULL DEFAULT '',
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
