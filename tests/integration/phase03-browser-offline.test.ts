import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyBrowserPullDeltas,
  applyBrowserSyncPushResults,
  claimBrowserPendingOps,
  clearBrowserOfflineDataOnSignOut,
  clearBrowserOfflineScope,
  getBrowserOfflineScope,
  listBrowserDrafts,
  releaseBrowserClaimedOps,
  saveBrowserDraftAndEnqueueOp,
  setBrowserOfflineScope
} from '../../apps/web/src/offline/indexedDbStore';

/**
 * Minimal deterministic in-memory IndexedDB shim for the browser offline store contract.
 * Implements only the operations the store uses: open/upgrade, transaction, put/getAll/get/delete/clear.
 */
class FakeRequest<T = unknown> {
  result: T = undefined as T;
  error: Error | null = null;
  onsuccess: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onupgradeneeded: (() => void) | null = null;
}

class FakeObjectStore {
  constructor(
    private readonly data: Map<string, Record<string, unknown>>,
    private readonly keyPath: string
  ) {}

  put(value: Record<string, unknown>): FakeRequest {
    const req = new FakeRequest();
    this.data.set(String(value[this.keyPath]), { ...value });
    req.result = value;
    return req;
  }

  getAll(): FakeRequest<Record<string, unknown>[]> {
    const req = new FakeRequest<Record<string, unknown>[]>();
    req.result = Array.from(this.data.values()).map((v) => ({ ...v }));
    queueMicrotask(() => req.onsuccess?.());
    return req;
  }

  get(key: string): FakeRequest {
    const req = new FakeRequest();
    req.result = this.data.get(key);
    queueMicrotask(() => req.onsuccess?.());
    return req;
  }

  delete(key: string): void {
    this.data.delete(key);
  }

  clear(): void {
    this.data.clear();
  }
}

class FakeTransaction {
  oncomplete: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;

  constructor(
    private readonly stores: Map<string, Map<string, Record<string, unknown>>>,
    private readonly names: string[],
    private readonly keyPaths: Map<string, string>
  ) {
    // Allow any queued getAll/get callbacks to run before completing.
    queueMicrotask(() => queueMicrotask(() => this.oncomplete?.()));
  }

  objectStore(name: string): FakeObjectStore {
    if (!this.names.includes(name)) {
      throw new Error(`Store ${name} not in transaction scope`);
    }
    return new FakeObjectStore(this.stores.get(name)!, this.keyPaths.get(name)!);
  }
}

class FakeDatabase {
  readonly stores = new Map<string, Map<string, Record<string, unknown>>>();
  readonly keyPaths = new Map<string, string>();
  readonly objectStoreNames = {
    contains: (name: string) => this.stores.has(name)
  };

  createObjectStore(name: string, opts: { keyPath: string }): void {
    this.stores.set(name, new Map());
    this.keyPaths.set(name, opts.keyPath);
  }

  transaction(names: string | string[], _mode?: string): FakeTransaction {
    const list = Array.isArray(names) ? names : [names];
    return new FakeTransaction(this.stores, list, this.keyPaths);
  }

  close(): void {}
}

const sharedDb = new FakeDatabase();

const fakeIndexedDb = {
  open: () => {
    const req = new FakeRequest<FakeDatabase>();
    queueMicrotask(() => {
      req.result = sharedDb;
      req.onupgradeneeded?.();
      req.onsuccess?.();
    });
    return req;
  }
};

beforeEach(() => {
  for (const store of sharedDb.stores.values()) {
    store.clear();
  }
  vi.stubGlobal('indexedDB', fakeIndexedDb);
});

