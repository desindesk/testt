import { z } from 'zod';
import {
  ConnectSourceInputSchema,
  DESKTOP_IPC_CHANNELS,
  DesktopIpcChannel,
  ExecuteFileActionInputSchema,
  GetSourceStatusInputSchema,
  ObserveSourceInputSchema,
  OpenVerifiedSourceInputSchema,
  PrepareFileActionInputSchema,
  QuarantineOpInputSchema,
  SaveLocalDraftAndEnqueueInputSchema,
  SourceSelectionTicket,
  StartDesktopAuthInputSchema
} from '@cwos/desktop-contracts';
import { DomainError } from '@cwos/domain';
import { DesktopAuthService } from '../auth/desktop-auth-service';
import { LocalSqliteStore } from '../local-data/sqlite-store';
import { FileOperationsBroker } from '../operations/file-operations-broker';
import { SourceCapabilityRegistry } from '../source-registry/capability-registry';
import { DesktopSyncClient } from '../sync/desktop-sync-client';

export interface IpcCallerContext {
  senderOriginUrl: string;
}

const ContextIdSchema = z.object({
  contextId: z.string().uuid()
});

export function validateIpcSenderOrigin(senderUrl: string, allowedOrigins: readonly string[]): void {
  if (!senderUrl) {
    throw new DomainError('FORBIDDEN', 'Missing IPC sender origin');
  }
  const allowed = allowedOrigins.some((prefix) => senderUrl.startsWith(prefix));
  if (!allowed) {
    throw new DomainError('FORBIDDEN', `Untrusted renderer origin blocked from IPC: ${senderUrl}`);
  }
}

export class DesktopIpcBroker {
  private readonly handlers = new Map<
    string,
    (caller: IpcCallerContext, payload: unknown) => Promise<unknown>
  >();

  constructor(
    private readonly allowedOrigins: readonly string[],
    private readonly localStore: LocalSqliteStore,
    private readonly sourceRegistry: SourceCapabilityRegistry,
    private readonly operationsBroker: FileOperationsBroker,
    private readonly osPlatformActions: {
      promptFolderSelection: (contextId: string) => Promise<{ cancelled: boolean; folderPath?: string }>;
      openPathWithOs: (verifiedPath: string) => Promise<{ opened: boolean; reason?: string }>;
    },
    private readonly authService?: DesktopAuthService,
    private readonly syncClient?: DesktopSyncClient
  ) {
    this.registerAllowlistedHandlers();
  }

  getAllowedChannels(): readonly DesktopIpcChannel[] {
    return Object.values(DESKTOP_IPC_CHANNELS);
  }

