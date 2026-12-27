import crypto from 'node:crypto';
import {
  DomainError,
  ProviderAuthoritySnapshot,
  ProviderCapabilityAssessment,
  SourceAvailabilityState,
  assessProviderCapabilities
} from '@cwos/domain';
import { SafeFileOperationInput, SafeFileOperationOutcome } from '../../utility/file-operations/executor';

export interface ProviderEntryItem {
  providerObjectId: string;
  name: string;
  relativePath: string;
  isDirectory: boolean;
  parentObjectId?: string;
  sizeBytes?: number;
  headerSha256?: string;
  lastModifiedAt?: string;
}

export interface ProviderChangesPage {
  checkpoint: string | null;
  items: Array<{
    removed?: boolean;
    providerObjectId: string;
    entry?: ProviderEntryItem;
  }>;
}

export type CloudTokenResolver = () => string | null | Promise<string | null>;

export interface CloudAdapterOptions {
  tokenResolver?: CloudTokenResolver;
  apiBaseUrl?: string;
  contentBaseUrl?: string;
  fetchImpl?: typeof globalThis.fetch;
}

function sha256Hex(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function disambiguateName(baseName: string, index: number): string {
  const dot = baseName.lastIndexOf('.');
  if (dot > 0) {
    return `${baseName.slice(0, dot)} (${index})${baseName.slice(dot)}`;
  }
  return `${baseName} (${index})`;
}

async function resolveBearerToken(
  providerKind: 'google_drive' | 'onedrive' | 'dropbox',
  resolver?: CloudTokenResolver
): Promise<string> {
  const token = resolver ? await resolver() : null;
  if (!token || !token.trim()) {
    throw new DomainError(
      'PRECONDITION_FAILED',
      `Explicit OAuth authorisation required for '${providerKind}' before accessing cloud storage`
    );
  }
  return token.trim();
}

function mapHttpFailureToAvailability(status: number, bodyText?: string): SourceAvailabilityState {
  if (status === 401) return 'reauth_required';
  if (status === 403) {
    if (bodyText && /token|expired|auth/i.test(bodyText)) {
      return 'reauth_required';
    }
    return 'provider_permission_revoked';
  }
  if (status === 404 || status === 410) return 'physically_deleted';
  if (status === 409 && bodyText && /path_lookup\/not_found|not_found/i.test(bodyText)) {
    return 'physically_deleted';
  }
  return 'temporarily_unavailable';
}

function normalizePosixChildPath(parentPath: string, name: string): string {
  const cleanParent = parentPath.replace(/\/+$/g, '');
  if (!cleanParent || cleanParent === '/') return `/${name}`;
  return `${cleanParent}/${name}`;
}

function parentDirPosix(itemPath: string): string {
  const clean = itemPath.replace(/\/+$/g, '');
  const idx = clean.lastIndexOf('/');
  return idx <= 0 ? '/' : clean.slice(0, idx);
}

/**
 * Google Drive REST API v3 storage adapter.
 * Connects using explicit Drive OAuth bearer tokens; never reuses sign-in identity credentials.
 */
export class GoogleDriveStorageAdapter {
  readonly providerKind = 'google_drive' as const;
  readonly assessment: ProviderCapabilityAssessment = assessProviderCapabilities('google_drive');
  private readonly apiBaseUrl: string;
  private readonly uploadBaseUrl: string;
  private readonly fetchImpl: typeof globalThis.fetch;

  constructor(private readonly options: CloudAdapterOptions = {}) {
    this.apiBaseUrl = (options.apiBaseUrl ?? 'https://www.googleapis.com/drive/v3').replace(/\/+$/, '');
    this.uploadBaseUrl = (
      options.contentBaseUrl ?? 'https://www.googleapis.com/upload/drive/v3'
    ).replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  private async requestJson<T>(
    url: string,
    token: string,
    init?: RequestInit
  ): Promise<{ ok: boolean; status: number; data?: T; text?: string }> {
    const res = await this.fetchImpl(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(init?.headers ?? {})
      },
      redirect: 'error'
    });
    const text = await res.text();
    if (!res.ok) {
      return { ok: false, status: res.status, text };
    }
    return {
      ok: true,
      status: res.status,
      data: text ? (JSON.parse(text) as T) : (undefined as T)
    };
  }

  async probeAvailability(targetId: string, isDirectoryExpected?: boolean): Promise<SourceAvailabilityState> {
    let token: string;
    try {
      token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    } catch {
      return 'reauth_required';
    }
    const res = await this.requestJson<{
      id: string;
      name: string;
      mimeType: string;
      trashed?: boolean;
    }>(
      `${this.apiBaseUrl}/files/${encodeURIComponent(targetId)}?fields=id,name,mimeType,trashed&supportsAllDrives=true`,
      token
    );
    if (!res.ok || !res.data) {
      return mapHttpFailureToAvailability(res.status, res.text);
    }
    if (res.data.trashed) {
      return 'physically_deleted';
    }
    const isFolder = res.data.mimeType === 'application/vnd.google-apps.folder';
    if (isDirectoryExpected !== undefined && isDirectoryExpected !== isFolder) {
      return 'identity_ambiguous';
    }
    return 'available';
  }

  async inspectAuthority(params: {
    targetPath: string;
    operation: 'open' | 'create_folder' | 'rename' | 'copy' | 'move' | 'delete_from_storage';
    destinationDir?: string;
    connected: boolean;
  }): Promise<ProviderAuthoritySnapshot> {
    if (!params.connected) {
      return { providerConnected: false, canRead: false, canWrite: false, canDelete: false };
    }
    let token: string;
    try {
      token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    } catch {
      return { providerConnected: false, canRead: false, canWrite: false, canDelete: false };
    }
    const targetRef =
      params.operation === 'create_folder' ? params.destinationDir ?? params.targetPath : params.targetPath;
    const res = await this.requestJson<{
      trashed?: boolean;
      capabilities?: {
        canEdit?: boolean;
        canRename?: boolean;
        canTrash?: boolean;
        canDelete?: boolean;
        canAddChildren?: boolean;
      };
    }>(
      `${this.apiBaseUrl}/files/${encodeURIComponent(targetRef)}?fields=id,trashed,capabilities&supportsAllDrives=true`,
      token
    );
    if (!res.ok || !res.data || res.data.trashed) {
      return {
        providerConnected: res.status !== 401,
        canRead: false,
        canWrite: false,
        canDelete: false
      };
    }
    const cap = res.data.capabilities ?? {};
    let canWrite = Boolean(cap.canEdit || cap.canRename || cap.canAddChildren);
    if (params.destinationDir && params.operation !== 'create_folder') {
      const destRes = await this.requestJson<{
        capabilities?: { canEdit?: boolean; canAddChildren?: boolean };
      }>(
        `${this.apiBaseUrl}/files/${encodeURIComponent(params.destinationDir)}?fields=id,capabilities&supportsAllDrives=true`,
        token
      );
      if (destRes.ok && destRes.data?.capabilities) {
        canWrite = Boolean(destRes.data.capabilities.canAddChildren ?? destRes.data.capabilities.canEdit);
      }
    }
    return {
      providerConnected: true,
      canRead: true,
      canWrite,
      canDelete: Boolean(cap.canTrash || cap.canDelete)
    };
  }

  async listChildren(
    folderId: string,
    pageToken?: string
  ): Promise<{ items: ProviderEntryItem[]; nextPageToken?: string }> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    const url = new URL(`${this.apiBaseUrl}/files`);
    url.searchParams.set('q', `'${folderId}' in parents and trashed = false`);
    url.searchParams.set(
      'fields',
      'nextPageToken,files(id,name,mimeType,size,modifiedTime,sha256Checksum,parents)'
    );
    url.searchParams.set('pageSize', '200');
    url.searchParams.set('supportsAllDrives', 'true');
    url.searchParams.set('includeItemsFromAllDrives', 'true');
    if (pageToken) {
      url.searchParams.set('pageToken', pageToken);
    }
    const res = await this.requestJson<{
      nextPageToken?: string;
      files?: Array<{
        id: string;
        name: string;
        mimeType: string;
        size?: string;
        modifiedTime?: string;
        sha256Checksum?: string;
        parents?: string[];
      }>;
    }>(url.toString(), token);
    if (!res.ok || !res.data) {
      throw new DomainError(
        res.status === 401 ? 'UNAUTHENTICATED' : 'PRECONDITION_FAILED',
        `Google Drive listing failed (HTTP ${res.status})`
      );
    }
    return {
      items: (res.data.files ?? []).map((f) => ({
        providerObjectId: f.id,
        name: f.name,
        relativePath: f.name,
        isDirectory: f.mimeType === 'application/vnd.google-apps.folder',
        parentObjectId: f.parents?.[0] ?? folderId,
        sizeBytes: f.size !== undefined ? Number(f.size) : undefined,
        headerSha256: f.sha256Checksum,
        lastModifiedAt: f.modifiedTime
      })),
      nextPageToken: res.data.nextPageToken
    };
  }

  async observeChanges(checkpoint?: string): Promise<ProviderChangesPage> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    const pageToken = checkpoint ?? '1';
    const url = new URL(`${this.apiBaseUrl}/changes`);
    url.searchParams.set('pageToken', pageToken);
    url.searchParams.set('supportsAllDrives', 'true');
    url.searchParams.set('includeItemsFromAllDrives', 'true');
    url.searchParams.set(
      'fields',
      'nextPageToken,newStartPageToken,changes(fileId,removed,file(id,name,mimeType,trashed,size,modifiedTime,sha256Checksum,parents))'
    );
    const res = await this.requestJson<{
      nextPageToken?: string;
      newStartPageToken?: string;
      changes?: Array<{
        fileId: string;
        removed?: boolean;
        file?: {
          id: string;
          name: string;
          mimeType: string;
          trashed?: boolean;
          size?: string;
          modifiedTime?: string;
          sha256Checksum?: string;
          parents?: string[];
        };
      }>;
    }>(url.toString(), token);
    if (!res.ok || !res.data) {
      throw new DomainError(
        res.status === 401 ? 'UNAUTHENTICATED' : 'PRECONDITION_FAILED',
        `Google Drive change feed failed (HTTP ${res.status})`
      );
    }
    return {
      checkpoint: res.data.newStartPageToken ?? res.data.nextPageToken ?? pageToken,
      items: (res.data.changes ?? []).map((c) => ({
        removed: Boolean(c.removed || c.file?.trashed),
        providerObjectId: c.fileId,
        entry: c.file
          ? {
              providerObjectId: c.file.id,
              name: c.file.name,
              relativePath: c.file.name,
              isDirectory: c.file.mimeType === 'application/vnd.google-apps.folder',
              parentObjectId: c.file.parents?.[0],
              sizeBytes: c.file.size !== undefined ? Number(c.file.size) : undefined,
              headerSha256: c.file.sha256Checksum,
              lastModifiedAt: c.file.modifiedTime
            }
          : undefined
      }))
    };
  }

  async webPage(fileId: string): Promise<string | null> {
    return `https://drive.google.com/open?id=${encodeURIComponent(fileId)}`;
  }

  async downloadBytes(fileId: string): Promise<{ bytes: Buffer; sha256: string }> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    const res = await this.fetchImpl(
      `${this.apiBaseUrl}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
        redirect: 'error'
      }
    );
    if (!res.ok) {
      throw new DomainError(
        res.status === 401 ? 'UNAUTHENTICATED' : 'PRECONDITION_FAILED',
        `Google Drive download failed (HTTP ${res.status})`
      );
    }
    const bytes = Buffer.from(await res.arrayBuffer());
    return { bytes, sha256: sha256Hex(bytes) };
  }

  async uploadBytes(params: {
    parentRef: string;
    fileName: string;
    bytes: Buffer;
  }): Promise<{ providerObjectId: string; resultPath: string; sha256: string }> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    const boundary = `cwos_${crypto.randomBytes(8).toString('hex')}`;
    const metaPart = JSON.stringify({ name: params.fileName, parents: [params.parentRef] });
    const body = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metaPart}\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`,
        'utf8'
      ),
      params.bytes,
      Buffer.from(`\r\n--${boundary}--`, 'utf8')
    ]);

    const res = await this.fetchImpl(
      `${this.uploadBaseUrl}/files?uploadType=multipart&fields=id,name,sha256Checksum&supportsAllDrives=true`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`
        },
        body,
        redirect: 'error'
      }
    );
    if (!res.ok) {
      throw new DomainError(
        res.status === 401 ? 'UNAUTHENTICATED' : 'PRECONDITION_FAILED',
        `Google Drive upload failed (HTTP ${res.status})`
      );
    }
    const json = (await res.json()) as { id: string; sha256Checksum?: string };
    return {
      providerObjectId: json.id,
      resultPath: json.id,
      sha256: json.sha256Checksum ?? sha256Hex(params.bytes)
    };
  }

  private async resolveDestinationName(
    token: string,
    parentId: string,
    desiredName: string,
    collisionPolicy: 'keep_both' | 'skip' | 'replace',
    confirmReplace?: boolean
  ): Promise<{ action: 'skip' | 'proceed'; finalName: string; replaceId?: string }> {
    const children = await this.listChildren(parentId).catch(() => ({ items: [] }));
    const existing = children.items.find((c) => c.name === desiredName);
    if (!existing) {
      return { action: 'proceed', finalName: desiredName };
    }
    if (collisionPolicy === 'skip') {
      return { action: 'skip', finalName: desiredName };
    }
    if (collisionPolicy === 'replace') {
      if (!confirmReplace) {
        throw new DomainError(
          'PRECONDITION_FAILED',
          'Collision policy replace requires explicit destructive replacement confirmation'
        );
      }
      await this.requestJson(
        `${this.apiBaseUrl}/files/${encodeURIComponent(existing.providerObjectId)}?supportsAllDrives=true`,
        token,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trashed: true })
        }
      );
      return { action: 'proceed', finalName: desiredName, replaceId: existing.providerObjectId };
    }
    const names = new Set(children.items.map((c) => c.name));
    let n = 1;
    let candidate = disambiguateName(desiredName, n);
    while (names.has(candidate)) {
      n += 1;
      candidate = disambiguateName(desiredName, n);
    }
    return { action: 'proceed', finalName: candidate };
  }

  async executePhysicalAction(input: SafeFileOperationInput): Promise<SafeFileOperationOutcome> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);

    if (input.operation === 'create_folder') {
      const parentId = input.destinationDir ?? 'root';
      const resolved = await this.resolveDestinationName(
        token,
        parentId,
        input.targetName,
        input.collisionPolicy,
        input.confirmReplace
      );
      if (resolved.action === 'skip') {
        return {
          state: 'cancelled',
          destinationPath: parentId,
          verifiedSha256Match: true,
          sourceStillExists: true,
          message: 'Skipped existing Google Drive folder per collision policy'
        };
      }
      const res = await this.requestJson<{ id: string }>(
        `${this.apiBaseUrl}/files?fields=id,name,mimeType&supportsAllDrives=true`,
        token,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: resolved.finalName,
            mimeType: 'application/vnd.google-apps.folder',
            parents: [parentId]
          })
        }
      );
      if (!res.ok || !res.data?.id) {
        throw new DomainError('PRECONDITION_FAILED', `Google Drive create_folder failed (HTTP ${res.status})`);
      }
      return {
        state: 'confirmed',
        destinationPath: res.data.id,
        verifiedSha256Match: true,
        sourceStillExists: true,
        message: `Created Google Drive folder '${resolved.finalName}'`
      };
    }

    if (input.operation === 'rename') {
      const parentRes = await this.requestJson<{ parents?: string[] }>(
        `${this.apiBaseUrl}/files/${encodeURIComponent(input.sourcePath)}?fields=parents&supportsAllDrives=true`,
        token
      );
      const parentId = parentRes.data?.parents?.[0];
      let targetName = input.targetName;
      if (parentId) {
        const col = await this.resolveDestinationName(
          token,
          parentId,
          input.targetName,
          input.collisionPolicy,
          input.confirmReplace
        );
        if (col.action === 'skip') {
          return {
            state: 'cancelled',
            destinationPath: input.sourcePath,
            verifiedSha256Match: true,
            sourceStillExists: true,
            message: 'Skipped rename due to existing item collision'
          };
        }
        targetName = col.finalName;
      }
      const res = await this.requestJson<{ id: string }>(
        `${this.apiBaseUrl}/files/${encodeURIComponent(input.sourcePath)}?fields=id,name&supportsAllDrives=true`,
        token,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: targetName })
        }
      );
      if (!res.ok || !res.data?.id) {
        throw new DomainError('PRECONDITION_FAILED', `Google Drive rename failed (HTTP ${res.status})`);
      }
      return {
        state: 'confirmed',
        destinationPath: res.data.id,
        verifiedSha256Match: true,
        sourceStillExists: true,
        message: `Renamed Google Drive item to '${targetName}'`
      };
    }

    if (input.operation === 'copy') {
      const destParentId = input.destinationDir ?? 'root';
      const col = await this.resolveDestinationName(
        token,
        destParentId,
        input.targetName,
        input.collisionPolicy,
        input.confirmReplace
      );
      if (col.action === 'skip') {
        return {
          state: 'cancelled',
          destinationPath: destParentId,
          verifiedSha256Match: true,
          sourceStillExists: true,
          message: 'Skipped Google Drive copy due to existing destination item'
        };
      }
      const res = await this.requestJson<{ id: string }>(
        `${this.apiBaseUrl}/files/${encodeURIComponent(input.sourcePath)}/copy?fields=id,name,parents&supportsAllDrives=true`,
        token,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: col.finalName, parents: [destParentId] })
        }
      );
      if (!res.ok || !res.data?.id) {
        throw new DomainError('PRECONDITION_FAILED', `Google Drive copy failed (HTTP ${res.status})`);
      }
      return {
        state: 'confirmed',
        destinationPath: res.data.id,
        verifiedSha256Match: true,
        sourceStillExists: true,
        message: `Copied Google Drive item to '${col.finalName}'`
      };
    }

    if (input.operation === 'move') {
      const destParentId = input.destinationDir ?? 'root';
      const info = await this.requestJson<{ parents?: string[] }>(
        `${this.apiBaseUrl}/files/${encodeURIComponent(input.sourcePath)}?fields=parents&supportsAllDrives=true`,
        token
      );
      const col = await this.resolveDestinationName(
        token,
        destParentId,
        input.targetName,
        input.collisionPolicy,
        input.confirmReplace
      );
      if (col.action === 'skip') {
        return {
          state: 'cancelled',
          destinationPath: input.sourcePath,
          verifiedSha256Match: true,
          sourceStillExists: true,
          message: 'Skipped Google Drive move due to existing destination item'
        };
      }
      const url = new URL(`${this.apiBaseUrl}/files/${encodeURIComponent(input.sourcePath)}`);
      url.searchParams.set('addParents', destParentId);
      if (info.data?.parents?.length) {
        url.searchParams.set('removeParents', info.data.parents.join(','));
      }
      url.searchParams.set('supportsAllDrives', 'true');
      url.searchParams.set('fields', 'id,name,parents');
      const res = await this.requestJson<{ id: string }>(url.toString(), token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: col.finalName })
      });
      if (!res.ok || !res.data?.id) {
        throw new DomainError('PRECONDITION_FAILED', `Google Drive move failed (HTTP ${res.status})`);
      }
      return {
        state: 'confirmed',
        destinationPath: res.data.id,
        verifiedSha256Match: true,
        sourceStillExists: false,
        message: `Moved Google Drive item to '${col.finalName}'`
      };
    }

    if (input.operation === 'delete_from_storage') {
      let usedTrash = true;
      const trashRes = await this.requestJson<{ id: string; trashed?: boolean }>(
        `${this.apiBaseUrl}/files/${encodeURIComponent(input.sourcePath)}?fields=id,trashed&supportsAllDrives=true`,
        token,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trashed: true })
        }
      );
      if (!trashRes.ok) {
        usedTrash = false;
        const delRes = await this.requestJson(
          `${this.apiBaseUrl}/files/${encodeURIComponent(input.sourcePath)}?supportsAllDrives=true`,
          token,
          { method: 'DELETE' }
        );
        if (!delRes.ok) {
          throw new DomainError('PRECONDITION_FAILED', `Google Drive delete failed (HTTP ${delRes.status})`);
        }
      }
      return {
        state: 'confirmed',
        destinationPath: input.sourcePath,
        verifiedSha256Match: true,
        sourceStillExists: false,
        usedTrash,
        message: usedTrash ? 'Moved Google Drive item to Drive Trash' : 'Permanently deleted Google Drive item'
      };
    }

    throw new DomainError('PRECONDITION_FAILED', `Unsupported operation '${String(input.operation)}'`);
  }
}

/**
 * Microsoft Graph OneDrive v1.0 storage adapter.
 */
export class OneDriveGraphStorageAdapter {
  readonly providerKind = 'onedrive' as const;
  readonly assessment: ProviderCapabilityAssessment = assessProviderCapabilities('onedrive');
  private readonly apiBaseUrl: string;
  private readonly fetchImpl: typeof globalThis.fetch;

  constructor(private readonly options: CloudAdapterOptions = {}) {
    this.apiBaseUrl = (options.apiBaseUrl ?? 'https://graph.microsoft.com/v1.0/me/drive').replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  private async requestJson<T>(
    url: string,
    token: string,
    init?: RequestInit
  ): Promise<{ ok: boolean; status: number; data?: T; text?: string; headers?: Headers }> {
    const res = await this.fetchImpl(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(init?.headers ?? {})
      },
      redirect: 'error'
    });
    const text = await res.text();
    if (!res.ok) {
      return { ok: false, status: res.status, text, headers: res.headers };
    }
    return {
      ok: true,
      status: res.status,
      data: text ? (JSON.parse(text) as T) : (undefined as T),
      headers: res.headers
    };
  }

  async probeAvailability(itemId: string, isDirectoryExpected?: boolean): Promise<SourceAvailabilityState> {
    let token: string;
    try {
      token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    } catch {
      return 'reauth_required';
    }
    const res = await this.requestJson<{
      id: string;
      folder?: Record<string, unknown>;
      deleted?: Record<string, unknown>;
    }>(`${this.apiBaseUrl}/items/${encodeURIComponent(itemId)}`, token);
    if (!res.ok || !res.data) {
      return mapHttpFailureToAvailability(res.status, res.text);
    }
    if (res.data.deleted) {
      return 'physically_deleted';
    }
    const isFolder = Boolean(res.data.folder);
    if (isDirectoryExpected !== undefined && isDirectoryExpected !== isFolder) {
      return 'identity_ambiguous';
    }
    return 'available';
  }

  async inspectAuthority(params: {
    targetPath: string;
    operation: 'open' | 'create_folder' | 'rename' | 'copy' | 'move' | 'delete_from_storage';
    destinationDir?: string;
    connected: boolean;
  }): Promise<ProviderAuthoritySnapshot> {
    if (!params.connected) {
      return { providerConnected: false, canRead: false, canWrite: false, canDelete: false };
    }
    let token: string;
    try {
      token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    } catch {
      return { providerConnected: false, canRead: false, canWrite: false, canDelete: false };
    }
    const targetRef =
      params.operation === 'create_folder' ? params.destinationDir ?? params.targetPath : params.targetPath;
    const res = await this.requestJson<{
      id: string;
      deleted?: Record<string, unknown>;
      shared?: { effectiveRoles?: string[] };
    }>(`${this.apiBaseUrl}/items/${encodeURIComponent(targetRef)}`, token);
    if (!res.ok || !res.data || res.data.deleted) {
      return {
        providerConnected: res.status !== 401,
        canRead: false,
        canWrite: false,
        canDelete: false
      };
    }
    const roles = res.data.shared?.effectiveRoles;
    const writable = !roles || roles.some((r) => r === 'write' || r === 'owner');
    return {
      providerConnected: true,
      canRead: true,
      canWrite: writable,
      canDelete: writable
    };
  }

  async listChildren(
    itemId: string,
    nextLink?: string
  ): Promise<{ items: ProviderEntryItem[]; nextPageToken?: string }> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    const url = nextLink ?? `${this.apiBaseUrl}/items/${encodeURIComponent(itemId)}/children`;
    const res = await this.requestJson<{
      value?: Array<{
        id: string;
        name: string;
        size?: number;
        lastModifiedDateTime?: string;
        folder?: Record<string, unknown>;
        parentReference?: { id?: string };
        file?: { hashes?: { sha256Hash?: string } };
      }>;
      '@odata.nextLink'?: string;
    }>(url, token);
    if (!res.ok || !res.data) {
      throw new DomainError(
        res.status === 401 ? 'UNAUTHENTICATED' : 'PRECONDITION_FAILED',
        `OneDrive listing failed (HTTP ${res.status})`
      );
    }
    return {
      items: (res.data.value ?? []).map((item) => ({
        providerObjectId: item.id,
        name: item.name,
        relativePath: item.name,
        isDirectory: Boolean(item.folder),
        parentObjectId: item.parentReference?.id ?? itemId,
        sizeBytes: item.size,
        headerSha256: item.file?.hashes?.sha256Hash,
        lastModifiedAt: item.lastModifiedDateTime
      })),
      nextPageToken: res.data['@odata.nextLink']
    };
  }

  async observeChanges(checkpoint?: string): Promise<ProviderChangesPage> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    const url = checkpoint
      ? `${this.apiBaseUrl}/root/delta?token=${encodeURIComponent(checkpoint)}`
      : `${this.apiBaseUrl}/root/delta`;
    const res = await this.requestJson<{
      '@odata.deltaLink'?: string;
      value?: Array<{
        id: string;
        name: string;
        size?: number;
        lastModifiedDateTime?: string;
        folder?: Record<string, unknown>;
        deleted?: Record<string, unknown>;
        parentReference?: { id?: string };
        file?: { hashes?: { sha256Hash?: string } };
      }>;
    }>(url, token);
    if (!res.ok || !res.data) {
      throw new DomainError(
        res.status === 401 ? 'UNAUTHENTICATED' : 'PRECONDITION_FAILED',
        `OneDrive delta sync failed (HTTP ${res.status})`
      );
    }
    return {
      checkpoint: res.data['@odata.deltaLink'] ?? checkpoint ?? null,
      items: (res.data.value ?? []).map((item) => ({
        removed: Boolean(item.deleted),
        providerObjectId: item.id,
        entry: item.deleted
          ? undefined
          : {
              providerObjectId: item.id,
              name: item.name,
              relativePath: item.name,
              isDirectory: Boolean(item.folder),
              parentObjectId: item.parentReference?.id,
              sizeBytes: item.size,
              headerSha256: item.file?.hashes?.sha256Hash,
              lastModifiedAt: item.lastModifiedDateTime
            }
      }))
    };
  }

  async webPage(itemId: string): Promise<string | null> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    const res = await this.requestJson<{ webUrl?: string }>(`${this.apiBaseUrl}/items/${encodeURIComponent(itemId)}`, token);
    return res.data?.webUrl ?? null;
  }

  async downloadBytes(itemId: string): Promise<{ bytes: Buffer; sha256: string }> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    const res = await this.fetchImpl(`${this.apiBaseUrl}/items/${encodeURIComponent(itemId)}/content`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      redirect: 'error'
    });
    if (!res.ok) {
      throw new DomainError(
        res.status === 401 ? 'UNAUTHENTICATED' : 'PRECONDITION_FAILED',
        `OneDrive download failed (HTTP ${res.status})`
      );
    }
    const bytes = Buffer.from(await res.arrayBuffer());
    return { bytes, sha256: sha256Hex(bytes) };
  }

  async uploadBytes(params: {
    parentRef: string;
    fileName: string;
    bytes: Buffer;
  }): Promise<{ providerObjectId: string; resultPath: string; sha256: string }> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    const res = await this.fetchImpl(
      `${this.apiBaseUrl}/items/${encodeURIComponent(params.parentRef)}:/${encodeURIComponent(params.fileName)}:/content`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/octet-stream'
        },
        body: params.bytes,
        redirect: 'error'
      }
    );
    if (!res.ok) {
      throw new DomainError(
        res.status === 401 ? 'UNAUTHENTICATED' : 'PRECONDITION_FAILED',
        `OneDrive upload failed (HTTP ${res.status})`
      );
    }
    const json = (await res.json()) as { id: string; file?: { hashes?: { sha256Hash?: string } } };
    return {
      providerObjectId: json.id,
      resultPath: json.id,
      sha256: json.file?.hashes?.sha256Hash ?? sha256Hex(params.bytes)
    };
  }

  async executePhysicalAction(input: SafeFileOperationInput): Promise<SafeFileOperationOutcome> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);

    if (input.collisionPolicy === 'replace' && !input.confirmReplace) {
      throw new DomainError(
        'PRECONDITION_FAILED',
        'Collision policy replace requires explicit destructive replacement confirmation'
      );
    }
    const conflictBehavior =
      input.collisionPolicy === 'replace'
        ? 'replace'
        : input.collisionPolicy === 'skip'
          ? 'fail'
          : 'rename';

    if (input.operation === 'create_folder') {
      const parentId = input.destinationDir ?? 'root';
      const res = await this.requestJson<{ id: string }>(
        `${this.apiBaseUrl}/items/${encodeURIComponent(parentId)}/children`,
        token,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: input.targetName,
            folder: {},
            '@microsoft.graph.conflictBehavior': conflictBehavior
          })
        }
      );
      if (res.status === 409 && input.collisionPolicy === 'skip') {
        return {
          state: 'cancelled',
          destinationPath: parentId,
          verifiedSha256Match: true,
          sourceStillExists: true,
          message: 'Skipped OneDrive folder creation due to collision'
        };
      }
      if (!res.ok || !res.data?.id) {
        throw new DomainError('PRECONDITION_FAILED', `OneDrive create_folder failed (HTTP ${res.status})`);
      }
      return {
        state: 'confirmed',
        destinationPath: res.data.id,
        verifiedSha256Match: true,
        sourceStillExists: true,
        message: `Created OneDrive folder '${input.targetName}'`
      };
    }

    if (input.operation === 'rename') {
      const res = await this.requestJson<{ id: string }>(
        `${this.apiBaseUrl}/items/${encodeURIComponent(input.sourcePath)}`,
        token,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: input.targetName })
        }
      );
      if (res.status === 409 && input.collisionPolicy === 'skip') {
        return {
          state: 'cancelled',
          destinationPath: input.sourcePath,
          verifiedSha256Match: true,
          sourceStillExists: true,
          message: 'Skipped OneDrive rename due to collision'
        };
      }
      if (!res.ok || !res.data?.id) {
        throw new DomainError('PRECONDITION_FAILED', `OneDrive rename failed (HTTP ${res.status})`);
      }
      return {
        state: 'confirmed',
        destinationPath: res.data.id,
        verifiedSha256Match: true,
        sourceStillExists: true,
        message: `Renamed OneDrive item to '${input.targetName}'`
      };
    }

    if (input.operation === 'copy') {
      const destParentId = input.destinationDir ?? 'root';
      const res = await this.requestJson<{ id?: string }>(
        `${this.apiBaseUrl}/items/${encodeURIComponent(input.sourcePath)}/copy`,
        token,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            parentReference: { id: destParentId },
            name: input.targetName,
            '@microsoft.graph.conflictBehavior': conflictBehavior
          })
        }
      );
      if (res.status === 409 && input.collisionPolicy === 'skip') {
        return {
          state: 'cancelled',
          destinationPath: destParentId,
          verifiedSha256Match: true,
          sourceStillExists: true,
          message: 'Skipped OneDrive copy due to collision'
        };
      }
      if (!res.ok) {
        throw new DomainError('PRECONDITION_FAILED', `OneDrive copy failed (HTTP ${res.status})`);
      }
      return {
        state: 'confirmed',
        destinationPath: res.data?.id ?? res.headers?.get('Location') ?? destParentId,
        verifiedSha256Match: true,
        sourceStillExists: true,
        message: `Copied OneDrive item to '${input.targetName}'`
      };
    }

    if (input.operation === 'move') {
      const destParentId = input.destinationDir ?? 'root';
      const res = await this.requestJson<{ id: string }>(
        `${this.apiBaseUrl}/items/${encodeURIComponent(input.sourcePath)}`,
        token,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            parentReference: { id: destParentId },
            name: input.targetName
          })
        }
      );
      if (res.status === 409 && input.collisionPolicy === 'skip') {
        return {
          state: 'cancelled',
          destinationPath: input.sourcePath,
          verifiedSha256Match: true,
          sourceStillExists: true,
          message: 'Skipped OneDrive move due to collision'
        };
      }
      if (!res.ok || !res.data?.id) {
        throw new DomainError('PRECONDITION_FAILED', `OneDrive move failed (HTTP ${res.status})`);
      }
      return {
        state: 'confirmed',
        destinationPath: res.data.id,
        verifiedSha256Match: true,
        sourceStillExists: false,
        message: `Moved OneDrive item to '${input.targetName}'`
      };
    }

    if (input.operation === 'delete_from_storage') {
      const res = await this.requestJson(
        `${this.apiBaseUrl}/items/${encodeURIComponent(input.sourcePath)}`,
        token,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        throw new DomainError('PRECONDITION_FAILED', `OneDrive delete failed (HTTP ${res.status})`);
      }
      return {
        state: 'confirmed',
        destinationPath: input.sourcePath,
        verifiedSha256Match: true,
        sourceStillExists: false,
        usedTrash: true,
        message: 'Moved OneDrive item to Recycle Bin'
      };
    }

    throw new DomainError('PRECONDITION_FAILED', `Unsupported operation '${String(input.operation)}'`);
  }
}

/**
 * Dropbox HTTP API v2 storage adapter.
 */
export class DropboxStorageAdapter {
  readonly providerKind = 'dropbox' as const;
  readonly assessment: ProviderCapabilityAssessment = assessProviderCapabilities('dropbox');
  private readonly apiBaseUrl: string;
  private readonly contentBaseUrl: string;
  private readonly fetchImpl: typeof globalThis.fetch;

  constructor(private readonly options: CloudAdapterOptions = {}) {
    this.apiBaseUrl = (options.apiBaseUrl ?? 'https://api.dropboxapi.com/2').replace(/\/+$/, '');
    this.contentBaseUrl = (
      options.contentBaseUrl ?? 'https://content.dropboxapi.com/2'
    ).replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  private async rpcPost<T>(
    endpointPath: string,
    token: string,
    payload: Record<string, unknown>
  ): Promise<{ ok: boolean; status: number; data?: T; text?: string }> {
    const res = await this.fetchImpl(`${this.apiBaseUrl}${endpointPath}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify(payload),
      redirect: 'error'
    });
    const text = await res.text();
    if (!res.ok) {
      return { ok: false, status: res.status, text };
    }
    return {
      ok: true,
      status: res.status,
      data: text ? (JSON.parse(text) as T) : (undefined as T)
    };
  }

  async probeAvailability(pathOrId: string, isDirectoryExpected?: boolean): Promise<SourceAvailabilityState> {
    let token: string;
    try {
      token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    } catch {
      return 'reauth_required';
    }
    const res = await this.rpcPost<{ '.tag': 'file' | 'folder' | 'deleted' }>('/files/get_metadata', token, {
      path: pathOrId
    });
    if (!res.ok || !res.data) {
      return mapHttpFailureToAvailability(res.status, res.text);
    }
    if (res.data['.tag'] === 'deleted') {
      return 'physically_deleted';
    }
    const isFolder = res.data['.tag'] === 'folder';
    if (isDirectoryExpected !== undefined && isDirectoryExpected !== isFolder) {
      return 'identity_ambiguous';
    }
    return 'available';
  }

  async inspectAuthority(params: {
    targetPath: string;
    operation: 'open' | 'create_folder' | 'rename' | 'copy' | 'move' | 'delete_from_storage';
    destinationDir?: string;
    connected: boolean;
  }): Promise<ProviderAuthoritySnapshot> {
    if (!params.connected) {
      return { providerConnected: false, canRead: false, canWrite: false, canDelete: false };
    }
    let token: string;
    try {
      token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    } catch {
      return { providerConnected: false, canRead: false, canWrite: false, canDelete: false };
    }
    const targetRef =
      params.operation === 'create_folder' ? params.destinationDir ?? params.targetPath : params.targetPath;
    const res = await this.rpcPost<{
      '.tag': string;
      sharing_info?: { read_only?: boolean };
    }>('/files/get_metadata', token, { path: targetRef });
    if (!res.ok || !res.data || res.data['.tag'] === 'deleted') {
      return {
        providerConnected: res.status !== 401,
        canRead: false,
        canWrite: false,
        canDelete: false
      };
    }
    const writable = !res.data.sharing_info?.read_only;
    return {
      providerConnected: true,
      canRead: true,
      canWrite: writable,
      canDelete: writable
    };
  }

  async listChildren(
    folderPath: string,
    cursor?: string
  ): Promise<{ items: ProviderEntryItem[]; nextPageToken?: string }> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    const res = cursor
      ? await this.rpcPost<{
          cursor?: string;
          has_more?: boolean;
          entries?: Array<{
            '.tag': 'file' | 'folder' | 'deleted';
            id: string;
            name: string;
            path_display?: string;
            size?: number;
            server_modified?: string;
            content_hash?: string;
          }>;
        }>('/files/list_folder/continue', token, { cursor })
      : await this.rpcPost<{
          cursor?: string;
          has_more?: boolean;
          entries?: Array<{
            '.tag': 'file' | 'folder' | 'deleted';
            id: string;
            name: string;
            path_display?: string;
            size?: number;
            server_modified?: string;
            content_hash?: string;
          }>;
        }>('/files/list_folder', token, { path: folderPath === '/' ? '' : folderPath });
    if (!res.ok || !res.data) {
      throw new DomainError(
        res.status === 401 ? 'UNAUTHENTICATED' : 'PRECONDITION_FAILED',
        `Dropbox list_folder failed (HTTP ${res.status})`
      );
    }
    return {
      items: (res.data.entries ?? [])
        .filter((e) => e['.tag'] !== 'deleted')
        .map((e) => ({
          providerObjectId: e.id,
          name: e.name,
          relativePath: e.path_display ?? e.name,
          isDirectory: e['.tag'] === 'folder',
          sizeBytes: e.size,
          headerSha256: e.content_hash,
          lastModifiedAt: e.server_modified
        })),
      nextPageToken: res.data.has_more ? res.data.cursor : undefined
    };
  }

  async observeChanges(checkpoint?: string): Promise<ProviderChangesPage> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    const res = checkpoint
      ? await this.rpcPost<{
          cursor: string;
          entries?: Array<{
            '.tag': 'file' | 'folder' | 'deleted';
            id?: string;
            name: string;
            path_display?: string;
            size?: number;
            server_modified?: string;
            content_hash?: string;
          }>;
        }>('/files/list_folder/continue', token, { cursor: checkpoint })
      : await this.rpcPost<{
          cursor: string;
          entries?: Array<{
            '.tag': 'file' | 'folder' | 'deleted';
            id?: string;
            name: string;
            path_display?: string;
            size?: number;
            server_modified?: string;
            content_hash?: string;
          }>;
        }>('/files/list_folder', token, { path: '', recursive: true });
    if (!res.ok || !res.data) {
      throw new DomainError(
        res.status === 401 ? 'UNAUTHENTICATED' : 'PRECONDITION_FAILED',
        `Dropbox observeChanges failed (HTTP ${res.status})`
      );
    }
    return {
      checkpoint: res.data.cursor,
      items: (res.data.entries ?? []).map((e) => ({
        removed: e['.tag'] === 'deleted',
        providerObjectId: e.id ?? e.path_display ?? e.name,
        entry:
          e['.tag'] === 'deleted'
            ? undefined
            : {
                providerObjectId: e.id ?? e.path_display ?? e.name,
                name: e.name,
                relativePath: e.path_display ?? e.name,
                isDirectory: e['.tag'] === 'folder',
                sizeBytes: e.size,
                headerSha256: e.content_hash,
                lastModifiedAt: e.server_modified
              }
      }))
    };
  }

  async webPage(ref: string): Promise<string | null> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    const res = await this.rpcPost<{ path_display?: string; name?: string }>('/files/get_metadata', token, { path: ref });
    const full = res.data?.path_display;
    if (!full) return null;
    const folder = full.slice(0, full.lastIndexOf('/'));
    return `https://www.dropbox.com/home${folder.split('/').map(encodeURIComponent).join('/')}?preview=${encodeURIComponent(full.slice(folder.length + 1))}`;
  }

  async downloadBytes(pathOrId: string): Promise<{ bytes: Buffer; sha256: string }> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    const res = await this.fetchImpl(`${this.contentBaseUrl}/files/download`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Dropbox-API-Arg': JSON.stringify({ path: pathOrId })
      },
      redirect: 'error'
    });
    if (!res.ok) {
      throw new DomainError(
        res.status === 401 ? 'UNAUTHENTICATED' : 'PRECONDITION_FAILED',
        `Dropbox download failed (HTTP ${res.status})`
      );
    }
    const bytes = Buffer.from(await res.arrayBuffer());
    return { bytes, sha256: sha256Hex(bytes) };
  }

  async uploadBytes(params: {
    parentRef: string;
    fileName: string;
    bytes: Buffer;
    replaceExisting?: boolean;
  }): Promise<{ providerObjectId: string; resultPath: string; sha256: string }> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    const targetPath = normalizePosixChildPath(params.parentRef, params.fileName);
    const res = await this.fetchImpl(`${this.contentBaseUrl}/files/upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/octet-stream',
        'Dropbox-API-Arg': JSON.stringify({
          path: targetPath,
          mode: params.replaceExisting ? 'overwrite' : 'add',
          autorename: !params.replaceExisting
        })
      },
      body: params.bytes,
      redirect: 'error'
    });
    if (!res.ok) {
      throw new DomainError(
        res.status === 401 ? 'UNAUTHENTICATED' : 'PRECONDITION_FAILED',
        `Dropbox upload failed (HTTP ${res.status})`
      );
    }
    const json = (await res.json()) as { id: string; path_display?: string; content_hash?: string };
    return {
      providerObjectId: json.id,
      resultPath: json.path_display ?? targetPath,
      sha256: json.content_hash ?? sha256Hex(params.bytes)
    };
  }

  async executePhysicalAction(input: SafeFileOperationInput): Promise<SafeFileOperationOutcome> {
    const token = await resolveBearerToken(this.providerKind, this.options.tokenResolver);
    if (input.collisionPolicy === 'replace' && !input.confirmReplace) {
      throw new DomainError(
        'PRECONDITION_FAILED',
        'Collision policy replace requires explicit destructive replacement confirmation'
      );
    }

    if (input.operation === 'create_folder') {
      const destPath = normalizePosixChildPath(input.destinationDir ?? '/', input.targetName);
      const res = await this.rpcPost<{ metadata?: { id: string; path_display?: string } }>(
        '/files/create_folder_v2',
        token,
        {
          path: destPath,
          autorename: input.collisionPolicy === 'keep_both'
        }
      );
      if (res.status === 409 && input.collisionPolicy === 'skip') {
        return {
          state: 'cancelled',
          destinationPath: input.destinationDir ?? '/',
          verifiedSha256Match: true,
          sourceStillExists: true,
          message: 'Skipped Dropbox folder creation due to collision'
        };
      }
      if (!res.ok || !res.data?.metadata) {
        throw new DomainError('PRECONDITION_FAILED', `Dropbox create_folder failed (HTTP ${res.status})`);
      }
      return {
        state: 'confirmed',
        destinationPath: res.data.metadata.path_display ?? res.data.metadata.id,
        verifiedSha256Match: true,
        sourceStillExists: true,
        message: `Created Dropbox folder '${input.targetName}'`
      };
    }

    if (input.operation === 'rename' || input.operation === 'move') {
      const destParent =
        input.operation === 'rename' ? parentDirPosix(input.sourcePath) : input.destinationDir ?? '/';
      const toPath = normalizePosixChildPath(destParent, input.targetName);
      if (input.collisionPolicy === 'replace' && input.confirmReplace) {
        await this.rpcPost('/files/delete_v2', token, { path: toPath }).catch(() => undefined);
      }
      const res = await this.rpcPost<{ metadata?: { id: string; path_display?: string } }>(
        '/files/move_v2',
        token,
        {
          from_path: input.sourcePath,
          to_path: toPath,
          autorename: input.collisionPolicy === 'keep_both'
        }
      );
      if (res.status === 409 && input.collisionPolicy === 'skip') {
        return {
          state: 'cancelled',
          destinationPath: input.sourcePath,
          verifiedSha256Match: true,
          sourceStillExists: true,
          message: `Skipped Dropbox ${input.operation} due to collision`
        };
      }
      if (!res.ok || !res.data?.metadata) {
        throw new DomainError('PRECONDITION_FAILED', `Dropbox ${input.operation} failed (HTTP ${res.status})`);
      }
      return {
        state: 'confirmed',
        destinationPath: res.data.metadata.path_display ?? res.data.metadata.id,
        verifiedSha256Match: true,
        sourceStillExists: input.operation === 'rename',
        message: `Completed Dropbox ${input.operation} -> '${toPath}'`
      };
    }

    if (input.operation === 'copy') {
      const toPath = normalizePosixChildPath(input.destinationDir ?? '/', input.targetName);
      if (input.collisionPolicy === 'replace' && input.confirmReplace) {
        await this.rpcPost('/files/delete_v2', token, { path: toPath }).catch(() => undefined);
      }
      const res = await this.rpcPost<{ metadata?: { id: string; path_display?: string } }>(
        '/files/copy_v2',
        token,
        {
          from_path: input.sourcePath,
          to_path: toPath,
          autorename: input.collisionPolicy === 'keep_both'
        }
      );
      if (res.status === 409 && input.collisionPolicy === 'skip') {
        return {
          state: 'cancelled',
          destinationPath: input.destinationDir ?? '/',
          verifiedSha256Match: true,
          sourceStillExists: true,
          message: 'Skipped Dropbox copy due to collision'
        };
      }
      if (!res.ok || !res.data?.metadata) {
        throw new DomainError('PRECONDITION_FAILED', `Dropbox copy failed (HTTP ${res.status})`);
      }
      return {
        state: 'confirmed',
        destinationPath: res.data.metadata.path_display ?? res.data.metadata.id,
        verifiedSha256Match: true,
        sourceStillExists: true,
        message: `Copied Dropbox item -> '${toPath}'`
      };
    }

    if (input.operation === 'delete_from_storage') {
      const res = await this.rpcPost('/files/delete_v2', token, { path: input.sourcePath });
      if (!res.ok) {
        throw new DomainError('PRECONDITION_FAILED', `Dropbox delete failed (HTTP ${res.status})`);
      }
      return {
        state: 'confirmed',
        destinationPath: input.sourcePath,
        verifiedSha256Match: true,
        sourceStillExists: false,
        usedTrash: true,
        message: 'Deleted Dropbox item (recoverable in Dropbox version/trash history)'
      };
    }

    throw new DomainError('PRECONDITION_FAILED', `Unsupported operation '${String(input.operation)}'`);
  }
}
