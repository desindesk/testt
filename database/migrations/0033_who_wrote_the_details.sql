-- Library details say who wrote a description last, and when (UX 34.2). Older rows have no name.
ALTER TABLE section_file_contexts ADD COLUMN IF NOT EXISTS updated_by_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL;
