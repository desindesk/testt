import fs from 'node:fs/promises';
import { z } from 'zod';
import type { WindowsAccessKeeper } from '../storage/windows-access';
import {
  AuthorizeCloudProviderInputSchema,
  CancelFileActionInputSchema,
  ChooseProjectFolderInputSchema,
  ConnectCloudSourceInputSchema,
  AddSourceToProjectInputSchema,
  ConnectCloudFolderInputSchema,
  ConnectSourceInputSchema,
  ListCloudFoldersInputSchema,
  SignInToCloudInputSchema,
  ForgetLastSeenInputSchema,
  ReadLastSeenInputSchema,
  SaveLastSeenInputSchema,
  ConnectStorageInputSchema,
  CreateProjectInFolderInputSchema,
  DESKTOP_IPC_CHANNELS,
  DesktopIpcChannel,
  DiscardSourceMetadataInputSchema,
  DisconnectSourceInputSchema,
  ExecuteFileActionInputSchema,
  GetPhysicalOpStateInputSchema,
  GetSourceStatusInputSchema,
  ListSourceConnectionsInputSchema,
  ListSourceEntriesInputSchema,
  LocateSourceInputSchema,
  MultiFileSelectionTicketResult,
  ObserveSourceInputSchema,
  OpenProjectLocationInputSchema,
  OpenVerifiedSourceInputSchema,
  PrepareFileActionInputSchema,
  QuarantineOpInputSchema,
  ReconnectSourceInputSchema,
  ForgetSourceInputSchema,
  RemoveInclusionInputSchema,
  RevokeCloudProviderInputSchema,
  SaveLocalDraftAndEnqueueInputSchema,
  SelectSourceFilesInputSchema,
  SetFileClipboardInputSchema,
  SetSourceVisibilityInputSchema,
  ShowInFolderInputSchema,
  SourceSelectionTicket,
  ProveDesktopIdentityInputSchema,
  StartDesktopAuthInputSchema,
  StorageLocationInputSchema,
  UpdateSourceMetadataInputSchema
} from '@cwos/desktop-contracts';
import { DomainError } from '@cwos/domain';
import { DesktopAuthService } from '../auth/desktop-auth-service';
import { LocalSqliteStore } from '../local-data/sqlite-store';
import { FileOperationsBroker } from '../operations/file-operations-broker';
import { SourceCapabilityRegistry } from '../source-registry/capability-registry';
import { ProjectStorage } from '../storage/project-storage';
import { DesktopSyncClient } from '../sync/desktop-sync-client';

export interface IpcCallerContext {
  senderOriginUrl: string;
}

const ContextIdSchema = z.object({
  contextId: z.string().uuid()
});

