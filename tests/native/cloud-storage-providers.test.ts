import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DESKTOP_IPC_CHANNELS } from '@cwos/desktop-contracts';
import { asBrand, computeOfflineLeaseExpiryIso } from '@cwos/domain';
import { signOfflineLeaseBody } from '../../apps/api/src/modules/sync/sync.module';
import {
  DesktopIpcBroker,
  DropboxStorageAdapter,
  EphemeralTestKeyProvider,
  FileOperationsBroker,
  GoogleDriveStorageAdapter,
  LocalSqliteStore,
  OneDriveGraphStorageAdapter,
  SourceCapabilityRegistry,
  buildCloudOAuthAuthorizeUrl,
  createCloudOAuthPkceChallenge,
  createStorageProviderAdapter,
  exchangeCloudOAuthCode,
  refreshCloudOAuthToken
} from '../../apps/desktop/main/index';

interface HttpServerHandle {
  baseUrl: string;
  close: () => Promise<void>;
}

const TEMP_DIRS: string[] = [];
const OPEN_SERVERS: HttpServerHandle[] = [];

async function startHttpServer(
  handler: (req: http.IncomingMessage, res: http.ServerResponse, body: Buffer) => void | Promise<void>
): Promise<HttpServerHandle> {
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      void Promise.resolve(handler(req, res, Buffer.concat(chunks))).catch((err) => {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'internal error' }));
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  const handle: HttpServerHandle = {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve()))
  };
  OPEN_SERVERS.push(handle);
  return handle;
}

async function makeTempDir(prefix: string): Promise<string> {
  const d = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  TEMP_DIRS.push(d);
  return d;
}

function sha256(buf: Buffer | string): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

