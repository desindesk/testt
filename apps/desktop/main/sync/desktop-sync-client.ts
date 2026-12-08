import {
  SyncBootstrapResponse,
  SyncPullResponse,
  SyncPushRequest,
  SyncPushResponse,
  SyncOperationResult,
  SyncOperationState
} from '@cwos/sync-contracts';
import { LocalSqliteStore } from '../local-data/sqlite-store';

export interface SyncTransport {
  push(request: SyncPushRequest): Promise<SyncPushResponse>;
  pull(cursor?: string): Promise<SyncPullResponse>;
  bootstrap(): Promise<SyncBootstrapResponse>;
}

function classifyPushTransportFailure(err: unknown): {
  state: Extract<SyncOperationState, 'auth_expired' | 'held_restricted' | 'held_revoked' | 'retryable_failure'>;
  requiresQuarantine: boolean;
  reason: string;
} {
  const statusCode =
    err && typeof err === 'object' && 'statusCode' in err
      ? Number((err as { statusCode?: unknown }).statusCode)
      : undefined;
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const message = err instanceof Error ? err.message : 'Network retryable failure';

  if (statusCode === 401 || code === 'UNAUTHENTICATED' || /\(401\)/.test(message)) {
    return { state: 'auth_expired', requiresQuarantine: false, reason: message };
  }
  if (code === 'RESTRICTED_READ_ONLY' || (statusCode === 403 && /restricted/i.test(message))) {
    return { state: 'held_restricted', requiresQuarantine: true, reason: message };
  }
  if (statusCode === 403 || code === 'FORBIDDEN' || code === 'ORG_PENDING_DELETION') {
    return { state: 'held_revoked', requiresQuarantine: true, reason: message };
  }
  return { state: 'retryable_failure', requiresQuarantine: false, reason: message };
}

function isCursorRebootstrapError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const statusCode = 'statusCode' in err ? Number((err as { statusCode?: unknown }).statusCode) : undefined;
  const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
  const msg = err instanceof Error ? err.message : '';
  return (
    statusCode === 412 ||
    code === 'CURSOR_REBOOTSTRAP_REQUIRED' ||
    msg.includes('CURSOR_REBOOTSTRAP_REQUIRED') ||
    /\(412\)/.test(msg)
  );
}

/**
 * Desktop sync coordinator.
 * - Push sends the durable outbox with the bound 14-day lease id.
 * - Pull applies every permitted upsert/tombstone/redaction before advancing the cursor.
 * - Handles CURSOR_REBOOTSTRAP_REQUIRED automatically while preserving local pending ops/drafts.
 * - Classifies 401 auth_expired, Restricted/Revoked holds, and retryable failures without losing op_ids.
 */
export class DesktopSyncClient {
  constructor(
    private readonly localStore: LocalSqliteStore,
    private readonly transport: SyncTransport
  ) {}

  async syncPendingOperations(): Promise<SyncPushResponse | null> {
    const session = this.localStore.getActiveSession();
    const pending = this.localStore.listPendingOperations();
    if (pending.length === 0) {
      return null;
    }

    const opIds = pending.map((op) => op.opId);
    this.localStore.markOperationsSending(opIds);

    try {
      const leaseId = this.localStore.getOfflineLeaseId() ?? undefined;
      const response = await this.transport.push({
        deviceId: session.deviceId,
        orgId: session.orgId,
        ...(leaseId ? { leaseId } : {}),
        operations: pending
      });

      for (const result of response.results) {
        this.persistConflictIfAny(result);
        this.localStore.applyOperationOutcome({
          opId: result.opId,
          state: result.status,
          serverRevision: result.serverRevision,
          resolvedContent: result.resolvedContent,
          rejectionReason: result.rejectionReason,
          requiresQuarantine: result.requiresQuarantine
        });
      }

      return response;
    } catch (err) {
      const classified = classifyPushTransportFailure(err);
      for (const opId of opIds) {
        this.localStore.applyOperationOutcome({
          opId,
          state: classified.state,
          rejectionReason: classified.reason,
          requiresQuarantine: classified.requiresQuarantine
        });
      }
      throw err;
    }
  }

  async pullAndApplyDeltas(): Promise<SyncPullResponse> {
    let aggregate: SyncPullResponse | null = null;
    // Drain every page; each page's entries are applied before its cursor is committed.
    for (;;) {
      const cursor = this.localStore.getCursor();
      let delta: SyncPullResponse;
      try {
        delta = await this.transport.pull(cursor);
      } catch (err) {
        if (isCursorRebootstrapError(err)) {
          const snap = await this.bootstrapAndApply();
          return {
            orgId: snap.orgId,
            cursor: cursor ?? snap.cursor,
            nextCursor: snap.cursor,
            hasMore: false,
            authorizationEpoch: snap.authorizationEpoch,
            entries: []
          };
        }
        throw err;
      }

      for (const entry of delta.entries) {
        this.localStore.applyDeltaEntry(entry);
      }

      this.localStore.setCursor(delta.nextCursor);
      aggregate = aggregate
        ? {
            ...delta,
            cursor: aggregate.cursor,
            entries: [...aggregate.entries, ...delta.entries],
            hasMore: delta.hasMore,
            nextCursor: delta.nextCursor
          }
        : delta;

      if (!delta.hasMore) {
        break;
      }
    }

    if (!aggregate) {
      throw new Error('Sync pull returned no response');
    }
    return aggregate;
  }

  /**
   * Authorised full scoped rebootstrap that preserves local pending operations.
   */
  async bootstrapAndApply(): Promise<SyncBootstrapResponse> {
    const bootstrap = await this.transport.bootstrap();
    this.localStore.applyBootstrapSnapshot(bootstrap);
    return bootstrap;
  }

  async syncNow(): Promise<{
    push: SyncPushResponse | null;
    pull: SyncPullResponse;
  }> {
    const push = await this.syncPendingOperations();
    const pull = await this.pullAndApplyDeltas();
    return { push, pull };
  }

  private persistConflictIfAny(result: SyncOperationResult): void {
    if (result.status !== 'conflict' || !result.conflict) return;
    const envelope = this.localStore.getOperationEnvelope(result.opId);
    this.localStore.recordConflictResult(
      result.opId,
      result.conflict,
      envelope ? (envelope.payload as Record<string, unknown>) : undefined
    );
  }
}
