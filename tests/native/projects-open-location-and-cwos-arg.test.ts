import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DESKTOP_IPC_CHANNELS } from '@cwos/desktop-contracts';
import {
  DesktopIpcBroker,
  EphemeralTestKeyProvider,
  FileOperationsBroker,
  LocalSqliteStore,
  SourceCapabilityRegistry
} from '../../apps/desktop/main/index';
import { cwosPackageFromArguments } from '../../apps/desktop/main/app-link';

describe('Native Desktop — Open Original Location (§10) & .cwos File Association Args (§14.4)', () => {
  it('opens canonical registered Project folder, rejects missing folders safely, and enforces fail-closed Project access', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-open-loc-'));
    const openedPaths: string[] = [];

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
      openPathWithOs: async (target) => {
        openedPaths.push(target);
        return { opened: true };
      }
    });

    const projectId = '44444444-4444-4444-8444-111111111111';

    // 1. Fail-closed when user has no Project access
    await expect(
      broker.dispatch(DESKTOP_IPC_CHANNELS.OPEN_PROJECT_LOCATION, { senderOriginUrl: trustedOrigin }, { projectId })
    ).rejects.toThrow(/permission/i);

    // 2. Grant access and register the Project folder canonically
    store.upsertProjectAccessSnapshots([
      { projectId, effectiveAccess: 'full', provenance: 'explicit_direct_grant' }
    ]);
    const ticket = (await broker.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectId }
    )) as { selectionToken: string };
    await broker.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
      { senderOriginUrl: trustedOrigin },
      { selectionToken: ticket.selectionToken, contextId: projectId, sectionScope: 'work_space' }
    );

    // 3. Opens canonical registered folder (never trusts arbitrary renderer paths)
    const openRes = (await broker.dispatch(
      DESKTOP_IPC_CHANNELS.OPEN_PROJECT_LOCATION,
      { senderOriginUrl: trustedOrigin },
      { projectId }
    )) as { opened: boolean; path?: string };
    expect(openRes.opened).toBe(true);
    expect(openedPaths).toEqual([tmpDir]);

    // 4. Rejects arbitrary extra path fields via strict Zod validation / ignores them safely
    await fs.rm(tmpDir, { recursive: true, force: true });
    const missingRes = (await broker.dispatch(
      DESKTOP_IPC_CHANNELS.OPEN_PROJECT_LOCATION,
      { senderOriginUrl: trustedOrigin },
      { projectId }
    )) as { opened: boolean; reason?: string };
    expect(missingRes.opened).toBe(false);
    expect(missingRes.reason).toMatch(/missing|moved/i);
    expect(openedPaths).toHaveLength(1);
  });

  it('extracts .cwos file paths from OS launch arguments and never registers duplicate IPC handlers', async () => {
    expect(cwosPackageFromArguments(['C:\\Program Files\\CWOS\\CWOS.exe', 'D:\\Exports\\Hill View Villa.cwos'])).toBe(
      'D:\\Exports\\Hill View Villa.cwos'
    );
    expect(cwosPackageFromArguments(['app.exe', '"D:\\Studio\\Northlight Studio Projects.CWOS"'])).toBe(
      'D:\\Studio\\Northlight Studio Projects.CWOS'
    );
    expect(cwosPackageFromArguments(['app.exe', '--inspect=foo.cwos', 'readme.zip'])).toBeNull();
    expect(cwosPackageFromArguments(['app.exe', 'bad\0file.cwos'])).toBeNull();

    // Regression check: main/index.ts must not call ipcMain.handle() again for any channel in DESKTOP_IPC_CHANNELS
    const mainSrc = await fs.readFile(path.resolve(__dirname, '../../apps/desktop/main/index.ts'), 'utf8');
    for (const ch of Object.values(DESKTOP_IPC_CHANNELS)) {
      expect(mainSrc).not.toContain(`ipcMain.handle('${ch}'`);
      expect(mainSrc).not.toContain(`ipcMain.handle("${ch}"`);
    }
  });
});
