-- Files and folders a person registers outside a Project (Workspace). They belong to the account that owns their
-- connection. No Organisation role, Team or Project opens them.
ALTER TABLE source_inclusions DROP CONSTRAINT IF EXISTS source_inclusions_section_scope_check;
ALTER TABLE source_inclusions ADD CONSTRAINT source_inclusions_section_scope_check
  CHECK (section_scope IN ('work_space', 'project_documents', 'organisation_library', 'project_library', 'note_attachment', 'meeting_attachment', 'personal_workspace'));
ALTER TABLE source_inclusions ADD CONSTRAINT source_inclusions_personal_has_no_project
  CHECK (section_scope <> 'personal_workspace' OR project_id IS NULL);

-- A file that only the desktop app of this person lists has no registration of its own here. Its Pin says so.
ALTER TABLE user_pins ADD COLUMN IF NOT EXISTS on_device boolean NOT NULL DEFAULT false;

-- Pin also takes Meetings. Tasks, Notes and Boards were already allowed here.
ALTER TABLE user_pins DROP CONSTRAINT IF EXISTS user_pins_target_kind_check;
ALTER TABLE user_pins ADD CONSTRAINT user_pins_target_kind_check
  CHECK (target_kind IN ('project', 'work_space_file', 'work_space_folder', 'project_library_item', 'organisation_library_item',
    'project_document', 'source_inclusion', 'project_note', 'board', 'task', 'meeting'));
