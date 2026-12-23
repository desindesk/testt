import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { SourceCapabilityRegistry } from '../../apps/desktop/main/source-registry/capability-registry';
import { ProjectStorage } from '../../apps/desktop/main/storage/project-storage';
import { invokeNestHttp } from './http-harness';

describe('Project folders on the server (UX-101)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let folder: string;
  const adapter = new TestHmacIdentityAdapter('ux101-integration-secret-min-32chars!');

  beforeAll(async () => {
    folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-ux101-api-'));
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({ identityAdapter: adapter, databaseService: db });
    await app.init();
  });
  afterAll(async () => {
    await app.close();
    await fs.rm(folder, { recursive: true, force: true });
  });

  const person = async (name: string) => {
    const accountId = crypto.randomUUID(), email = `${name}.ux101@studio.test`, providerSubject = `auth0|${name}-ux101`;
    await db.query(`INSERT INTO accounts (id, canonical_email, email_verified_at, display_name) VALUES ($1, $2, now(), $3)`, [accountId, email, name]);
    await db.query(`INSERT INTO auth_identities (account_id, issuer, provider_subject) VALUES ($1, 'auth0', $2)`, [accountId, providerSubject]);
    const token = adapter.signToken({ issuer: 'auth0', providerSubject, email, emailVerified: true });
    return (method: string, route: string, body?: unknown) =>
      invokeNestHttp(app, route, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  };

  it('lets another computer see that the Project has a folder, by name only', async () => {
    const owner = await person('owner');
    const { orgId } = await (await owner('POST', '/v1/orgs', { displayName: 'UX-101 Studio' })).json<{ orgId: string }>();
    const { projectId } = await (await owner('POST', '/v1/projects', { idempotencyKey: crypto.randomUUID(), name: 'Harbour House' })).json<{ projectId: string }>();

    // The desktop service itself sends the requests, with the local database replaced by what it needs here.
    const projectFolder = path.join(folder, 'Harbour House');
    await fs.mkdir(projectFolder);
    const registry = new SourceCapabilityRegistry();
    const store = {
      onSessionLocked: () => undefined, isLocked: () => false,
      getActiveSession: () => ({ accountId: 'a', orgId, deviceId: crypto.randomUUID() }),
      saveStorageRecord: () => undefined, deleteStorageRecord: () => undefined, listStorageRecords: () => [],
      listRecords: () => [{ recordKind: 'project', recordId: projectId, syncState: 'server_accepted' }]
    };
    const storage = new ProjectStorage(store as never, registry, async () => null);
    storage.restore();
    await registry.connectFolder({ contextId: projectId, folderPath: projectFolder, providerKind: 'local_fs', sectionScope: 'work_space', needsPublishing: true });
    const statuses: number[] = [];
    await storage.publish(async (route, body) => {
      const response = await owner('POST', route, body);
      statuses.push(response.status);
      if (response.status !== 201) throw new Error(String(response.status));
      return response.json<Record<string, unknown>>();
    });
    expect(statuses).toEqual([201, 201, 201]);

    const seen = await (await owner('GET', `/v1/sources/projects/${projectId}/work-space`)).json<{ connections: unknown[] }>();
    expect(seen.connections).toMatchObject([{ providerKind: 'local_fs', displayName: 'Harbour House', isFolderRoot: true, disconnectedAt: null }]);
    const mappings = await db.query('SELECT 1 FROM device_source_mappings');
    expect(mappings.rows).toHaveLength(0);
    const everything = JSON.stringify((await db.query('SELECT * FROM storage_connections')).rows) + JSON.stringify((await db.query('SELECT * FROM source_inclusions')).rows);
    expect(everything).not.toContain(path.basename(folder));
  });

  it('no longer lets a signed-in person read or create folders on the server', async () => {
    const guest = await person('guest');
    for (const route of ['verify', 'browse', 'create-project-dir']) {
      const response = await guest('POST', `/v1/sources/storage/${route}`, { kind: 'local', location: folder, rootPath: folder, projectName: 'Intruder' });
      expect(response.status, route).toBe(404);
    }
    expect(await fs.readdir(folder)).not.toContain('Intruder');
  });
});
