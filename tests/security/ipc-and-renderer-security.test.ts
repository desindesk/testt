import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { describe, expect, it } from 'vitest';
import { DESKTOP_IPC_CHANNELS } from '@cwos/desktop-contracts';
import { asBrand, computeOfflineLeaseExpiryIso } from '@cwos/domain';
import { signOfflineLeaseBody } from '../../apps/api/src/modules/sync/sync.module';
import {
  DesktopIpcBroker,
  EphemeralTestKeyProvider,
  FileOperationsBroker,
  LocalSqliteStore,
  PRODUCTION_CONTENT_SECURITY_POLICY,
  SourceCapabilityRegistry,
  configureSessionPermissions,
  createSecureBrowserWindowOptions
} from '../../apps/desktop/main/index';

describe('Electron Renderer, Preload & IPC Security Boundaries (§40)', () => {
  it('enforces mandatory BrowserWindow production security flags and strict CSP', () => {
    const opts = createSecureBrowserWindowOptions('/fake/preload/index.js');
    expect(opts.webPreferences?.nodeIntegration).toBe(false);
    expect(opts.webPreferences?.contextIsolation).toBe(true);
    expect(opts.webPreferences?.sandbox).toBe(true);
    expect(opts.webPreferences?.webSecurity).toBe(true);
    expect(opts.webPreferences?.allowRunningInsecureContent).toBe(false);

    expect(PRODUCTION_CONTENT_SECURITY_POLICY).toContain("default-src 'self'");
    expect(PRODUCTION_CONTENT_SECURITY_POLICY).toContain("script-src 'self'");
    expect(PRODUCTION_CONTENT_SECURITY_POLICY).not.toContain('unsafe-eval');
    expect(PRODUCTION_CONTENT_SECURITY_POLICY).toContain("object-src 'none'");
  });

  it('desktop API proxy allowlist covers every non-auth /v1 prefix the shared web renderer calls', async () => {
    const main = await fs.readFile(path.resolve(__dirname, '../../apps/desktop/main/index.ts'), 'utf8');
    const client = [
      await fs.readFile(path.resolve(__dirname, '../../apps/web/src/api/client.ts'), 'utf8'),
      await fs.readFile(path.resolve(__dirname, '../../apps/web/src/App.tsx'), 'utf8')
    ].join('\n');
    const group = /\^\\\/v1\\\/\(([a-z|-]+)\)/.exec(main)?.[1];
    expect(group).toBeTruthy();
    const allowed = new Set(group!.split('|'));
    const used = new Set([...client.matchAll(/['`"]\/v1\/([a-z0-9-]+)/g)].map((m) => m[1]!).filter((p) => p !== 'auth'));
    expect([...used].filter((p) => !allowed.has(p))).toEqual([]);
  });

  it('ignores dev renderer URL and test keyring overrides in packaged builds', async () => {
    const src = await fs.readFile(path.resolve(__dirname, '../../apps/desktop/main/index.ts'), 'utf8');
    expect(src).toMatch(/devRendererUrl = app\.isPackaged \? undefined : process\.env\.CWOS_DEV_RENDERER_URL/);
    expect(src).toMatch(/allowTestKeyring =\s*!app\.isPackaged &&/);
    // Every renderer URL use must go through the gated value.
    expect(src.match(/process\.env\.CWOS_DEV_RENDERER_URL/g)).toHaveLength(1);
  });

  it('rejects untrusted renderer origins, unallowlisted channels, path traversal, and unbound capability tokens', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-ipc-sec-'));
    const store = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    store.unlockSession({
      accountId: '22222222-2222-4222-8222-111111111111',
      orgId: '11111111-1111-4111-8111-111111111111',
      deviceId: '88888888-8888-4888-8888-111111111111',
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false
    });

    const registry = new SourceCapabilityRegistry();
    const opsBroker = new FileOperationsBroker(registry, store);
    const trustedOrigin = 'file:///app/web/dist/index.html';
    const broker = new DesktopIpcBroker([trustedOrigin], store, registry, opsBroker, {
      promptFolderSelection: async () => ({ cancelled: false, folderPath: tmpDir }),
      openPathWithOs: async () => ({ opened: true })
    });

    // 1. Untrusted origin blocked
    await expect(
      broker.dispatch(
        DESKTOP_IPC_CHANNELS.GET_LOCAL_SYNC_STATUS,
        { senderOriginUrl: 'https://malicious.example/phish.html' },
        undefined
      )
    ).rejects.toThrow(/Untrusted renderer origin/);

    // 2. Non-allowlisted / generic IPC channel rejected
    await expect(
      broker.dispatch('cwos:shell:exec', { senderOriginUrl: trustedOrigin }, { cmd: 'calc.exe' })
    ).rejects.toThrow(/not on the allowlist/);

    // 3. Without verified Project grant, CONNECT_SOURCE MUST fail closed BEFORE touching capability tokens!
    await expect(
      broker.dispatch(
        DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
        { senderOriginUrl: trustedOrigin },
        {
          selectionToken: '99999999-9999-4999-8999-999999999999',
          contextId: '44444444-4444-4444-8444-111111111111',
          sectionScope: 'work_space'
        }
      )
    ).rejects.toThrow(/Edit or Full Access/i);

    // 4. Path traversal in targetName rejected by Zod schema
    await expect(
      broker.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: trustedOrigin },
        {
          operation: 'copy',
          sourceIdentityId: '77777777-7777-4777-8777-111111111111',
          destinationConnectionId: '66666666-6666-4666-8666-111111111111',
          targetName: '../../etc/passwd',
          collisionPolicy: 'keep_both'
        }
      )
    ).rejects.toThrow();

    // 5. Fail-closed Project permission enforcement & unbound token check (ZERO hardcoded 'edit' fallback!)
    const contextId = '44444444-4444-4444-8444-111111111111';
    const sampleFile = path.join(tmpDir, 'Concept.txt');
    await fs.writeFile(sampleFile, 'concept');

    store.upsertProjectAccessSnapshots([
      { projectId: contextId, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' }
    ]);

    // Unbound / guessed selectionToken still rejected even when Project access is granted!
    await expect(
      broker.dispatch(
        DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
        { senderOriginUrl: trustedOrigin },
        {
          selectionToken: '99999999-9999-4999-8999-999999999999',
          contextId,
          sectionScope: 'work_space'
        }
      )
    ).rejects.toThrow(/Invalid or consumed source selection capability token/);

    const ticket = (await broker.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER,
      { senderOriginUrl: trustedOrigin },
      { contextId }
    )) as { selectionToken: string };
    const { connectionId } = (await broker.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
      { senderOriginUrl: trustedOrigin },
      { selectionToken: ticket.selectionToken, contextId, sectionScope: 'work_space' }
    )) as { connectionId: string };

    await broker.dispatch(
      DESKTOP_IPC_CHANNELS.OBSERVE_SOURCE,
      { senderOriginUrl: trustedOrigin },
      { connectionId }
    );
    const sampleIdentityId = Array.from(registry.getConnection(connectionId).entriesByIdentityId.keys())[0]!;

    // Downgrade Project access to 'view': OPEN succeeds, but prepare(create_folder) & prepare(delete) FAIL CLOSED!
    store.upsertProjectAccessSnapshots([
      { projectId: contextId, effectiveAccess: 'view', provenance: 'explicit_direct_grant' }
    ]);

    await expect(
      broker.dispatch(
        DESKTOP_IPC_CHANNELS.OPEN_VERIFIED_SOURCE,
        { senderOriginUrl: trustedOrigin },
        { sourceIdentityId: sampleIdentityId, contextId }
      )
    ).resolves.toMatchObject({ opened: true });

    await expect(
      broker.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: trustedOrigin },
        {
          operation: 'create_folder',
          sourceIdentityId: sampleIdentityId,
          destinationConnectionId: connectionId,
          targetName: 'Denied View Folder',
          collisionPolicy: 'keep_both'
        }
      )
    ).rejects.toThrow(/Requires Project Edit or Full Access|Storage structural operation requires Project Edit or Full Access/i);

    // Revoke Project access completely: OPEN_VERIFIED_SOURCE also fails closed!
    store.applyRedactionDirective('project', contextId, 'access_revoked');
    await expect(
      broker.dispatch(
        DESKTOP_IPC_CHANNELS.OPEN_VERIFIED_SOURCE,
        { senderOriginUrl: trustedOrigin },
        { sourceIdentityId: sampleIdentityId, contextId }
      )
    ).rejects.toThrow(/No Project access/i);

    // Grant Edit access: create_folder works, delete_from_storage STILL blocked (requires Full Access)
    store.upsertProjectAccessSnapshots([
      { projectId: contextId, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' }
    ]);

    await expect(
      broker.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: trustedOrigin },
        {
          operation: 'delete_from_storage',
          sourceIdentityId: sampleIdentityId,
          destinationConnectionId: connectionId,
          targetName: 'Concept.txt',
          collisionPolicy: 'keep_both'
        }
      )
    ).rejects.toThrow(/Full Access/i);

    const prepared = (await broker.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      {
        operation: 'create_folder',
        sourceIdentityId: '77777777-7777-4777-8777-111111111111',
        destinationConnectionId: connectionId,
        targetName: '01 Drawings',
        collisionPolicy: 'keep_both'
      }
    )) as { preparedActionId: string; confirmationId: string };

    const execRes = (await broker.dispatch(
      DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      { preparedActionId: prepared.preparedActionId, confirmationId: prepared.confirmationId }
    )) as { state: string };
    expect(execRes.state).toBe('confirmed');

    // Replay of consumed confirmation fails closed
    await expect(
      broker.dispatch(
        DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
        { senderOriginUrl: trustedOrigin },
        { preparedActionId: prepared.preparedActionId, confirmationId: prepared.confirmationId }
      )
    ).rejects.toThrow(/already been consumed/);

    store.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('denies renderer permission checks/requests and clears cached Project metadata upon revocation', () => {
    let checkFn: ((wc: unknown, permission: string) => boolean) | null = null;
    let reqFn:
      | ((wc: unknown, permission: string, callback: (allowed: boolean) => void) => void)
      | null = null;

    configureSessionPermissions({
      setPermissionCheckHandler: (fn) => {
        checkFn = fn;
      },
      setPermissionRequestHandler: (fn) => {
        reqFn = fn;
      }
    });

    expect(checkFn!(null, 'notifications')).toBe(false);
    expect(checkFn!(null, 'geolocation')).toBe(false);
    let mediaAllowed = true;
    reqFn!(null, 'media', (allowed) => {
      mediaAllowed = allowed;
    });
    expect(mediaAllowed).toBe(false);

    const store = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    const orgId = '11111111-1111-4111-8111-111111111111';
    const accountId = '22222222-2222-4222-8222-111111111111';
    const membershipId = '33333333-3333-4333-8333-111111111111';
    const deviceId = '88888888-8888-4888-8888-111111111111';
    const projectId = '44444444-4444-4444-8444-111111111111';
    const nowMs = Date.now();
    store.unlockSession({
      accountId,
      orgId,
      deviceId,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false
    });
    const expiresAt = computeOfflineLeaseExpiryIso(nowMs, new Date(nowMs + 10 * 24 * 60 * 60 * 1000).toISOString());
    const leaseBody = {
      leaseId: '99999999-9999-4999-8999-111111111111',
      accountId,
      orgId,
      membershipId,
      activationGeneration: 1,
      deviceId,
      issuedAt: new Date(nowMs).toISOString(),
      expiresAt,
      entitlementExpiresAt: new Date(nowMs + 10 * 24 * 60 * 60 * 1000).toISOString(),
      authorizationEpoch: 1,
      signatureKeyId: 'phase03-lease-hmac-v1'
    };
    store.storeOfflineLease(
      {
        ...leaseBody,
        signature: signOfflineLeaseBody(leaseBody),
        leaseId: asBrand(leaseBody.leaseId),
        accountId: asBrand(leaseBody.accountId),
        orgId: asBrand(leaseBody.orgId),
        membershipId: asBrand(leaseBody.membershipId),
        deviceId: asBrand(leaseBody.deviceId)
      },
      nowMs
    );

    store.saveDraftAndEnqueueOp({
      recordKind: 'project',
      recordId: projectId,
      orgId,
      projectId,
      title: 'Offline Desktop Project',
      content: '',
      baseRevision: 0,
      dependsOn: []
    });

    const cached = store.listRecords();
    expect(cached).toHaveLength(1);
    expect(cached[0]!.personallyInvolved).toBe(true);
    expect(cached[0]!.lifecycle).toBe('active');

    store.applyRedactionDirective('project', projectId, 'access_revoked');
    expect(store.listRecords()).toHaveLength(0);
    store.close();
  });
});
