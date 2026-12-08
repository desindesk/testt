import {
  OfflineLeaseDto,
  SyncBootstrapResponse,
  SyncPullResponse,
  SyncPushRequest,
  SyncPushResponse
} from '@cwos/sync-contracts';
import { SyncTransport } from './desktop-sync-client';

export class SyncHttpError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'SyncHttpError';
  }
}

async function throwSyncHttpError(res: Response, fallbackPrefix: string): Promise<never> {
  let payload: { code?: string; message?: string } = {};
  try {
    payload = (await res.json()) as { code?: string; message?: string };
  } catch {
    payload = {};
  }
  const code = payload.code ?? `HTTP_${res.status}`;
  const msg = payload.message ?? `${fallbackPrefix} (${res.status})`;
  throw new SyncHttpError(res.status, code, `${msg} (${res.status})`);
}

export interface HttpSyncTransportOptions {
  baseUrl: string;
  /** Main-process-only bearer token accessor; the renderer never receives the token. */
  getSessionToken: () => string | null;
  fetchImpl?: typeof fetch;
}

/**
 * Production Electron main-process sync transport. Authentication remains a main-process
 * concern; the sandboxed renderer only sees an allowlisted IPC surface.
 */
export class HttpSyncTransport implements SyncTransport {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: HttpSyncTransportOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    const token = this.options.getSessionToken();
    if (!token) {
      throw new SyncHttpError(401, 'UNAUTHENTICATED', 'No authenticated desktop session available for sync');
    }
    return {
      Authorization: `Bearer ${token}`,
      ...(extra ?? {})
    };
  }

  async push(request: SyncPushRequest): Promise<SyncPushResponse> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/sync/push`, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(request)
    });
    if (!res.ok) {
      await throwSyncHttpError(res, 'Sync push failed');
    }
    return (await res.json()) as SyncPushResponse;
  }

  async pull(cursor?: string): Promise<SyncPullResponse> {
    const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    const res = await this.fetchImpl(`${this.baseUrl}/v1/sync/pull${qs}`, {
      headers: this.headers()
    });
    if (!res.ok) {
      await throwSyncHttpError(res, 'Sync pull failed');
    }
    return (await res.json()) as SyncPullResponse;
  }

  async bootstrap(): Promise<SyncBootstrapResponse> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/sync/bootstrap`, {
      headers: this.headers()
    });
    if (!res.ok) {
      await throwSyncHttpError(res, 'Sync bootstrap failed');
    }
    return (await res.json()) as SyncBootstrapResponse;
  }

  async issueOfflineLease(deviceId: string, orgId: string): Promise<OfflineLeaseDto> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/sync/lease`, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ deviceId, orgId })
    });
    if (!res.ok) {
      await throwSyncHttpError(res, 'Offline lease issue failed');
    }
    return (await res.json()) as OfflineLeaseDto;
  }

  async resolveConflict(
    conflictId: string,
    body: {
      resolution: 'keep_authoritative' | 'apply_local' | 'apply_merged';
      newOpId: string;
      deviceId: string;
      mergedTitle?: string;
      mergedContent?: string;
      mergedTaskPatch?: Record<string, unknown>;
    }
  ): Promise<{ conflictId: string; status: string; recordRevision?: number }> {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/sync/conflicts/${conflictId}/resolve`, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      await throwSyncHttpError(res, 'Conflict resolution failed');
    }
    return (await res.json()) as { conflictId: string; status: string; recordRevision?: number };
  }
}