/** Before any of these the app makes sure that it knows which folders are closed to this person now. */
const TOUCHES_FILES: ReadonlySet<string> = new Set([
  DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES, DESKTOP_IPC_CHANNELS.OPEN_VERIFIED_SOURCE, DESKTOP_IPC_CHANNELS.PREVIEW_SOURCE, DESKTOP_IPC_CHANNELS.READ_SOURCE_FOR_ATTACHMENT,
  DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION, DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION, DESKTOP_IPC_CHANNELS.SHOW_IN_FOLDER, DESKTOP_IPC_CHANNELS.ADD_SOURCE_TO_PROJECT
]);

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
      promptFilesSelection?: (contextId: string) => Promise<{ cancelled: boolean; filePaths?: string[] }>;
      openPathWithOs: (verifiedPath: string) => Promise<{ opened: boolean; reason?: string }>;
      /** Where copies for reading are kept until the app starts again. */
      readingFolder?: () => string;
      /** The picture the system shows for a file, when a program on this computer can make one. */
      thumbnailOf?: (verifiedPath: string) => Promise<string | null>;
      /** The page of a cloud file at its provider. */
      openWebPage?: (url: string) => Promise<{ opened: boolean; reason?: string }>;
      showItemInFolder?: (verifiedPath: string) => Promise<{ shown: boolean; reason?: string }>;
      /** Reads and consumes a pending `.cwos` file opened via OS file association (§14.4). */
      consumePendingCwosPackage?: () => Promise<{ fileName: string; packageBase64: string } | null>;
    },
    private readonly authService?: DesktopAuthService,
    private readonly syncClient?: DesktopSyncClient,
    private readonly projectStorage?: ProjectStorage,
    private readonly afterSync?: () => Promise<void> | void,
    /** Asks the server which folders are closed to this person, when the last answer is old. Without a connection the last answer stays. */
    private readonly refreshFolderAccess?: () => Promise<void>,
    private readonly windowsAccess?: WindowsAccessKeeper
  ) {
    this.registerAllowlistedHandlers();
  }

  getAllowedChannels(): readonly DesktopIpcChannel[] {
    return Object.values(DESKTOP_IPC_CHANNELS);
  }

  private registerAllowlistedHandlers(): void {
    this.handlers.set(DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FOLDER, async (_caller, raw) => {
      const input = ContextIdSchema.extend({ locationId: z.string().min(1).max(80).optional() }).parse(raw);
      if (input.locationId && !this.projectStorage) throw new DomainError('PRECONDITION_FAILED', 'Desktop storage is not configured');
      const inside = input.locationId ? await this.projectStorage!.pickInside(input.locationId) : null;
      const picked = input.locationId ? { cancelled: !inside, folderPath: inside ?? undefined } : await this.osPlatformActions.promptFolderSelection(input.contextId);
      if (picked.cancelled || !picked.folderPath) {
        return {
          selectionToken: '00000000-0000-4000-8000-000000000000',
          label: '',
          selectionKind: 'folder',
          providerKind: 'local_fs',
          cancelled: true
        } satisfies SourceSelectionTicket;
      }
      const ticket = this.sourceRegistry.issueSelectionTicket(
        input.contextId,
        picked.folderPath,
        'folder'
      );
      return {
        selectionToken: ticket.selectionToken,
        label: ticket.resolvedPath.split(/[\\/]/).filter(Boolean).pop() ?? 'Selected Folder',
        resolvedPath: ticket.resolvedPath,
        selectionKind: 'folder',
        providerKind: ticket.providerKind,
        cancelled: false
      } satisfies SourceSelectionTicket;
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.SELECT_SOURCE_FILES, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = SelectSourceFilesInputSchema.parse(raw);
      if (!this.osPlatformActions.promptFilesSelection) {
        return { tickets: [], cancelled: true } satisfies MultiFileSelectionTicketResult;
      }
      const picked = await this.osPlatformActions.promptFilesSelection(input.contextId);
      if (picked.cancelled || !picked.filePaths || picked.filePaths.length === 0) {
        return { tickets: [], cancelled: true } satisfies MultiFileSelectionTicketResult;
      }
      const issued = this.sourceRegistry.issueMultiSelectionTickets(
        input.contextId,
        picked.filePaths
      );
      return {
        cancelled: false,
        tickets: issued.map((t) => ({
          selectionToken: t.selectionToken,
          label: t.resolvedPath.split(/[\\/]/).filter(Boolean).pop() ?? 'Selected File',
          selectionKind: 'files',
          providerKind: t.providerKind,
          cancelled: false
        }))
      } satisfies MultiFileSelectionTicketResult;
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.CONNECT_SOURCE, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = ConnectSourceInputSchema.parse(raw);
      this.operationsBroker.authorizeConnectSource(input.contextId, input.sectionScope);
      const conn = await this.sourceRegistry.connectFromSelectionToken(input);
      void this.afterSync?.();
      return { connectionId: conn.connectionId, inclusionId: conn.rootInclusionId, already: conn.already };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.ADD_SOURCE_TO_PROJECT, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = AddSourceToProjectInputSchema.parse(raw);
      const source = this.sourceRegistry.getSource(input.inclusionId);
      if (source.contextId !== input.contextId || source.isDisconnected || !['personal_workspace', 'work_space'].includes(source.sectionScope)) {
        throw new DomainError('FORBIDDEN', 'This item cannot be added to a Project');
      }
      // Passing a file on needs the right to change it where it comes from. The Project decides who may add to it.
      const access = this.operationsBroker.resolveSourceAccess(this.sourceRegistry.resolveVerifiedSourcePath(source.physicalIdentityId, source.contextId));
      if (access !== 'edit' && access !== 'full') throw new DomainError('FORBIDDEN', 'You can open this item, but you cannot add it to other Projects.');
      try {
        this.operationsBroker.authorizeConnectSource(input.projectId, 'work_space');
      } catch {
        throw new DomainError('FORBIDDEN', 'You do not have permission to add files here.');
      }
      if (source.contextId === input.projectId) return { status: 'already', connectionId: source.connectionId, inclusionId: source.inclusionId };
      const made = await this.sourceRegistry.linkIntoProject(source, input.projectId);
      void this.afterSync?.();
      return { status: made.already ? 'already' : 'added', connectionId: made.connectionId, inclusionId: made.rootInclusionId };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.AUTHORIZE_CLOUD_PROVIDER, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = AuthorizeCloudProviderInputSchema.parse(raw);
      this.localStore.saveCloudProviderToken({
        connectionId: input.connectionId,
        providerKind: input.providerKind,
        providerAccountRef: input.providerAccountRef,
        accessToken: input.accessToken,
        refreshToken: input.refreshToken,
        scope: input.scope,
        expiresAt: input.expiresAt ?? null
      });
      return { authorized: true, connectionId: input.connectionId };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.CONNECT_CLOUD_SOURCE, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = ConnectCloudSourceInputSchema.parse(raw);
      this.operationsBroker.authorizeConnectSource(input.contextId, input.sectionScope);
      const conn = await this.sourceRegistry.connectCloudSource(input);
      return { connectionId: conn.connectionId, inclusionId: conn.rootInclusionId };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.REVOKE_CLOUD_PROVIDER, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = RevokeCloudProviderInputSchema.parse(raw);
      this.localStore.deleteCloudProviderToken(input.connectionId);
      try {
        await this.sourceRegistry.observeConnection(input.connectionId);
      } catch {
        // Connection may not be active yet in memory
      }
      return { revoked: true, connectionId: input.connectionId };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.DISCONNECT_SOURCE, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = DisconnectSourceInputSchema.parse(raw);
      const conn = this.sourceRegistry.getConnection(input.connectionId);
      this.operationsBroker.authorizeConnectSource(conn.contextId, conn.sectionScope);
      return this.sourceRegistry.disconnectConnection(input.connectionId, input.confirmDisconnect);
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.RECONNECT_SOURCE, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = ReconnectSourceInputSchema.parse(raw);
      const conn = this.sourceRegistry.getConnection(input.connectionId);
      this.operationsBroker.authorizeConnectSource(conn.contextId, conn.sectionScope);
      return this.sourceRegistry.reconnectConnection(input.connectionId, input.selectionToken);
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.FORGET_SOURCE, async (_caller, raw) => {
      const input = ForgetSourceInputSchema.parse(raw);
      const conn = this.sourceRegistry.getConnection(input.connectionId);
      this.operationsBroker.authorizeForgetSource(conn.contextId, conn.sectionScope);
      const { inclusionIds } = this.projectStorage ? this.projectStorage.forgetSource(input.connectionId) : this.sourceRegistry.forgetSource(input.connectionId);
      for (const id of inclusionIds) this.localStore.deleteSectionSourceMetadata(id);
      await this.afterSync?.();
      return { forgotten: true };
    });

    /** Taking an entry out and bringing it back need the same right. */
    const changeable = (raw: unknown): [string, string] => {
      const input = RemoveInclusionInputSchema.parse(raw);
      const inc = this.sourceRegistry.getInclusion(input.inclusionId);
      if (inc.contextId !== input.contextId) {
        throw new DomainError('FORBIDDEN', 'This file is not in this Project.');
      }
      const access = this.localStore.resolveEffectiveProjectAccess(inc.contextId, inc.sectionScope);
      if (access !== 'edit' && access !== 'full') {
        throw new DomainError('FORBIDDEN', 'You can look at this Project, but you cannot remove files from it. Edit access is needed.');
      }
      return [input.inclusionId, input.contextId];
    };

    this.handlers.set(DESKTOP_IPC_CHANNELS.REMOVE_INCLUSION, async (_caller, raw) => {
      this.localStore.getActiveSession();
      return this.sourceRegistry.removeInclusion(...changeable(raw));
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.RESTORE_INCLUSION, async (_caller, raw) => {
      this.localStore.getActiveSession();
      return this.sourceRegistry.restoreInclusion(...changeable(raw));
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.READ_LAST_SEEN, async (_caller, raw) => this.localStore.readLastSeen(ReadLastSeenInputSchema.parse(raw).url));
    this.handlers.set(DESKTOP_IPC_CHANNELS.SAVE_LAST_SEEN, async (_caller, raw) => {
      const { url, body } = SaveLastSeenInputSchema.parse(raw);
      this.localStore.saveLastSeen(url, body);
      return { saved: true };
    });
    this.handlers.set(DESKTOP_IPC_CHANNELS.LIST_LAST_SEEN, async () => ({ urls: this.localStore.listLastSeen() }));
    this.handlers.set(DESKTOP_IPC_CHANNELS.FORGET_LAST_SEEN, async (_caller, raw) => ({ forgotten: this.localStore.forgetLastSeen(ForgetLastSeenInputSchema.parse(raw).urls) }));

    this.handlers.set(DESKTOP_IPC_CHANNELS.GET_WINDOWS_ACCESS, async () => {
      const { accountId } = this.localStore.getActiveSession();
      const kept = (await this.windowsAccess?.list(accountId)) ?? [];
      // Kept by the id of the server, and shown by the ids that the lists of this computer use.
      const folders = kept.flatMap((one) => this.sourceRegistry.idsHere(one.connectionId).map((connectionId) => ({ ...one, connectionId })));
      return { supported: Boolean(this.windowsAccess), folders };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.SET_WINDOWS_ACCESS, async (_caller, raw) => {
      const { accountId } = this.localStore.getActiveSession();
      const input = z.object({ connectionId: z.string().uuid(), on: z.boolean() }).parse(raw);
      if (!this.windowsAccess) throw new DomainError('PRECONDITION_FAILED', 'This works for folders on Windows only.');
      const connection = this.sourceRegistry.getConnection(input.connectionId);
      if (connection.sectionScope === 'personal_workspace' || !connection.isFolderRoot || !['local_fs', 'nas_smb'].includes(connection.providerKind)) throw new DomainError('PRECONDITION_FAILED', 'This works for a folder of a Project or of the Library.');
      if (this.localStore.resolveEffectiveProjectAccess(connection.contextId, connection.sectionScope) !== 'full') throw new DomainError('FORBIDDEN', 'You need Full Access in this Project to do this.');
      const serverId = this.sourceRegistry.serverIdOf(input.connectionId);
      if (!serverId) throw new DomainError('PRECONDITION_FAILED', 'The server does not know this folder yet. Try again in a minute.');
      if (input.on) await this.windowsAccess.turnOn(accountId, serverId, connection.rootPath);
      else await this.windowsAccess.turnOff(serverId);
      return { on: input.on };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.SHARE_SOURCES, async () => {
      this.localStore.getActiveSession();
      await this.afterSync?.();
      return { shared: Boolean(this.afterSync) };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.SET_SOURCE_VISIBILITY, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = SetSourceVisibilityInputSchema.parse(raw);
      const inc = this.sourceRegistry.getInclusion(input.inclusionId);
      if (inc.contextId !== input.contextId) {
        throw new DomainError('FORBIDDEN', 'This file is not in this Project.');
      }
      const access = this.localStore.resolveEffectiveProjectAccess(inc.contextId, inc.sectionScope);
      if (access !== 'edit' && access !== 'full') {
        throw new DomainError('FORBIDDEN', 'You can look at this Project, but you cannot hide its files. Edit access is needed.');
      }
      return this.sourceRegistry.setInclusionVisibility(
        input.inclusionId,
        input.contextId,
        input.hiddenFromSection
      );
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.LOCATE_SOURCE, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = LocateSourceInputSchema.parse(raw);
      const resolved = this.sourceRegistry.resolveVerifiedSourcePath(input.sourceIdentityId);
      const access = this.localStore.resolveEffectiveProjectAccess(
        resolved.connection.contextId,
        resolved.connection.sectionScope
      );
      if (access !== 'edit' && access !== 'full') {
        throw new DomainError('FORBIDDEN', 'You can look at this Project, but you cannot change its files. Edit access is needed.');
      }
      return this.sourceRegistry.locateSource(input);
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.LIST_SOURCE_ENTRIES, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = ListSourceEntriesInputSchema.parse(raw);
      const access = this.localStore.resolveEffectiveProjectAccess(
        input.contextId,
        input.sectionScope
      );
      if (access === 'none') {
        throw new DomainError('FORBIDDEN', 'You do not have access to these files.');
      }
      return this.sourceRegistry.listSectionEntries(input);
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.LIST_SOURCE_CONNECTIONS, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = ListSourceConnectionsInputSchema.parse(raw);
      const access = this.localStore.resolveEffectiveProjectAccess(
        input.contextId,
        input.sectionScope
      );
      if (access === 'none') {
        throw new DomainError('FORBIDDEN', 'No Project access for requested source connections');
      }
      return { connections: this.sourceRegistry.listConnections(input) };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.UPDATE_SOURCE_METADATA, async (_caller, raw) => {
      const session = this.localStore.getActiveSession();
      if (session.orgLifecycle !== 'active') {
        throw new DomainError('RESTRICTED_READ_ONLY', 'This Organisation is read-only, so file details cannot be changed.');
      }
      const input = UpdateSourceMetadataInputSchema.parse(raw);
      const inc = this.sourceRegistry.getInclusion(input.inclusionId);
      if (inc.sectionScope === 'project_documents') {
        throw new DomainError(
          'FORBIDDEN',
          'Project Documents does not support user-maintained metadata'
        );
      }
      if (
        (inc.sectionScope === 'organisation_library' || inc.sectionScope === 'project_library') &&
        inc.isFolderRoot &&
        typeof input.description === 'string' &&
        input.description.trim().length > 0
      ) {
        throw new DomainError(
          'VALIDATION_ERROR',
          'Library descriptions are file-only; folders cannot have descriptions'
        );
      }
      if (inc.contextId !== input.contextId) {
        throw new DomainError('FORBIDDEN', 'This file is not in this Project.');
      }
      const access = this.localStore.resolveEffectiveProjectAccess(inc.contextId, inc.sectionScope);
      if (access !== 'edit' && access !== 'full') {
        throw new DomainError('FORBIDDEN', 'You can look at this Project, but you cannot change file details. Edit access is needed.');
      }
      const updated = this.sourceRegistry.setSectionMetadata(input.inclusionId, input.contextId, {
        description: input.description,
        stage: input.stage,
        progress: input.progress,
        referenceNumber: input.referenceNumber,
        expectedRevision: input.expectedRevision,
        baseFieldRevisions: input.baseFieldRevisions,
        serverFieldRevisions: input.serverFieldRevisions
      });
      this.localStore.saveSectionSourceMetadata({
        inclusionId: input.inclusionId,
        projectId: input.contextId,
        sectionScope: inc.sectionScope,
        metadata: {
          description: updated.description,
          stage: updated.stage,
          progress: updated.progress,
          referenceNumber: updated.referenceNumber,
          rowRevision: updated.rowRevision,
          fieldRevisions: updated.fieldRevisions
        },
        isDisconnected: inc.isDisconnected
      });
      return {
        inclusionId: input.inclusionId,
        updated: true,
        rowRevision: updated.rowRevision,
        fieldRevisions: updated.fieldRevisions
      };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.SHOW_IN_FOLDER, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = ShowInFolderInputSchema.parse(raw);
      const verifiedPath = await this.operationsBroker.authorizeAndVerifyOpen({
        sourceIdentityId: input.sourceIdentityId,
        contextId: input.contextId
      });
      if (!this.osPlatformActions.showItemInFolder) {
        return { shown: false, reason: 'Show in Folder handler unavailable' };
      }
      return this.osPlatformActions.showItemInFolder(verifiedPath);
    });

    /**
     * Opens the canonical registered folder for a Project in Windows Explorer / macOS Finder (§10).
     * Never accepts arbitrary renderer-supplied filesystem paths; resolves only the registered root after access & existence checks.
     */
    this.handlers.set(DESKTOP_IPC_CHANNELS.OPEN_PROJECT_LOCATION, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = OpenProjectLocationInputSchema.parse(raw);
      const access = this.localStore.resolveEffectiveProjectAccess(input.projectId, 'work_space');
      if (access === 'none') {
        throw new DomainError('FORBIDDEN', 'You do not have permission to open this Project location.');
      }
      const conns = this.sourceRegistry.listConnections({ contextId: input.projectId, sectionScope: 'work_space' });
      const rootConn = conns.find((c) => c.isFolderRoot && c.state !== 'disconnected') ?? conns[0];
      if (!rootConn) {
        return { opened: false, reason: 'No registered storage folder is mapped for this Project on this computer.' };
      }
      if (rootConn.state === 'disconnected') {
        return { opened: false, reason: 'This Project storage folder is disconnected. Reconnect it in Project Settings.' };
      }
      if (rootConn.state === 'reauth_required') {
        return { opened: false, reason: 'Sign in again to your storage provider to open this location.' };
      }
      const fullConn = this.sourceRegistry.getConnection(rootConn.connectionId);
      const targetPath = fullConn.rootPath;
      if (!targetPath) {
        return { opened: false, reason: 'This Project storage location is unavailable on this computer.' };
      }
      if (fullConn.providerKind === 'local_fs' || fullConn.providerKind === 'nas_smb') {
        const stat = await fs.stat(targetPath).catch(() => null);
        if (!stat || !stat.isDirectory()) {
          return {
            opened: false,
            path: targetPath,
            reason: fullConn.providerKind === 'nas_smb'
              ? 'Network storage (NAS) is currently unavailable or the folder was moved.'
              : 'The original Project folder is missing or was moved.'
          };
        }
        const res = await this.osPlatformActions.openPathWithOs(targetPath);
        return { opened: res.opened, path: targetPath, reason: res.reason };
      }
      const stat = await fs.stat(targetPath).catch(() => null);
      if (stat && stat.isDirectory()) {
        const res = await this.osPlatformActions.openPathWithOs(targetPath);
        return { opened: res.opened, path: targetPath, reason: res.reason };
      }
      return { opened: false, path: targetPath, reason: 'This cloud storage location is not synced locally on this computer.' };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.CONSUME_PENDING_CWOS_PACKAGE, async () => {
      if (!this.osPlatformActions.consumePendingCwosPackage) return null;
      return this.osPlatformActions.consumePendingCwosPackage();
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.DISCARD_SOURCE_METADATA, async (_caller, raw) => {
      const input = DiscardSourceMetadataInputSchema.parse(raw);
      this.operationsBroker.authorizeDiscardPreservedMetadata(input.inclusionId, input.contextId);
      const res = this.sourceRegistry.discardPreservedMetadata(input.inclusionId, input.contextId);
      this.localStore.deleteSectionSourceMetadata(input.inclusionId);
      return res;
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.GET_SOURCE_STATUS, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = GetSourceStatusInputSchema.parse(raw);
      const conn = this.sourceRegistry.getConnection(input.connectionId);
      const access = this.localStore.resolveEffectiveProjectAccess(
        conn.contextId,
        conn.sectionScope
      );
      if (access === 'none') {
        throw new DomainError('FORBIDDEN', 'No Project access for requested source connection');
      }
      return {
        connectionId: conn.connectionId,
        state: conn.state,
        observedEntryCount: conn.entriesByIdentityId.size,
        lastCheckedAt: conn.lastCheckedAt,
        diagnosticMessage: conn.diagnosticMessage
      };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.OPEN_VERIFIED_SOURCE, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = OpenVerifiedSourceInputSchema.parse(raw);
      const verifiedPath = await this.operationsBroker.authorizeAndVerifyOpen({
        sourceIdentityId: input.sourceIdentityId,
        contextId: input.contextId
      });
      // A file of a cloud account opens on the provider's own page. This computer has no copy of it.
      const page = await this.sourceRegistry.webPageOf(input.sourceIdentityId, input.contextId);
      if (page) return this.osPlatformActions.openWebPage ? this.osPlatformActions.openWebPage(page) : { opened: false };
      const copyTo = this.osPlatformActions.readingFolder?.();
      const copy = copyTo ? await this.operationsBroker.copyForReading(input, verifiedPath, copyTo) : null;
      const result = await this.osPlatformActions.openPathWithOs(copy ?? verifiedPath);
      return copy ? { ...result, readingCopy: true } : result;
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.PREVIEW_SOURCE, async (_caller, raw) => this.operationsBroker.readForPreview(OpenVerifiedSourceInputSchema.parse(raw), this.osPlatformActions.thumbnailOf));

    this.handlers.set(DESKTOP_IPC_CHANNELS.READ_SOURCE_FOR_ATTACHMENT, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = OpenVerifiedSourceInputSchema.parse(raw);
      return this.operationsBroker.readForAttachment({ sourceIdentityId: input.sourceIdentityId, contextId: input.contextId });
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.OBSERVE_SOURCE, async (_caller, raw) => {
      this.localStore.getActiveSession();
      const input = ObserveSourceInputSchema.parse(raw);
      const conn = this.sourceRegistry.getConnection(input.connectionId);
      const access = this.localStore.resolveEffectiveProjectAccess(
        conn.contextId,
        conn.sectionScope
      );
      if (access === 'none') {
        throw new DomainError('FORBIDDEN', 'No Project access for requested source connection');
      }
      const res = await this.sourceRegistry.observeConnection(input.connectionId);
      return {
        jobId: input.connectionId,
        entryCount: res.entryCount,
        ambiguousCount: res.ambiguousCount
      };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.PREPARE_FILE_ACTION, async (_caller, raw) => {
      const input = PrepareFileActionInputSchema.parse(raw);
      return this.operationsBroker.prepareAction(input);
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.EXECUTE_FILE_ACTION, async (_caller, raw) => {
      const input = ExecuteFileActionInputSchema.parse(raw);
      return this.operationsBroker.executePreparedAction(input.preparedActionId, input.confirmationId);
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.CANCEL_FILE_ACTION, async (_caller, raw) => {
      const input = CancelFileActionInputSchema.parse(raw);
      return this.operationsBroker.cancelPreparedAction(input.preparedActionId);
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.GET_PHYSICAL_OP_STATE, async (_caller, raw) => {
      const input = GetPhysicalOpStateInputSchema.parse(raw);
      return this.operationsBroker.getPhysicalOperationState(input.preparedActionId);
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.SET_FILE_CLIPBOARD, async (_caller, raw) => {
      const input = SetFileClipboardInputSchema.parse(raw);
      const intent = this.operationsBroker.setClipboardIntent(input);
      return { set: true, intent: intent.intent };
    });

    this.handlers.set(DESKTOP_IPC_CHANNELS.CLEAR_FILE_CLIPBOARD, async () => {
      this.operationsBroker.clearClipboardIntent();
      return { cleared: true };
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
      void this.afterSync?.();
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

    const storage = () => {
      if (!this.projectStorage) throw new DomainError('PRECONDITION_FAILED', 'Desktop storage is not configured');
      return this.projectStorage;
    };
    this.handlers.set(DESKTOP_IPC_CHANNELS.GET_STORAGE_OVERVIEW, async () => storage().overview());
    this.handlers.set(DESKTOP_IPC_CHANNELS.CHOOSE_PROJECT_FOLDER, async (_caller, raw) =>
      storage().chooseFolder(ChooseProjectFolderInputSchema.parse(raw)));
    this.handlers.set(DESKTOP_IPC_CHANNELS.CONNECT_STORAGE, async (_caller, raw) =>
      storage().connect(ConnectStorageInputSchema.parse(raw).provider));
    this.handlers.set(DESKTOP_IPC_CHANNELS.SIGN_IN_TO_CLOUD, async (_caller, raw) => storage().signInToCloud(SignInToCloudInputSchema.parse(raw).provider));
    this.handlers.set(DESKTOP_IPC_CHANNELS.LIST_CLOUD_FOLDERS, async (_caller, raw) => {
      const { locationId, folderId } = ListCloudFoldersInputSchema.parse(raw);
      return { folders: await storage().cloudFolders(locationId, folderId) };
    });
    this.handlers.set(DESKTOP_IPC_CHANNELS.CONNECT_CLOUD_FOLDER, async (_caller, raw) => {
      const input = ConnectCloudFolderInputSchema.parse(raw);
      this.operationsBroker.authorizeConnectSource(input.contextId, input.sectionScope);
      const made = await storage().connectCloudFolder(input);
      void this.afterSync?.();
      return made;
    });
    this.handlers.set(DESKTOP_IPC_CHANNELS.RECHECK_STORAGE, async (_caller, raw) =>
      storage().recheck(StorageLocationInputSchema.parse(raw).locationId));
    this.handlers.set(DESKTOP_IPC_CHANNELS.DISCONNECT_STORAGE, async (_caller, raw) =>
      storage().disconnect(StorageLocationInputSchema.parse(raw).locationId));
    this.handlers.set(DESKTOP_IPC_CHANNELS.CREATE_PROJECT_IN_FOLDER, async (_caller, raw) =>
      storage().createProject(CreateProjectInFolderInputSchema.parse(raw)));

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

    this.handlers.set(DESKTOP_IPC_CHANNELS.PROVE_DESKTOP_IDENTITY, async (_caller, raw) => {
      if (!this.authService) {
        throw new DomainError('PRECONDITION_FAILED', 'Desktop authentication service not configured');
      }
      return this.authService.proveIdentity(ProveDesktopIdentityInputSchema.parse(raw));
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
    try {
      if (TOUCHES_FILES.has(channel)) await this.refreshFolderAccess?.();
      return await handler(caller, payload);
    } catch (cause) {
      // The list of what does not fit a schema is for the log, not for a person.
      if (!(cause instanceof z.ZodError)) throw cause;
      console.error(`Refused ${channel}`, cause.issues.map((issue) => `${issue.path.join('.')}: ${issue.code}`));
      throw new DomainError('VALIDATION_ERROR', 'The app could not read this request. Restart it and try again.');
    }
  }
}
