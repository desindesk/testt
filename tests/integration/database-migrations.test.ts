import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createDatabaseHandle, runMigrations } from '@cwos/database';

const migrationsDir = path.resolve(__dirname, '../../database/migrations');

describe('Database migrations', () => {
  const tmpDirs: string[] = [];
  afterAll(async () => {
    for (const d of tmpDirs) await fs.rm(d, { recursive: true, force: true });
  });

  it('applies all migrations once, skips them on the next run, and refuses to re-run an applied migration whose file changed', async () => {
    const db = await createDatabaseHandle();
    try {
      const first = await runMigrations(db, migrationsDir);
      const files = (await fs.readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
      expect(first).toEqual(files);
      expect(await runMigrations(db, migrationsDir)).toEqual([]);

      // Same files, but one already-applied migration edited after the fact.
      const changedDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-migrations-'));
      tmpDirs.push(changedDir);
      for (const f of files) await fs.copyFile(path.join(migrationsDir, f), path.join(changedDir, f));
      await fs.appendFile(path.join(changedDir, files[0]!), '\n-- edited after release\n');

      await expect(runMigrations(db, changedDir)).rejects.toThrow(`Migration checksum mismatch for ${files[0]}`);
      // Nothing was re-applied or recorded twice.
      const rows = await db.query<{ n: string }>('SELECT count(*)::text AS n FROM schema_migrations');
      expect(Number(rows.rows[0]!.n)).toBe(files.length);
    } finally {
      await db.close();
    }
  }, 60_000);
});