  private registerAllowlistedHandlers(): void {
    this.handlers.set(DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = ContextIdSchema.parse(raw);
      const picked = await this.osPlatformActions.promptFolderSelection(input.contextId);
      if (picked.cancelled || !picked.folderPath) {
        return {
          selectionToken: '00000000-0000-4000-8000-000000000000',
          label: '',
          providerKind: 'local_fs',
          cancelled: true
        } satisfies SourceSelectionTicket;
      }
      const ticket = this.sourceRegistry.issueSelectionTicket(input.contextId, picked.folderPath);
      return {
        selectionToken: ticket.selectionToken,
        label: ticket.resolvedPath.split(/[\\/]/).filter(Boolean).pop() ?? 'Selected Folder',
        providerKind: ticket.providerKind,
        cancelled: false
      } satisfies SourceSelectionTicket;
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.CONNECT_SOURCE, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = ConnectSourceInputSchema.parse(raw);
      this.operationsBroker.authorizeConnectSource(input.contextId, input.sectionScope);
      const conn = await this.sourceRegistry.connectFromSelectionToken(input);
      return { connectionId: conn.connectionId };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.GET_SOURCE_STATUS, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = GetSourceStatusInputSchema.parse(raw);
      const conn = this.sourceRegistry.getConnection(input.connectionId);
      return {
        connectionId: conn.connectionId,
        state: conn.state,
        observedEntryCount: conn.entriesByIdentityId.size,
        lastCheckedAt: conn.lastCheckedAt
      };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.OPEN_VERIFIED_SOURCE, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = OpenVerifiedSourceInputSchema.parse(raw);
      const verifiedPath = await this.operationsBroker.authorizeAndVerifyOpen({
        sourceIdentityId: input.sourceIdentityId,
        contextId: input.contextId
      });
      return this.osPlatformActions.openPathWithOs(verifiedPath);
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.OBSERVE_SOURCE, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = ObserveSourceInputSchema.parse(raw);
      const res = await this.sourceRegistry.observeConnection(input.connectionId);
      return { jobId: input.connectionId, entryCount: res.entryCount, ambiguousCount: 0 };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION, async (_caller, raw) => {
      const input = PrepareFileActionInputSchema.parse(raw);
      return this.operationsBroker.prepareAction(input);
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION, async (_caller, raw) => {
      const input = ExecuteFileActionInputSchema.parse(raw);
      return this.operationsBroker.executePreparedAction(input.preparedActionId, input.confirmationId);
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.GET_LOCAL_SYNC_STATUS, async () => {
      return this.localStore.getSyncStatusSummary();
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.GET_OFFLINE_LEASE_STATE, async () => {
      const { status, lease } = this.localStore.evaluateCurrentOfflineLease();
      return {
        valid: status.valid,
        reason: status.valid ? 'valid' : status.reason,
        expiresAt: lease?.expiresAt ?? null,
        entitlementExpiresAt: lease?.entitlementExpiresAt ?? null,
        locked: this.localStore.isLocked()
      };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.SAVE_LOCAL_DRAFT_AND_ENQUEUE, async (_caller, raw) => {
      const input = SaveLocalDraftAndEnqueueInputSchema.parse(raw);
      return this.localStore.saveDraftAndEnqueueOp(input);
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.LIST_LOCAL_RECORDS, async () => {
      return this.localStore.listRecords();
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.LOCK_LOCAL_SESSION, async () => {
      this.localStore.lockSession();
      return { locked: true };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.GET_QUARANTINED_SUMMARY, async () => {
      return this.localStore.getQuarantinedWorkSummary();
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.RETRY_QUARANTINED_OP, async (_caller, raw) => {
      const input = QuarantineOpInputSchema.parse(raw);
      return this.localStore.retryQuarantinedOpIfPermitted(input.opId);
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.DISCARD_QUARANTINED_OP, async (_caller, raw) => {
      const input = QuarantineOpInputSchema.parse(raw);
      return this.localStore.discardQuarantinedOp(input.opId);
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.LIST_LOCAL_CONFLICTS, async () => {
      return this.localStore.listLocalConflicts();
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.LIST_LOCAL_HIERARCHY, async () => {
      return this.localStore.listLocalHierarchy();
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.LIST_LOCAL_BOARDS_AND_PINS, async () => {
      return this.localStore.listLocalBoardsAndPins();
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.RUN_SYNC_NOW, async () => {
      if (!this.syncClient) {
        throw new DomainError('PRECONDITION_FAILED', 'Desktop sync client not configured');
      }
      const { push, pull } = await this.syncClient.syncNow();
      const summary = this.localStore.getSyncStatusSummary();
      return {
        pushedCount: push?.results.length ?? 0,
        acceptedCount: push?.results.filter((result) => result.status === 'server_accepted').length ?? 0,
        conflictCount: push?.results.filter((result) => result.status === 'conflict').length ?? 0,
        pulledCount: pull.entries.length,
        pendingCount: summary.pendingCount,
        nextCursor: pull.nextCursor,
        serverTime: push?.serverTime ?? null
      };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.START_DESKTOP_AUTH, async (_caller, raw) => {
      if (!this.authService) {
        throw new DomainError('PRECONDITION_FAILED', 'Desktop authentication service not configured');
      }
      const input = StartDesktopAuthInputSchema.parse(raw);
      return this.authService.startAuth(input);
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.CANCEL_DESKTOP_AUTH, async () => {
      if (!this.authService) {
        throw new DomainError('PRECONDITION_FAILED', 'Desktop authentication service not configured');
      }
      return this.authService.cancelAuth();
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.GET_DESKTOP_AUTH_STATE, async () => {
      if (!this.authService) {
        return {
          status: 'idle',
          authenticated: false,
          accountId: null,
          canonicalEmail: null,
          emailVerified: false,
          expiresAt: null,
          pendingDeepLinkPath: null,
          pendingInviteToken: null,
          errorMessage: null
        };
      }
      return this.authService.getSanitizedAuthState();
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.SIGN_OUT_DESKTOP, async () => {
      if (!this.authService) {
        this.localStore.lockSession();
        return { signedOut: true, locked: true };
      }
      return this.authService.signOut();
    });
  }

  /**
   * Fails closed for unknown channels, untrusted origins, invalid schemas, and locked sessions.
   */
  async dispatch(channel: string, caller: IpcCallerContext, payload: unknown): Promise<unknown> {
    validateIpcSenderOrigin(caller.senderOriginUrl, this.allowedOrigins);
    const handler = this.handlers.get(channel);
    if (!handler) {
      throw new DomainError('FORBIDDEN', `IPC channel '${channel}' is not on the allowlist`);
    }
    return handler(caller, payload);
  }
}
