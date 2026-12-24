import { INestApplication } from '@nestjs/common';
import crypto from 'node:crypto';
import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseService, TestHmacIdentityAdapter, createConfiguredNestApp } from '@cwos/api';
import { OutboxWorkerProcessor } from '@cwos/worker';
import { computePayloadDigest } from '@cwos/sync-contracts';
import { invokeNestHttp } from './http-harness';
import {
  DesktopSyncClient,
  EphemeralTestKeyProvider,
  LocalSqliteStore,
  SyncTransport
} from '../../apps/desktop/main/index';

describe('Phase 00 Vertical Slice: SQLite -> Sync Push/Pull -> Conflict -> Outbox Worker -> Export', () => {
  let app: INestApplication;
  let db: DatabaseService;
  const authAdapter = new TestHmacIdentityAdapter('phase00-sync-secret-key-min-32-chars!!');

  const request = (urlPath: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) =>
    invokeNestHttp(app, urlPath, init);

  beforeAll(async () => {
    db = new DatabaseService();
    await db.init();
    app = await createConfiguredNestApp({ identityAdapter: authAdapter, databaseService: db });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  function createHttpTransport(token: string): SyncTransport {
    return {
      async push(reqBody) {
        const res = await request(`/v1/sync/push`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(reqBody)
        });
        if (res.status >= 400) throw new Error(`Sync push failed: ${res.status}`);
        return res.json();
      },
      async pull(cursor) {
        const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
        const res = await request(`/v1/sync/pull${qs}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.status >= 400) throw new Error(`Sync pull failed: ${res.status}`);
        return res.json();
      },
      async bootstrap() {
        const res = await request(`/v1/sync/bootstrap`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.status >= 400) throw new Error(`Sync bootstrap failed: ${res.status}`);
        return res.json();
      }
    };
  }

  it('proves local save -> idempotent sync push -> worker outbox -> conflict preservation -> tampered op rejection -> ZIP export', async () => {
    const ownerAcc = crypto.randomUUID();
    const editorAcc = crypto.randomUUID();
    const device1 = crypto.randomUUID();
    const device2 = crypto.randomUUID();

    await db.query(
      `INSERT INTO accounts (id, canonical_email, email_verified_at, display_name)
       VALUES ($1, 'sync-owner@studio.example', now(), 'Sync Owner'),
              ($2, 'sync-editor@studio.example', now(), 'Sync Editor')`,
      [ownerAcc, editorAcc]
    );
    await db.query(
      `INSERT INTO auth_identities (account_id, issuer, provider_subject)
       VALUES ($1, 'auth0', 'sync-owner-sub'), ($2, 'auth0', 'sync-editor-sub')`,
      [ownerAcc, editorAcc]
    );

    const ownerToken = authAdapter.signToken({
      issuer: 'auth0',
      providerSubject: 'sync-owner-sub',
      email: 'sync-owner@studio.example',
      emailVerified: true,
      deviceId: device1
    });
    const editorToken = authAdapter.signToken({
      issuer: 'auth0',
      providerSubject: 'sync-editor-sub',
      email: 'sync-editor@studio.example',
      emailVerified: true,
      deviceId: device2
    });

    const orgRes = await request(`/v1/orgs`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Sync Studio' })
    });
    const { orgId } = (await orgRes.json()) as { orgId: string };

    const invRes = await request(`/v1/orgs/${orgId}/invite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'sync-editor@studio.example' })
    });
    const { invitationId } = (await invRes.json()) as { invitationId: string };
    const accRes = await request(`/v1/orgs/${orgId}/invitations/${invitationId}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${editorToken}` }
    });
    const { membershipId: editorMemId } = (await accRes.json()) as { membershipId: string };

    // Issue offline lease for Device 1 SQLite
    const leaseRes = await request(`/v1/sync/lease`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: device1, orgId })
    });
    const lease = await leaseRes.json();

    const store1 = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    store1.unlockSession({
      accountId: ownerAcc,
      orgId,
      deviceId: device1,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false
    });
    store1.storeOfflineLease(lease);

    // 1. Offline Project + Project Note saved locally atomically, with Note depending on Project opId
    const projectId = crypto.randomUUID();
    const noteId = crypto.randomUUID();

    const projSaved = store1.saveDraftAndEnqueueOp({
      recordKind: 'project',
      recordId: projectId,
      orgId,
      projectId,
      title: 'Pavilion Extension',
      content: '',
      baseRevision: 0,
      dependsOn: []
    });
    const noteSaved = store1.saveDraftAndEnqueueOp({
      recordKind: 'project_note',
      recordId: noteId,
      orgId,
      projectId,
      title: 'Structural Grid Notes',
      content: 'Initial 6m steel bay spacing',
      baseRevision: 0,
      dependsOn: [projSaved.opId]
    });

    const syncClient1 = new DesktopSyncClient(store1, createHttpTransport(ownerToken));
    const pushOut = await syncClient1.syncPendingOperations();
    expect(pushOut?.results).toHaveLength(2);
    expect(pushOut?.results[0]!.status).toBe('server_accepted');
    expect(pushOut?.results[1]!.status).toBe('server_accepted');
    expect(pushOut?.results[1]!.serverRevision).toBe(1);

    // Grant editor Edit access to the newly synced Project
    await request(`/v1/projects/${projectId}/direct-grants/${editorMemId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'edit' })
    });

    // 2. Separate background worker processes outbox job idempotently
    const worker = new OutboxWorkerProcessor();
    const processed = await worker.processNextBatch(db);
    expect(processed.some((j) => j.topic === 'index_project_note_fts' && j.outcome === 'completed')).toBe(true);

    // 3. Duplicate op replay returns exact stored response without creating duplicate records or jobs
    const duplicatePayload = { projectId, title: 'Structural Grid Notes', content: 'Initial 6m steel bay spacing' };
    const dupRes = await request(`/v1/sync/push`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: device1,
        orgId,
        operations: [
          {
            opId: noteSaved.opId,
            deviceId: device1,
            actorAccountId: ownerAcc,
            orgId,
            activationGeneration: 1,
            recordKind: 'project_note',
            recordId: noteId,
            baseRevision: 0,
            operationType: 'project_note_create',
            payload: duplicatePayload,
            payloadDigest: computePayloadDigest(duplicatePayload),
            dependsOn: [projSaved.opId],
            schemaVersion: 1,
            clientCreatedAt: new Date().toISOString()
          }
        ]
      })
    });
    const dupJson = (await dupRes.json()) as { results: Array<{ status: string; serverRevision: number }> };
    expect(dupJson.results[0]!.status).toBe('server_accepted');
    expect(dupJson.results[0]!.serverRevision).toBe(1);

    // 4. Tampered payload reuse of same opId MUST be rejected
    const tamperedPayload = { projectId, title: 'Tampered Title', content: 'Modified' };
    const tamperRes = await request(`/v1/sync/push`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: device1,
        orgId,
        operations: [
          {
            opId: noteSaved.opId,
            deviceId: device1,
            actorAccountId: ownerAcc,
            orgId,
            activationGeneration: 1,
            recordKind: 'project_note',
            recordId: noteId,
            baseRevision: 0,
            operationType: 'project_note_create',
            payload: tamperedPayload,
            payloadDigest: computePayloadDigest(tamperedPayload),
            dependsOn: [],
            schemaVersion: 1,
            clientCreatedAt: new Date().toISOString()
          }
        ]
      })
    });
    const tamperJson = (await tamperRes.json()) as { results: Array<{ status: string; rejectionCode: string }> };
    expect(tamperJson.results[0]!.status).toBe('permanent_validation_failure');
    expect(tamperJson.results[0]!.rejectionCode).toBe('DUPLICATE_OP_TAMPERED');

    // 5. Conflict preservation: Device 1 advances rev 1 -> 2; Device 2 pushes edit with stale baseRevision: 1
    store1.saveDraftAndEnqueueOp({
      recordKind: 'project_note',
      recordId: noteId,
      orgId,
      projectId,
      title: 'Structural Grid Notes',
      content: 'Device 1 updated to 7.5m bay',
      baseRevision: 1,
      dependsOn: []
    });
    const push2 = await syncClient1.syncPendingOperations();
    expect(push2?.results[0]!.serverRevision).toBe(2);

    const staleEditPayload = { projectId, title: 'Structural Grid Notes', content: 'Device 2 offline edit 8m bay' };
    const conflictRes = await request(`/v1/sync/push`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${editorToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: device2,
        orgId,
        operations: [
          {
            opId: crypto.randomUUID(),
            deviceId: device2,
            actorAccountId: editorAcc,
            orgId,
            activationGeneration: 1,
            recordKind: 'project_note',
            recordId: noteId,
            baseRevision: 1, // stale!
            operationType: 'project_note_update',
            payload: staleEditPayload,
            payloadDigest: computePayloadDigest(staleEditPayload),
            dependsOn: [],
            schemaVersion: 1,
            clientCreatedAt: new Date().toISOString()
          }
        ]
      })
    });
    const conflictJson = (await conflictRes.json()) as {
      results: Array<{ status: string; conflict: { authoritativeRevision: number; recoverableLocalRevisionId: string } }>;
    };
    expect(conflictJson.results[0]!.status).toBe('conflict');
    expect(conflictJson.results[0]!.conflict.authoritativeRevision).toBe(2);
    expect(conflictJson.results[0]!.conflict.recoverableLocalRevisionId).toBeTruthy();

    // 6. Export ZIP & download-time revalidation (Editor has Edit, NOT Full -> Project Export denied; Owner allowed)
    const deniedExport = await request(`/v1/exports`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${editorToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'project', projectId })
    });
    expect(deniedExport.status).toBe(403);

    const ownerExport = await request(`/v1/exports`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'project', projectId })
    });
    expect(ownerExport.status).toBe(201);
    const { exportJobId } = (await ownerExport.json()) as { exportJobId: string };

    const zipRes = await request(`/v1/exports/${exportJobId}/download`, {
      headers: { Authorization: `Bearer ${ownerToken}` }
    });
    expect(zipRes.status).toBe(200);
    const zipBuf = Buffer.from(await zipRes.arrayBuffer());
    const parsedZip = await JSZip.loadAsync(zipBuf);
    const manifestJson = JSON.parse(await parsedZip.file('manifest.json')!.async('string')) as {
      excluded_physical_binaries: boolean;
    };
    expect(manifestJson.excluded_physical_binaries).toBe(true);
    expect(parsedZip.file('project.json')).toBeTruthy();
    expect(parsedZip.file('notes.json')).toBeTruthy();

    // 7. Delta pull works and rejects invalid/old epoch cursors
    const pullRes = await request(`/v1/sync/pull`, {
      headers: { Authorization: `Bearer ${editorToken}` }
    });
    const pullJson = (await pullRes.json()) as { entries: Array<{ recordKind: string }> };
    expect(pullJson.entries.length).toBeGreaterThan(0);

    const staleCursorRes = await request(`/v1/sync/pull?cursor=seq:0:epoch:999`, {
      headers: { Authorization: `Bearer ${editorToken}` }
    });
    expect(staleCursorRes.status).toBe(412);

    store1.close();
  });
});
