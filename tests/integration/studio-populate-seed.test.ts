import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DatabaseService } from '../../apps/api/src/common/database/database.service';
import { seedStudioPopulateDatabase } from '../../apps/desktop/demo-server/studio-populate-seed';

describe('creative os populate — Deterministic Studio Population Seeder', () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const d of dirs.splice(0)) {
      fs.rmSync(d, { recursive: true, force: true });
    }
  });

  it('seeds 3 Organisations, 30 authenticated accounts, 25 Projects, 200 Notes, 18 Companies, 150 Contacts, and 100 Pins cleanly and idempotently', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cwos-populate-test-'));
    dirs.push(dir);

    const db = new DatabaseService();
    await db.init({ pgliteDataDir: path.join(dir, 'pgdata') });
    try {
      const first = await seedStudioPopulateDatabase(db, dir);
      expect(first.seeded).toBe(true);
      expect(first.counts).toEqual({
        organisations: 3,
        accounts: 30,
        projects: 25,
        notes: 200,
        companies: 18,
        contacts: 150,
        pins: 100
      });

      // Verify local-users.json has all 30 sign-in credentials
      const users = JSON.parse(fs.readFileSync(path.join(dir, 'local-users.json'), 'utf8')) as Record<string, unknown>;
      expect(Object.keys(users)).toHaveLength(30);
      expect(users['owner@meridian-arch.test']).toBeTruthy();

      // Verify idempotency on second run
      const second = await seedStudioPopulateDatabase(db, dir);
      expect(second.seeded).toBe(false);

      // Devices learn Projects and Notes from the change feed: one entry each, and none added twice.
      const feed = await db.query<{ entries: string; projects: string }>(
        `SELECT COUNT(*)::text AS entries, COUNT(DISTINCT record_id)::text AS projects FROM sync_change_log WHERE record_kind = 'project'`
      );
      expect(feed.rows[0]).toEqual({ entries: '25', projects: '25' });
      expect((await db.query(`SELECT 1 FROM sync_change_log WHERE record_kind = 'project_note'`)).rows).toHaveLength(200);
    } finally {
      await db.onModuleDestroy();
    }
  }, 30_000);
});