describe('Phase 06/07 Cloud Storage Providers — OAuth PKCE Vault, Google Drive v3, OneDrive Graph, Dropbox v2 & Cross-Provider Transfers', () => {
  afterEach(async () => {
    while (OPEN_SERVERS.length > 0) {
      await OPEN_SERVERS.pop()!.close().catch(() => undefined);
    }
    while (TEMP_DIRS.length > 0) {
      await fs.rm(TEMP_DIRS.pop()!, { recursive: true, force: true }).catch(() => undefined);
    }
  });

  it('executes OAuth PKCE exchange & refresh over HTTP and isolates encrypted cloud tokens per account', async () => {
    const oauthServer = await startHttpServer((req, res, body) => {
      const form = new URLSearchParams(body.toString('utf8'));
      if (req.url === '/oauth/token' && form.get('grant_type') === 'authorization_code') {
        expect(form.get('code_verifier')).toBeTruthy();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            access_token: 'gdrive-access-tok-1',
            refresh_token: 'gdrive-refresh-tok-1',
            scope: 'https://www.googleapis.com/auth/drive',
            expires_in: 3600
          })
        );
        return;
      }
      if (req.url === '/oauth/token' && form.get('grant_type') === 'refresh_token') {
        expect(form.get('refresh_token')).toBe('gdrive-refresh-tok-1');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            access_token: 'gdrive-access-tok-2',
            expires_in: 3600
          })
        );
        return;
      }
      res.writeHead(400);
      res.end();
    });

    const challenge = createCloudOAuthPkceChallenge();
    const oauthConfig = {
      providerKind: 'google_drive' as const,
      clientId: 'cwos-gdrive-client',
      redirectUri: 'http://127.0.0.1:49999/callback',
      authorizeUrl: `${oauthServer.baseUrl}/oauth/authorize`,
      tokenUrl: `${oauthServer.baseUrl}/oauth/token`
    };
    const authUrl = new URL(buildCloudOAuthAuthorizeUrl(oauthConfig, challenge));
    expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authUrl.searchParams.get('access_type')).toBe('offline');

    const exchanged = await exchangeCloudOAuthCode(oauthConfig, {
      code: 'auth-code-123',
      codeVerifier: challenge.codeVerifier
    });
    expect(exchanged.accessToken).toBe('gdrive-access-tok-1');
    expect(exchanged.refreshToken).toBe('gdrive-refresh-tok-1');

    const refreshed = await refreshCloudOAuthToken(oauthConfig, exchanged.refreshToken!);
    expect(refreshed.accessToken).toBe('gdrive-access-tok-2');

    // Account isolation in encrypted SQLite vault: Account A's token is unreachable by Account B & locked after sign-out!
    const dbDir = await makeTempDir('cwos-cloud-db-');
    const store = new LocalSqliteStore(path.join(dbDir, 'local.sqlite'), new EphemeralTestKeyProvider());
    const orgId = '11111111-1111-4111-8111-111111111111';
    const accountA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const accountB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const connId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

    store.unlockSession({
      accountId: accountA,
      orgId,
      deviceId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false,
      role: 'member'
    });
    store.saveCloudProviderToken({
      connectionId: connId,
      providerKind: 'google_drive',
      providerAccountRef: 'architect.a@studio.test',
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken ?? undefined,
      expiresAt: refreshed.expiresAt
    });
    expect(store.getCloudProviderToken(connId)?.accessToken).toBe('gdrive-access-tok-2');

    store.lockSession();
    expect(() => store.getCloudProviderToken(connId)).toThrow(/locked/i);

    store.unlockSession({
      accountId: accountB,
      orgId,
      deviceId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false,
      role: 'member'
    });
    expect(store.getCloudProviderToken(connId)).toBeNull();
    store.close();
  });

  it('connects and mutates real Google Drive v3, OneDrive Graph v1.0 & Dropbox v2 HTTP endpoints and verifies cross-provider SHA-256 Moves', async () => {
    const validDriveToken = 'tok-gdrive-ok';
    const validOneDriveToken = 'tok-onedrive-ok';
    const validDropboxToken = 'tok-dropbox-ok';
    let forceBadUploadHash = false;

    // 1. Stateful in-memory Google Drive v3 REST server
    const driveItems = new Map<
      string,
      {
        id: string;
        name: string;
        mimeType: string;
        parents: string[];
        trashed: boolean;
        content: Buffer;
        canEdit: boolean;
        canTrash: boolean;
      }
    >();
    driveItems.set('gd-root', {
      id: 'gd-root',
      name: 'Civic Center Root',
      mimeType: 'application/vnd.google-apps.folder',
      parents: [],
      trashed: false,
      content: Buffer.alloc(0),
      canEdit: true,
      canTrash: true
    });
    driveItems.set('gd-sub', {
      id: 'gd-sub',
      name: '01 Drawings',
      mimeType: 'application/vnd.google-apps.folder',
      parents: ['gd-root'],
      trashed: false,
      content: Buffer.alloc(0),
      canEdit: true,
      canTrash: true
    });
    driveItems.set('gd-dwg', {
      id: 'gd-dwg',
      name: 'TowerSection.dwg',
      mimeType: 'application/acad',
      parents: ['gd-sub'],
      trashed: false,
      content: Buffer.from('GDRIVE-CAD-BYTES-V1'),
      canEdit: true,
      canTrash: true
    });
    driveItems.set('gd-revoked', {
      id: 'gd-revoked',
      name: 'LockedFolder',
      mimeType: 'application/vnd.google-apps.folder',
      parents: [],
      trashed: false,
      content: Buffer.alloc(0),
      canEdit: false,
      canTrash: false
    });

    const gdriveServer = await startHttpServer((req, res, body) => {
      const authHeader = req.headers.authorization;
      if (authHeader !== `Bearer ${validDriveToken}`) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Invalid Credentials' } }));
        return;
      }
      const url = new URL(req.url!, 'http://127.0.0.1');
      if (url.pathname === '/drive/v3/files' && req.method === 'GET') {
        const q = url.searchParams.get('q') ?? '';
        const match = /'([^']+)' in parents/.exec(q);
        const parentId = match?.[1] ?? 'gd-root';
        const files = Array.from(driveItems.values())
          .filter((it) => !it.trashed && it.parents.includes(parentId))
          .map((it) => ({
            id: it.id,
            name: it.name,
            mimeType: it.mimeType,
            parents: it.parents,
            size: String(it.content.length),
            sha256Checksum: sha256(it.content),
            modifiedTime: '2026-12-01T10:00:00.000Z'
          }));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ files }));
        return;
      }
      if (url.pathname === '/drive/v3/changes' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ newStartPageToken: 'gd-chk-2', changes: [] }));
        return;
      }
      if (url.pathname === '/drive/v3/files' && req.method === 'POST') {
        const parsed = JSON.parse(body.toString('utf8')) as {
          name: string;
          mimeType: string;
          parents: string[];
        };
        const newId = `gd-item-${driveItems.size + 1}`;
        driveItems.set(newId, {
          id: newId,
          name: parsed.name,
          mimeType: parsed.mimeType,
          parents: parsed.parents ?? ['gd-root'],
          trashed: false,
          content: Buffer.alloc(0),
          canEdit: true,
          canTrash: true
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ id: newId, name: parsed.name, mimeType: parsed.mimeType }));
        return;
      }
      if (url.pathname === '/upload/drive/v3/files' && req.method === 'POST') {
        const rawStr = body.toString('latin1');
        const ctype = String(req.headers['content-type'] ?? '');
        const boundary = ctype.split('boundary=')[1]!;
        const parts = rawStr.split(`--${boundary}`);
        const metaRaw = parts[1]!.split('\r\n\r\n')[1]!.trim();
        const fileRaw = parts[2]!.split('\r\n\r\n')[1]!.replace(/\r\n$/, '');
        const meta = JSON.parse(metaRaw) as { name: string; parents: string[] };
        const fileBytes = Buffer.from(fileRaw, 'latin1');
        const newId = `gd-up-${driveItems.size + 1}`;
        driveItems.set(newId, {
          id: newId,
          name: meta.name,
          mimeType: 'application/octet-stream',
          parents: meta.parents ?? ['gd-root'],
          trashed: false,
          content: fileBytes,
          canEdit: true,
          canTrash: true
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            id: newId,
            name: meta.name,
            sha256Checksum: forceBadUploadHash ? '0000badhash0000' : sha256(fileBytes)
          })
        );
        return;
      }
      const copyMatch = /^\/drive\/v3\/files\/([^/]+)\/copy$/.exec(url.pathname);
      if (copyMatch && req.method === 'POST') {
        const src = driveItems.get(decodeURIComponent(copyMatch[1]!));
        if (!src || src.trashed) {
          res.writeHead(404);
          res.end();
          return;
        }
        const parsed = JSON.parse(body.toString('utf8')) as { name: string; parents?: string[] };
        const newId = `gd-copy-${driveItems.size + 1}`;
        driveItems.set(newId, {
          ...src,
          id: newId,
          name: parsed.name,
          parents: parsed.parents ?? src.parents
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ id: newId, name: parsed.name }));
        return;
      }
      const itemMatch = /^\/drive\/v3\/files\/([^/]+)$/.exec(url.pathname);
      if (itemMatch) {
        const id = decodeURIComponent(itemMatch[1]!);
        if (id === 'gd-revoked') {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { message: 'insufficientFilePermissions' } }));
          return;
        }
        const item = driveItems.get(id);
        if (!item) {
          res.writeHead(404);
          res.end();
          return;
        }
        if (req.method === 'GET' && url.searchParams.get('alt') === 'media') {
          res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
          res.end(item.content);
          return;
        }
        if (req.method === 'GET') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              id: item.id,
              name: item.name,
              mimeType: item.mimeType,
              trashed: item.trashed,
              parents: item.parents,
              capabilities: {
                canEdit: item.canEdit,
                canRename: item.canEdit,
                canTrash: item.canTrash,
                canDelete: item.canTrash,
                canAddChildren: item.canEdit
              }
            })
          );
          return;
        }
        if (req.method === 'PATCH') {
          const patch = JSON.parse(body.toString('utf8')) as {
            name?: string;
            trashed?: boolean;
          };
          if (patch.name !== undefined) item.name = patch.name;
          if (patch.trashed !== undefined) item.trashed = patch.trashed;
          const addP = url.searchParams.get('addParents');
          if (addP) item.parents = [addP];
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ id: item.id, name: item.name, trashed: item.trashed }));
          return;
        }
      }
      res.writeHead(404);
      res.end();
    });

    // 2. Stateful OneDrive Graph REST server
    const odItems = new Map<
      string,
      { id: string; name: string; folder?: Record<string, unknown>; parentId?: string; content: Buffer; deleted?: boolean }
    >();
    odItems.set('od-root', { id: 'od-root', name: 'OneDrive Studio', folder: {}, content: Buffer.alloc(0) });
    odItems.set('od-file', {
      id: 'od-file',
      name: 'SiteSection.pdf',
      parentId: 'od-root',
      content: Buffer.from('ONEDRIVE-PDF-BYTES-1')
    });
    const onedriveServer = await startHttpServer((req, res, body) => {
      if (req.headers.authorization !== `Bearer ${validOneDriveToken}`) {
        res.writeHead(401);
        res.end();
        return;
      }
      const url = new URL(req.url!, 'http://127.0.0.1');
      if (url.pathname === '/v1.0/me/drive/root/delta' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            '@odata.deltaLink': 'od-delta-2',
            value: [{ id: 'od-file', name: 'SiteSection.pdf', size: 20 }]
          })
        );
        return;
      }
      const childrenMatch = /^\/v1\.0\/me\/drive\/items\/([^/]+)\/children$/.exec(url.pathname);
      if (childrenMatch) {
        const parentId = decodeURIComponent(childrenMatch[1]!);
        if (req.method === 'GET') {
          const value = Array.from(odItems.values())
            .filter((x) => !x.deleted && x.parentId === parentId)
            .map((x) => ({
              id: x.id,
              name: x.name,
              folder: x.folder,
              size: x.content.length,
              parentReference: { id: x.parentId },
              file: x.folder ? undefined : { hashes: { sha256Hash: sha256(x.content) } }
            }));
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ value }));
          return;
        }
        if (req.method === 'POST') {
          const parsed = JSON.parse(body.toString('utf8')) as { name: string };
          const id = `od-dir-${odItems.size + 1}`;
          odItems.set(id, { id, name: parsed.name, folder: {}, parentId, content: Buffer.alloc(0) });
          res.writeHead(201, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ id, name: parsed.name }));
          return;
        }
      }
      const uploadMatch = /^\/v1\.0\/me\/drive\/items\/([^:]+):\/([^:]+):\/content$/.exec(url.pathname);
      if (uploadMatch && req.method === 'PUT') {
        const parentId = decodeURIComponent(uploadMatch[1]!);
        const name = decodeURIComponent(uploadMatch[2]!);
        const id = `od-up-${odItems.size + 1}`;
        odItems.set(id, { id, name, parentId, content: body });
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ id, name, file: { hashes: { sha256Hash: sha256(body) } } }));
        return;
      }
      const copyMatch = /^\/v1\.0\/me\/drive\/items\/([^/]+)\/copy$/.exec(url.pathname);
      if (copyMatch && req.method === 'POST') {
        const src = odItems.get(decodeURIComponent(copyMatch[1]!));
        if (!src) {
          res.writeHead(404);
          res.end();
          return;
        }
        const parsed = JSON.parse(body.toString('utf8')) as { name: string; parentReference?: { id?: string } };
        const id = `od-copy-${odItems.size + 1}`;
        odItems.set(id, { ...src, id, name: parsed.name, parentId: parsed.parentReference?.id ?? src.parentId });
        res.writeHead(202, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ id, name: parsed.name }));
        return;
      }
      const contentMatch = /^\/v1\.0\/me\/drive\/items\/([^/]+)\/content$/.exec(url.pathname);
      if (contentMatch && req.method === 'GET') {
        const it = odItems.get(decodeURIComponent(contentMatch[1]!));
        if (!it || it.deleted) {
          res.writeHead(404);
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
        res.end(it.content);
        return;
      }
      const itemMatch = /^\/v1\.0\/me\/drive\/items\/([^/]+)$/.exec(url.pathname);
      if (itemMatch) {
        const it = odItems.get(decodeURIComponent(itemMatch[1]!));
        if (!it || it.deleted) {
          res.writeHead(404);
          res.end();
          return;
        }
        if (req.method === 'GET') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ id: it.id, name: it.name, folder: it.folder }));
          return;
        }
        if (req.method === 'PATCH') {
          const patch = JSON.parse(body.toString('utf8')) as {
            name?: string;
            parentReference?: { id?: string };
          };
          if (patch.name) it.name = patch.name;
          if (patch.parentReference?.id) it.parentId = patch.parentReference.id;
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ id: it.id, name: it.name }));
          return;
        }
        if (req.method === 'DELETE') {
          it.deleted = true;
          res.writeHead(204);
          res.end();
          return;
        }
      }
      res.writeHead(404);
      res.end();
    });

    // 3. Stateful Dropbox API v2 RPC & Content server
    const dbxItems = new Map<
      string,
      { id: string; tag: 'file' | 'folder'; path: string; name: string; content: Buffer }
    >();
    dbxItems.set('/StudioVault', {
      id: 'dbx:root',
      tag: 'folder',
      path: '/StudioVault',
      name: 'StudioVault',
      content: Buffer.alloc(0)
    });
    dbxItems.set('/StudioVault/SpecBook.pdf', {
      id: 'dbx:spec1',
      tag: 'file',
      path: '/StudioVault/SpecBook.pdf',
      name: 'SpecBook.pdf',
      content: Buffer.from('DROPBOX-SPEC-CONTENT-1')
    });
    const dropboxServer = await startHttpServer((req, res, body) => {
      if (req.headers.authorization !== `Bearer ${validDropboxToken}`) {
        res.writeHead(401);
        res.end();
        return;
      }
      const url = new URL(req.url!, 'http://127.0.0.1');
      if (url.pathname === '/2/files/get_metadata') {
        const { path: p } = JSON.parse(body.toString('utf8')) as { path: string };
        const hit = dbxItems.get(p);
        if (!hit) {
          res.writeHead(409, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error_summary: 'path/not_found' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ '.tag': hit.tag, id: hit.id, name: hit.name, path_display: hit.path }));
        return;
      }
      if (url.pathname === '/2/files/list_folder') {
        const { path: p } = JSON.parse(body.toString('utf8')) as { path: string };
        const prefix = p ? `${p.replace(/\/$/, '')}/` : '/';
        const entries = Array.from(dbxItems.values())
          .filter((x) => (p ? x.path.startsWith(prefix) : x.path !== '/'))
          .map((x) => ({
            '.tag': x.tag,
            id: x.id,
            name: x.name,
            path_display: x.path,
            size: x.content.length,
            content_hash: sha256(x.content)
          }));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ cursor: 'dbx-cur-1', has_more: false, entries }));
        return;
      }
      if (url.pathname === '/2/files/create_folder_v2') {
        const { path: p } = JSON.parse(body.toString('utf8')) as { path: string };
        const name = p.split('/').pop()!;
        const id = `dbx:dir-${dbxItems.size + 1}`;
        dbxItems.set(p, { id, tag: 'folder', path: p, name, content: Buffer.alloc(0) });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ metadata: { id, path_display: p } }));
        return;
      }
      if (url.pathname === '/2/files/move_v2') {
        const { from_path, to_path } = JSON.parse(body.toString('utf8')) as {
          from_path: string;
          to_path: string;
        };
        const hit = dbxItems.get(from_path);
        if (!hit) {
          res.writeHead(409);
          res.end();
          return;
        }
        dbxItems.delete(from_path);
        hit.path = to_path;
        hit.name = to_path.split('/').pop()!;
        dbxItems.set(to_path, hit);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ metadata: { id: hit.id, path_display: to_path } }));
        return;
      }
      if (url.pathname === '/2/files/copy_v2') {
        const { from_path, to_path } = JSON.parse(body.toString('utf8')) as {
          from_path: string;
          to_path: string;
        };
        const hit = dbxItems.get(from_path);
        if (!hit) {
          res.writeHead(409);
          res.end();
          return;
        }
        const id = `dbx:cp-${dbxItems.size + 1}`;
        dbxItems.set(to_path, { ...hit, id, path: to_path, name: to_path.split('/').pop()! });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ metadata: { id, path_display: to_path } }));
        return;
      }
      if (url.pathname === '/2/files/delete_v2') {
        const { path: p } = JSON.parse(body.toString('utf8')) as { path: string };
        dbxItems.delete(p);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ metadata: { path_display: p } }));
        return;
      }
      if (url.pathname === '/2/files/download') {
        const arg = JSON.parse(String(req.headers['dropbox-api-arg'] ?? '{}')) as { path: string };
        const hit = dbxItems.get(arg.path);
        if (!hit) {
          res.writeHead(409);
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
        res.end(hit.content);
        return;
      }
      if (url.pathname === '/2/files/upload') {
        const arg = JSON.parse(String(req.headers['dropbox-api-arg'] ?? '{}')) as { path: string };
        const id = `dbx:up-${dbxItems.size + 1}`;
        dbxItems.set(arg.path, {
          id,
          tag: 'file',
          path: arg.path,
          name: arg.path.split('/').pop()!,
          content: body
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ id, path_display: arg.path, content_hash: sha256(body) }));
        return;
      }
      res.writeHead(404);
      res.end();
    });

    // Directly test OneDrive & Dropbox adapters over live HTTP servers
    const odAdapter = createStorageProviderAdapter('onedrive', {
      cloud: {
        apiBaseUrl: `${onedriveServer.baseUrl}/v1.0/me/drive`,
        tokenResolver: () => validOneDriveToken
      }
    }) as OneDriveGraphStorageAdapter;
    expect(await odAdapter.probeAvailability('od-root', true)).toBe('available');
    expect(await odAdapter.probeAvailability('od-root', false)).toBe('identity_ambiguous');
    const odDir = await odAdapter.executePhysicalAction({
      operation: 'create_folder',
      sourcePath: 'od-root',
      destinationDir: 'od-root',
      targetName: '02 Renders',
      collisionPolicy: 'keep_both'
    });
    expect(odDir.state).toBe('confirmed');
    const odRenamed = await odAdapter.executePhysicalAction({
      operation: 'rename',
      sourcePath: 'od-file',
      targetName: 'SiteSection-Rev2.pdf',
      collisionPolicy: 'keep_both'
    });
    expect(odRenamed.state).toBe('confirmed');
    expect(odItems.get('od-file')?.name).toBe('SiteSection-Rev2.pdf');
    expect((await odAdapter.observeChanges()).checkpoint).toBe('od-delta-2');

    const dbxAdapter = createStorageProviderAdapter('dropbox', {
      cloud: {
        apiBaseUrl: `${dropboxServer.baseUrl}/2`,
        contentBaseUrl: `${dropboxServer.baseUrl}/2`,
        tokenResolver: () => validDropboxToken
      }
    }) as DropboxStorageAdapter;
    expect(await dbxAdapter.probeAvailability('/StudioVault', true)).toBe('available');
    const dbxCopy = await dbxAdapter.executePhysicalAction({
      operation: 'copy',
      sourcePath: '/StudioVault/SpecBook.pdf',
      destinationDir: '/StudioVault',
      targetName: 'SpecBook-Copy.pdf',
      collisionPolicy: 'keep_both'
    });
    expect(dbxCopy.state).toBe('confirmed');
    expect(dbxItems.has('/StudioVault/SpecBook-Copy.pdf')).toBe(true);
    expect(
      (
        await dbxAdapter.executePhysicalAction({
          operation: 'delete_from_storage',
          sourcePath: '/StudioVault/SpecBook-Copy.pdf',
          targetName: 'SpecBook-Copy.pdf',
          collisionPolicy: 'keep_both',
          confirmReplace: true
        })
      ).state
    ).toBe('confirmed');
    expect(dbxItems.has('/StudioVault/SpecBook-Copy.pdf')).toBe(false);

    // Wire Electron LocalSqliteStore + SourceCapabilityRegistry + FileOperationsBroker + DesktopIpcBroker
    const localDir = await makeTempDir('cwos-p6-local-cloud-');
    const localFile = path.join(localDir, 'SiteModel.rvt');
    await fs.writeFile(localFile, 'REVIT-LOCAL-BYTES-999');

    const orgId = '11111111-1111-4111-8111-111111111111';
    const accountId = '22222222-2222-4222-8222-222222222222';
    const deviceId = '88888888-8888-4888-8888-888888888888';
    const projectId = '44444444-4444-4444-8444-444444444444';
    const trustedOrigin = 'file:///app/web/dist/index.html';

    const store = new LocalSqliteStore(':memory:', new EphemeralTestKeyProvider());
    store.unlockSession({
      accountId,
      orgId,
      deviceId,
      activationGeneration: 1,
      orgLifecycle: 'active',
      knownRevoked: false,
      role: 'member'
    });
    const nowMs = Date.now();
    const ent = new Date(nowMs + 30 * 86_400_000).toISOString();
    const leaseBody = {
      leaseId: '66666666-6666-4666-8666-999999999999',
      orgId: asBrand(orgId),
      accountId: asBrand(accountId),
      deviceId: asBrand(deviceId),
      activationGeneration: 1,
      issuedAt: new Date(nowMs).toISOString(),
      expiresAt: computeOfflineLeaseExpiryIso(nowMs, ent),
      entitlementExpiresAt: ent
    };
    store.storeOfflineLease({ ...leaseBody, signatureHex: signOfflineLeaseBody(leaseBody) });
    store.upsertProjectAccessSnapshots([
      { projectId, effectiveAccess: 'edit', provenance: 'explicit_direct_grant' }
    ]);

    const cloudAdapterFactory = (connectionId: string, providerKind: 'google_drive' | 'onedrive' | 'dropbox') => {
      const tokenResolver = () => store.getCloudProviderToken(connectionId)?.accessToken ?? null;
      if (providerKind === 'google_drive') {
        return new GoogleDriveStorageAdapter({
          apiBaseUrl: `${gdriveServer.baseUrl}/drive/v3`,
          contentBaseUrl: `${gdriveServer.baseUrl}/upload/drive/v3`,
          tokenResolver
        });
      }
      if (providerKind === 'onedrive') {
        return new OneDriveGraphStorageAdapter({
          apiBaseUrl: `${onedriveServer.baseUrl}/v1.0/me/drive`,
          tokenResolver
        });
      }
      return new DropboxStorageAdapter({
        apiBaseUrl: `${dropboxServer.baseUrl}/2`,
        contentBaseUrl: `${dropboxServer.baseUrl}/2`,
        tokenResolver
      });
    };

    const registry = new SourceCapabilityRegistry(undefined, cloudAdapterFactory);
    const opsBroker = new FileOperationsBroker(registry, store, { cloudAdapterFactory });
    const ipc = new DesktopIpcBroker([trustedOrigin], store, registry, opsBroker, {
      promptFolderSelection: async () => ({ cancelled: false, folderPath: localDir }),
      openPathWithOs: async () => ({ opened: true })
    });

    const gdriveConnId = crypto.randomUUID();

    // Connecting cloud source BEFORE OAuth authorization MUST fail closed!
    await expect(
      ipc.dispatch(
        DESKTOP_IPC_CHANNELS.CONNECT_CLOUD_SOURCE,
        { senderOriginUrl: trustedOrigin },
        {
          connectionId: gdriveConnId,
          contextId: projectId,
          providerKind: 'google_drive',
          rootObjectId: 'gd-root',
          displayName: 'Google Drive — Civic Center',
          providerAccountRef: 'architect@studio.test',
          sectionScope: 'work_space'
        }
      )
    ).rejects.toThrow(/OAuth authorisation/i);

    // Authorise OAuth token via allowlisted IPC -> stored encrypted -> Connect & discover Google Drive tree!
    await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.AUTHORIZE_CLOUD_PROVIDER,
      { senderOriginUrl: trustedOrigin },
      {
        connectionId: gdriveConnId,
        providerKind: 'google_drive',
        providerAccountRef: 'architect@studio.test',
        accessToken: validDriveToken
      }
    );
    await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_CLOUD_SOURCE,
      { senderOriginUrl: trustedOrigin },
      {
        connectionId: gdriveConnId,
        contextId: projectId,
        providerKind: 'google_drive',
        rootObjectId: 'gd-root',
        displayName: 'Google Drive — Civic Center',
        providerAccountRef: 'architect@studio.test',
        sectionScope: 'work_space'
      }
    );

    const listed = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectId, sectionScope: 'work_space' }
    )) as { entries: Array<{ sourceIdentityId: string; displayName: string; storageLocationLabel?: string }> };
    expect(listed.entries.map((e) => e.displayName)).toContain('TowerSection.dwg');

    // Connect Local NTFS root too for cross-provider Local -> Google Drive tests
    const localTicket = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectId }
    )) as { selectionToken: string };
    await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.CONNECT_SOURCE,
      { senderOriginUrl: trustedOrigin },
      { selectionToken: localTicket.selectionToken, contextId: projectId, sectionScope: 'work_space' }
    );
    const allEntries = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES,
      { senderOriginUrl: trustedOrigin },
      { contextId: projectId, sectionScope: 'work_space' }
    )) as { entries: Array<{ sourceIdentityId: string; displayName: string }> };
    const localRvt = allEntries.entries.find((e) => e.displayName === 'SiteModel.rvt')!;

    // Edit user CANNOT cross-provider Move Local -> Google Drive (Copy succeeds, Move requires Full Access)
    await expect(
      ipc.dispatch(
        DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
        { senderOriginUrl: trustedOrigin },
        {
          operation: 'move',
          sourceIdentityId: localRvt.sourceIdentityId,
          destinationConnectionId: gdriveConnId,
          targetName: 'SiteModel.rvt',
          collisionPolicy: 'keep_both',
          crossProviderApproved: true
        }
      )
    ).rejects.toThrow(/Full Access/i);

    // Elevate to Full Access: test SHA-256 mismatch fault leaves local source intact as partial_requires_review!
    store.upsertProjectAccessSnapshots([
      { projectId, effectiveAccess: 'full', provenance: 'explicit_direct_grant' }
    ]);
    forceBadUploadHash = true;
    const prepBad = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      {
        operation: 'move',
        sourceIdentityId: localRvt.sourceIdentityId,
        destinationConnectionId: gdriveConnId,
        targetName: 'SiteModel.rvt',
        collisionPolicy: 'keep_both',
        crossProviderApproved: true
      }
    )) as { preparedActionId: string; confirmationId: string };
    const badResult = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      prepBad
    )) as { state: string; reconciliationRequired: boolean; verifiedIdentityMatch: boolean };
    expect(badResult.state).toBe('partial_requires_review');
    expect(badResult.reconciliationRequired).toBe(true);
    expect(badResult.verifiedIdentityMatch).toBe(false);
    expect(await fs.readFile(localFile, 'utf8')).toBe('REVIT-LOCAL-BYTES-999');

    // Now valid SHA-256 verified Cross-Provider Move completes & removes local source cleanly!
    forceBadUploadHash = false;
    const prepGood = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      {
        operation: 'move',
        sourceIdentityId: localRvt.sourceIdentityId,
        destinationConnectionId: gdriveConnId,
        targetName: 'SiteModel-Migrated.rvt',
        collisionPolicy: 'keep_both',
        crossProviderApproved: true
      }
    )) as { preparedActionId: string; confirmationId: string };
    const goodResult = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION,
      { senderOriginUrl: trustedOrigin },
      prepGood
    )) as { state: string; verifiedIdentityMatch: boolean };
    expect(goodResult.state).toBe('confirmed');
    expect(goodResult.verifiedIdentityMatch).toBe(true);
    expect(Array.from(driveItems.values()).some((x) => x.name === 'SiteModel-Migrated.rvt')).toBe(true);
    await expect(fs.access(localFile)).rejects.toThrow();

    // Revoking OAuth token via IPC marks Google Drive connection 'reauth_required' cleanly
    await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.REVOKE_CLOUD_PROVIDER,
      { senderOriginUrl: trustedOrigin },
      { connectionId: gdriveConnId }
    );
    const statusAfterRevoke = (await ipc.dispatch(
      DESKTOP_IPC_CHANNELS.GET_SOURCE_STATUS,
      { senderOriginUrl: trustedOrigin },
      { connectionId: gdriveConnId }
    )) as { state: string };
    expect(statusAfterRevoke.state).toBe('reauth_required');

    // HTTP 403 permission revoked probe verified on locked Drive folder
    const lockedGdrive = new GoogleDriveStorageAdapter({
      apiBaseUrl: `${gdriveServer.baseUrl}/drive/v3`,
      tokenResolver: () => validDriveToken
    });
    expect(await lockedGdrive.probeAvailability('gd-revoked', true)).toBe('provider_permission_revoked');

    store.close();
  });
});