describe('Phase 03 browser IndexedDB persistence (SYNC-07, restored tab isolation)', () => {
  const ACCOUNT_A = '11111111-1111-4111-8111-111111111111';
  const ACCOUNT_B = '22222222-2222-4222-8222-222222222222';
  const ORG_A = '33333333-3333-4333-8333-333333333333';
  const ORG_B = '44444444-4444-4444-8444-444444444444';

  it('fails closed when no authenticated scope is established', async () => {
    clearBrowserOfflineScope();
    await expect(listBrowserDrafts()).rejects.toThrow(/scope is not established/);
    await expect(
      saveBrowserDraftAndEnqueueOp({
        id: '55555555-5555-4555-8555-555555555555',
        projectId: '66666666-6666-4666-8666-666666666666',
        title: 'No scope',
        content: '',
        rowRevision: 0
      })
    ).rejects.toThrow(/scope is not established/);
  });

  it('never exposes account A cached content to a restored tab signed in as account B', async () => {
    setBrowserOfflineScope({ accountId: ACCOUNT_A, orgId: ORG_A });
    await saveBrowserDraftAndEnqueueOp({
      id: '77777777-7777-4777-8777-777777777777',
      projectId: '88888888-8888-4888-8888-888888888888',
      title: 'Account A confidential',
      content: 'Secret body',
      rowRevision: 0
    });
    const aDrafts = await listBrowserDrafts();
    expect(aDrafts.records).toHaveLength(1);
    expect(aDrafts.records[0]!.accountId).toBe(ACCOUNT_A);
    expect(aDrafts.records[0]!.key.startsWith(ACCOUNT_A)).toBe(true);

    // Sign-out / restored tab switches account without wiping the raw store first.
    clearBrowserOfflineScope();
    setBrowserOfflineScope({ accountId: ACCOUNT_B, orgId: ORG_B });
    const bDrafts = await listBrowserDrafts();
    expect(bDrafts.records).toHaveLength(0);
    expect(bDrafts.pendingOps).toHaveLength(0);
  });

  it('applies authoritative upserts, tombstones and access redactions within scope', async () => {
    setBrowserOfflineScope({ accountId: ACCOUNT_A, orgId: ORG_A });
    const projectId = '99999999-9999-4999-8999-999999999999';
    const noteId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

    await applyBrowserPullDeltas([
      {
        seq: 1,
        streamScope: 'org_shared',
        recordKind: 'project',
        recordId: projectId,
        rowRevision: 1,
        changeKind: 'upsert',
        payload: { id: projectId, name: 'Server Project', lifecycle: 'active' },
        occurredAt: new Date().toISOString()
      },
      {
        seq: 2,
        streamScope: 'org_shared',
        recordKind: 'project_note',
        recordId: noteId,
        rowRevision: 1,
        changeKind: 'upsert',
        payload: { id: noteId, projectId, title: 'Server Note', content: 'Body' },
        occurredAt: new Date().toISOString()
      }
    ]);

    let drafts = await listBrowserDrafts();
    expect(drafts.records.some((r) => r.id === projectId && r.title === 'Server Project')).toBe(true);
    expect(drafts.records.some((r) => r.id === noteId && r.content === 'Body')).toBe(true);

    await applyBrowserPullDeltas([
      {
        seq: 3,
        streamScope: 'org_shared',
        recordKind: 'project_note',
        recordId: noteId,
        rowRevision: 2,
        changeKind: 'redaction_directive',
        payload: null,
        redactionReason: 'project_access_revoked',
        occurredAt: new Date().toISOString()
      }
    ]);
    drafts = await listBrowserDrafts();
    expect(drafts.records.some((r) => r.id === noteId)).toBe(false);

    await applyBrowserPullDeltas([
      {
        seq: 4,
        streamScope: 'org_shared',
        recordKind: 'project',
        recordId: projectId,
        rowRevision: 2,
        changeKind: 'redaction_directive',
        payload: null,
        redactionReason: 'project_access_revoked',
        occurredAt: new Date().toISOString()
      }
    ]);
    drafts = await listBrowserDrafts();
    expect(drafts.records).toHaveLength(0);
  });

  it('clears all account-scoped cache and scope on sign-out', async () => {
    setBrowserOfflineScope({ accountId: ACCOUNT_A, orgId: ORG_A });
    await saveBrowserDraftAndEnqueueOp({
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      projectId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      title: 'To be cleared',
      content: '',
      rowRevision: 0
    });
    await clearBrowserOfflineDataOnSignOut();
    expect(getBrowserOfflineScope()).toBeNull();
    await expect(listBrowserDrafts()).rejects.toThrow(/scope is not established/);
  });

  it('chains a Note\'s autosaves so they never conflict with each other', async () => {
    setBrowserOfflineScope({ accountId: ACCOUNT_A, orgId: ORG_A });
    const note = {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      projectId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      categoryId: null
    };
    const save = (content: string, rowRevision: number) =>
      saveBrowserDraftAndEnqueueOp({ ...note, title: 'Site memo', content, rowRevision });
    const open = async () =>
      (await listBrowserDrafts()).pendingOps.filter((o) => o.state === 'pending_local');

    // Unsent saves are replaced: only the latest full state is queued.
    await save('first', 0);
    await save('second', 0);
    expect((await open()).map((o) => o.envelope!.payload.content)).toEqual(['second']);

    // Once sent, a save is kept; a later save waits behind it and is not sent yet.
    const [sent] = await claimBrowserPendingOps();
    releaseBrowserClaimedOps([sent!.opId]);
    await save('third', 0);
    expect(await claimBrowserPendingOps()).toEqual([sent]);
    releaseBrowserClaimedOps([sent!.opId]);

    // The server accepts the first: the waiting save moves onto revision 1 as an update.
    await applyBrowserSyncPushResults({
      results: [{ opId: sent!.opId, status: 'server_accepted', serverRevision: 1, requiresQuarantine: false }]
    });
    const [next] = await claimBrowserPendingOps();
    expect(next).toMatchObject({ baseRevision: 1, operationType: 'project_note_update' });
    expect(next!.payload.content).toBe('third');
    releaseBrowserClaimedOps([next!.opId]);

    // An editor still holding the old revision is moved along its own accepted chain.
    await applyBrowserSyncPushResults({
      results: [{ opId: next!.opId, status: 'server_accepted', serverRevision: 2, requiresQuarantine: false }]
    });
    await save('fourth', 0);
    expect((await open()).map((o) => o.envelope!.baseRevision)).toEqual([2]);
  });
});
