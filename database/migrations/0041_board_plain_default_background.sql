-- Default newly created Visual Boards to a clean, minimal 'plain' background
-- (Dots and Grid remain available in Board View settings).
ALTER TABLE private_boards ALTER COLUMN background_style SET DEFAULT 'plain';
