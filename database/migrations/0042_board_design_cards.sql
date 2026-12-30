-- Morpholio-inspired Architecture & Interior Design cards: material_card and furniture_card.
ALTER TABLE board_canvas_items DROP CONSTRAINT IF EXISTS board_canvas_items_kind_check;
ALTER TABLE board_canvas_items ADD CONSTRAINT board_canvas_items_kind_check CHECK (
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
    'cwos_record',
    'divider',
    'material_card',
    'furniture_card'
  )
);
