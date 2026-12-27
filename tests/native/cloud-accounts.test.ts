import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DESKTOP_IPC_CHANNELS } from '@cwos/desktop-contracts';
import { SafeStorageKeyProvider } from '../../apps/desktop/main/auth/key-provider';
import { DesktopIpcBroker } from '../../apps/desktop/main/ipc/ipc-broker';
import { LocalSqliteStore } from '../../apps/desktop/main/local-data/sqlite-store';
import { FileOperationsBroker } from '../../apps/desktop/main/operations/file-operations-broker';
import { SourceCapabilityRegistry } from '../../apps/desktop/main/source-registry/capability-registry';
import { CloudAccounts } from '../../apps/desktop/main/storage/cloud-accounts';
import { ProjectStorage } from '../../apps/desktop/main/storage/project-storage';

const ORG = crypto.randomUUID(), ME = crypto.randomUUID(), OTHER = crypto.randomUUID(), VILLA = crypto.randomUUID();
const ORIGIN = 'app://creativework';

/** A stand-in for Google. No request leaves this computer. */
describe('Signing in to a cloud account', () => {
  let root: string, store: LocalSqliteStore, broker: DesktopIpcBroker, accepted: string, issued: number, seen: string[], opened: string[], person: (url: URL) => Promise<void>;
  const files: Record<string, Array<{ id: string; name: string; mimeType: string; size?: string }>> = {
    root: [{ id: 'f-villa', name: 'Villa', mimeType: 'application/vnd.google-apps.folder' }, { id: 'x-tax', name: 'Tax.pdf', mimeType: 'application/pdf' }],
    'f-villa': [{ id: 'x-plan', name: 'Plan.pdf', mimeType: 'application/pdf', size: '12' }]
  };
  const google = (async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    if (url.host === 'oauth2.googleapis.com') {
      const form = new URLSearchParams(String(init?.body));
      seen.push(form.get('grant_type')!);
      if (form.get('grant_type') === 'refresh_token' && form.get('refresh_token') !== 'refresh-1') return json({}, 400);
      accepted = `access-${++issued}`;
      return json({ access_token: accepted, refresh_token: 'refresh-1', expires_in: 3600 });
    }
    if (new Headers(init?.headers).get('Authorization') !== `Bearer ${accepted}`) return json({}, 401);
    if (url.pathname.endsWith('/about')) return json({ user: { emailAddress: 'mira@studio.test' } });
    const parent = /'([^']+)' in parents/.exec(url.searchParams.get('q') ?? '')?.[1];
    if (parent) return json({ files: files[parent] ?? [] });
    const one = Object.values(files).flat().find((file) => url.pathname.endsWith(`/files/${file.id}`));
    return one ? json({ ...one, capabilities: { canDownload: true, canEdit: true, canDelete: true } }) : json({}, 404);
  }) as typeof fetch;

  beforeEach(async () => {
    [issued, seen, opened, accepted] = [0, [], [], ''];
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'cwos-cloud-'));
    store = new LocalSqliteStore(path.join(root, 'device.sqlite'), new SafeStorageKeyProvider(path.join(root, 'keys'), { isEncryptionAvailable: () => true, encryptString: (t) => Buffer.from(t, 'utf8'), decryptString: (d) => d.toString('utf8') }));
    person = async (url) => {
      const back = new URL(url.searchParams.get('redirect_uri')!);
      back.searchParams.set('state', url.searchParams.get('state')!);
      back.searchParams.set('code', 'code-1');
      expect(await (await fetch(back)).text()).toContain('You can close this page');
    };
    const cloud = new CloudAccounts(store, { clients: { google_drive: { clientId: 'studio-app' } }, openExternal: (url) => person(new URL(url)), fetchImpl: google, signInTimeoutMs: 3000 });
    const adapter = (connectionId: string, kind: 'google_drive' | 'onedrive' | 'dropbox', accountId?: string) => cloud.adapter(kind, () => accountId ?? registry.getConnection(connectionId).providerAccountRef);
    const registry: SourceCapabilityRegistry = new SourceCapabilityRegistry(undefined, adapter);
    const storage = new ProjectStorage(store, registry, async () => null, cloud);
    broker = new DesktopIpcBroker([ORIGIN], store, registry, new FileOperationsBroker(registry, store, { cloudAdapterFactory: adapter }), {
      promptFolderSelection: async () => ({ cancelled: true }), promptFilesSelection: async () => ({ cancelled: true }),
      openPathWithOs: async () => { throw new Error('not a file of this computer'); }, openWebPage: async (url) => { opened.push(url); return { opened: true }; }
    } as never, undefined, undefined, storage);
    signIn = (accountId) => {
      store.unlockSession({ accountId, orgId: ORG, deviceId: ORG, activationGeneration: 1, orgLifecycle: 'active', knownRevoked: false, role: 'member' });
      storage.restore();
      store.upsertProjectAccessSnapshots([{ projectId: VILLA, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' }] as never);
    };
    signIn(ME);
  });
  let signIn: (accountId: string) => void;
  afterEach(async () => { store.close(); await fs.rm(root, { recursive: true, force: true }); });
  const send = <T = Record<string, unknown>>(channel: string, input?: unknown) => broker.dispatch(channel, { senderOriginUrl: ORIGIN } as never, input) as Promise<T>;
  type Overview = { connections: Array<{ locationId: string; state: string; path: string; account?: boolean }>; signInTo: string[] };
  const overview = () => send<Overview>(DESKTOP_IPC_CHANNELS.GET_STORAGE_OVERVIEW);
  const signInTo = () => send<{ cancelled: boolean; folder: { locationId: string } }>(DESKTOP_IPC_CHANNELS.SIGN_IN_TO_CLOUD, { provider: 'google_drive' });

  it('shows one chosen folder in a Project, opens its files at the provider, and renews the key by itself', async () => {
    expect((await overview()).signInTo).toEqual(['google_drive']);
    const { folder } = await signInTo();
    const { locationId } = folder;
    // Signing in again to the same account adds nothing.
    expect((await signInTo()).folder.locationId).toBe(locationId);
    expect((await overview()).connections).toEqual([expect.objectContaining({ locationId, state: 'connected', path: 'mira@studio.test', account: true })]);
    expect(JSON.stringify(await overview())).not.toMatch(/access-|refresh-/);

    const list = (folderId = '') => send<{ folders: unknown[] }>(DESKTOP_IPC_CHANNELS.LIST_CLOUD_FOLDERS, { locationId, folderId });
    expect((await list()).folders).toEqual([{ id: 'f-villa', name: 'Villa' }]);
    const connect = (folderId: string, contextId = VILLA) => send<{ connectionId: string; already: boolean }>(DESKTOP_IPC_CHANNELS.CONNECT_CLOUD_FOLDER, { locationId, folderId, name: 'Villa', contextId, sectionScope: 'work_space' });
    await expect(connect('')).rejects.toThrow('not the whole account');
    await expect(connect('f-villa', crypto.randomUUID())).rejects.toThrow();
    expect((await connect('f-villa')).already).toBe(false);
    expect((await connect('f-villa')).already).toBe(true);
    const { entries } = await send<{ entries: Array<{ displayName: string; sourceIdentityId: string }> }>(DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES, { contextId: VILLA, sectionScope: 'work_space' });
    expect(entries.map((e) => e.displayName)).toEqual(['Plan.pdf']);

    // The key ran out: it is renewed, and the file opens at Google.
    const saved = store.getCloudProviderToken(locationId)!;
    store.saveCloudProviderToken({ ...saved, connectionId: locationId, refreshToken: 'refresh-1', scope: undefined, expiresAt: new Date(Date.now() - 1000).toISOString() });
    expect(await send(DESKTOP_IPC_CHANNELS.OPEN_VERIFIED_SOURCE, { sourceIdentityId: entries[0]!.sourceIdentityId, contextId: VILLA })).toEqual({ opened: true });
    expect(opened).toEqual(['https://drive.google.com/open?id=x-plan']);
    expect(seen.filter((grant) => grant === 'refresh_token')).toHaveLength(1);

    // Another person on this computer has no part of it. Signing out of the account ends it for this one too.
    store.lockSession();
    signIn(OTHER);
    expect((await overview()).connections).toEqual([]);
    await expect(list()).rejects.toThrow();
    store.lockSession();
    signIn(ME);
    await send(DESKTOP_IPC_CHANNELS.DISCONNECT_STORAGE, { locationId });
    expect(store.getCloudProviderToken(locationId)).toBeNull();
  });

  it('changes nothing when the person refuses, or when someone else answers', async () => {
    person = async (url) => {
      const back = new URL(url.searchParams.get('redirect_uri')!);
      back.search = '?code=stolen&state=wrong';
      expect((await fetch(back)).status).toBe(404);
      back.search = `?error=access_denied&state=${url.searchParams.get('state')}`;
      expect(await (await fetch(back)).text()).toContain('Nothing was changed');
    };
    expect(await signInTo()).toEqual({ cancelled: true });
    expect(seen).toEqual([]);
    expect((await overview()).connections).toEqual([]);
    await expect(send(DESKTOP_IPC_CHANNELS.SIGN_IN_TO_CLOUD, { provider: 'dropbox' })).rejects.toThrow('not set up here');
  });
});
