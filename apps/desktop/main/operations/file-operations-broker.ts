import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { readDrawingPicture } from './drawing-preview';
import {
  DomainError,
  PhysicalOperationState,
  ProjectAccessLevel,
  SectionScopeKind,
  StorageProviderKind,
  canPerformPhysicalStorageAction,
  evaluateLibraryOperationPolicy,
  transitionPhysicalOpState
} from '@cwos/domain';
import {
  ExecutedFileActionResult,
  PhysicalOpStateSummary,
  PrepareFileActionInput,
  PreparedFileActionResult
} from '@cwos/desktop-contracts';
import { LocalSqliteStore } from '../local-data/sqlite-store';
import {
  CloudStorageProviderKind,
  StorageProviderAdapter,
  createStorageProviderAdapter
} from '../providers/storage-providers';
import { SourceCapabilityRegistry } from '../source-registry/capability-registry';
import { SafeFileOperationOutcome } from '../../utility/file-operations/executor';
import { UtilityWorkerCoordinator } from '../utility/utility-runner';

const ATTACHMENT_EXTENSIONS = new Set(['.pdf', '.docx', '.xlsx', '.pptx', '.txt', '.md', '.csv', '.json', '.png', '.jpg', '.jpeg', '.webp', '.gif']);
const PREVIEW_MAX_BYTES = 60 * 1024 * 1024;
const SYSTEM_PREVIEWS = new Set(['.doc', '.xls', '.ppt', '.rvt', '.skp', '.psd', '.ai', '.indd', '.heic', '.tif', '.tiff']);
const ATTACHMENT_MAX_BYTES = 25 * 1024 * 1024;

interface PendingPreparedAction {
  preparedActionId: string;
  confirmationId: string;
  actorAccountId: string;
  orgId: string;
  deviceId: string;
  activationGeneration: number;
  input: PrepareFileActionInput;
  sourceFullPath: string;
  sourceConnectionId?: string;
  sourceContextId: string;
  sourceSectionScope: SectionScopeKind;
  destinationRootPath: string;
  destinationContextId: string;
  destinationSectionScope: SectionScopeKind;
  isCrossProvider: boolean;
  requiresDestructiveConfirm: boolean;
  state: PhysicalOperationState;
  expiresAtMs: number;
  executed: boolean;
  cancelled: boolean;
}

export interface SessionClipboardIntent {
  intent: 'cut' | 'copy';
  sourceIdentityId: string;
  sourceConnectionId: string;
  sourceContextId: string;
  createdAt: string;
}

export class FileOperationsBroker {
  private readonly preparedActions = new Map<string, PendingPreparedAction>();
  private activeClipboard: SessionClipboardIntent | null = null;

  constructor(
    private readonly registry: SourceCapabilityRegistry,
    private readonly localStore: LocalSqliteStore,
    private readonly options?: {
      trashItemFn?: (targetPath: string) => Promise<void>;
      utilityWorker?: UtilityWorkerCoordinator;
      cloudAdapterFactory?: (
        connectionId: string,
        providerKind: CloudStorageProviderKind
      ) => StorageProviderAdapter;
    }
  ) {
    this.localStore.onSessionLocked(() => {
      this.clearClipboardIntent();
      for (const action of this.preparedActions.values()) {
        if (!action.executed && !action.cancelled) {
          action.cancelled = true;
          action.state = 'cancelled';
        }
      }
    });
  }

  private isCloudKind(kind: StorageProviderKind): kind is CloudStorageProviderKind {
    return kind === 'google_drive' || kind === 'onedrive' || kind === 'dropbox';
  }

  private createAdapterForConnection(
    connectionId: string,
    providerKind: StorageProviderKind
  ): StorageProviderAdapter {
    if (this.isCloudKind(providerKind)) {
      if (this.options?.cloudAdapterFactory) {
        return this.options.cloudAdapterFactory(connectionId, providerKind);
      }
      return createStorageProviderAdapter(providerKind, {
        trashItemFn: this.options?.trashItemFn,
        cloud: {
          tokenResolver: () => this.localStore.getCloudProviderToken(connectionId)?.accessToken ?? null
        }
      });
    }
    return createStorageProviderAdapter(providerKind, this.options?.trashItemFn);
  }

  private resolveAccessForScope(
    contextId: string,
    sectionScope: SectionScopeKind
  ): ProjectAccessLevel | 'none' {
    return this.localStore.resolveEffectiveProjectAccess(contextId, sectionScope);
  }

  /**
   * Access to one resolved source. A Workspace file that a Project also holds follows that Project too: without Edit there
   * it can be opened but not changed, so a personal registration never becomes a way around the Project.
   */
  resolveSourceAccess(resolved: { connection: { contextId: string; sectionScope: SectionScopeKind }; fullPath: string }): ProjectAccessLevel | 'none' {
    const access = this.resolveAccessForScope(resolved.connection.contextId, resolved.connection.sectionScope);
    if (resolved.connection.sectionScope !== 'personal_workspace' || access === 'none') return access;
    const levels = this.registry.projectsHolding(resolved.fullPath).map((place) => this.resolveAccessForScope(place.contextId, place.sectionScope));
    if (levels.some((level) => level !== 'edit' && level !== 'full')) return 'view';
    return levels.includes('edit') ? 'edit' : access;
  }

  setClipboardIntent(params: {
    intent: 'cut' | 'copy';
    sourceIdentityId: string;
    sourceConnectionId: string;
    sourceContextId: string;
  }): SessionClipboardIntent {
    this.localStore.getActiveSession();
    const resolved = this.registry.resolveVerifiedSourcePath(
      params.sourceIdentityId,
      params.sourceContextId
    );
    if (resolved.connection.connectionId !== params.sourceConnectionId) {
      throw new DomainError('FORBIDDEN', 'Clipboard source connection binding mismatch');
    }
    const access = this.resolveSourceAccess(resolved);
    if (access === 'none') {
      throw new DomainError('FORBIDDEN', 'No Project access for clipboard source');
    }
    if (params.intent === 'cut' && access === 'view') {
      throw new DomainError('FORBIDDEN', 'You can look at this file, but you cannot move it. Edit access is needed.');
    }
    if (
      params.intent === 'cut' &&
      resolved.connection.sectionScope === 'organisation_library'
    ) {
      throw new DomainError(
        'FORBIDDEN',
        'Organisation Library masters cannot be cut/moved; copy instead'
      );
    }

    const intent: SessionClipboardIntent = {
      ...params,
      createdAt: new Date().toISOString()
    };
    this.activeClipboard = intent;
    return intent;
  }

  getClipboardIntent(): SessionClipboardIntent | null {
    return this.activeClipboard;
  }

  clearClipboardIntent(): void {
    this.activeClipboard = null;
  }

  authorizeConnectSource(contextId: string, sectionScope: SectionScopeKind): void {
    const session = this.localStore.getActiveSession();
    const effectiveProjectAccess = this.resolveAccessForScope(contextId, sectionScope);
    if (sectionScope === 'organisation_library') {
      if (effectiveProjectAccess !== 'full' || session.orgLifecycle !== 'active') {
        throw new DomainError(
          'FORBIDDEN',
          'Only an Admin or Owner can add files to the Library.'
        );
      }
      return;
    }
    const decision = canPerformPhysicalStorageAction({
      effectiveProjectAccess,
      orgLifecycle: session.orgLifecycle,
      providerAuthority: { providerConnected: true, canRead: true, canWrite: true, canDelete: false },
      operation: 'create_folder'
    });
    if (!decision.allowed) {
      throw new DomainError('FORBIDDEN', decision.reason);
    }
  }

  authorizeDiscardPreservedMetadata(inclusionId: string, contextId: string): void {
    const session = this.localStore.getActiveSession();
    if (session.orgLifecycle !== 'active') {
      throw new DomainError('FORBIDDEN', 'This Organisation is read-only now, so nothing can be changed.');
    }
    const inc = this.registry.getInclusion(inclusionId);
    if (inc.contextId !== contextId) {
      throw new DomainError('FORBIDDEN', 'This file is not in this Project.');
    }
    const access = this.resolveAccessForScope(inc.contextId, inc.sectionScope);
    if (access !== 'full') {
      throw new DomainError('FORBIDDEN', 'Full access to the Project is needed to delete these details.');
    }
  }

  /** Deleting what was written about a whole folder needs the same right as for one file. */
  authorizeForgetSource(contextId: string, sectionScope: SectionScopeKind): void {
    if (this.localStore.getActiveSession().orgLifecycle !== 'active') throw new DomainError('FORBIDDEN', 'This Organisation is read-only.');
    if (this.resolveAccessForScope(contextId, sectionScope) !== 'full') throw new DomainError('FORBIDDEN', 'Full access is needed to delete these details.');
  }

  /** A file for its preview on this device. It passes the same checks as opening the file, and is sent nowhere. */
  async readForPreview(input: { sourceIdentityId: string; contextId: string }, thumbnailOf?: (verifiedPath: string) => Promise<string | null>): Promise<{ name: string; bytes?: Uint8Array; picture?: string }> {
    const verified = await this.authorizeAndVerifyOpen(input);
    const { connection, entry } = this.registry.resolveVerifiedSourcePath(input.sourceIdentityId, input.contextId);
    if (entry.isDirectory) throw new DomainError('VALIDATION_ERROR', 'Choose a file, not a folder.');
    if (this.isCloudKind(connection.providerKind)) {
      if ((entry.evidence.sizeBytes ?? 0) > PREVIEW_MAX_BYTES) throw new DomainError('VALIDATION_ERROR', 'This file is too large for a preview. Open it to see it.');
      const read = await this.createAdapterForConnection(connection.connectionId, connection.providerKind).downloadBytes!(verified);
      return { name: entry.name, bytes: new Uint8Array(read.bytes) };
    }
    const name = path.basename(verified), type = path.extname(name).toLowerCase();
    if (type === '.dwg') {
      const picture = (await readDrawingPicture(verified)) ?? (await thumbnailOf?.(verified)) ?? undefined;
      return { name, picture };
    }
    // The system knows how to draw older Office files and drawings of other programs, when their program is installed.
    if (SYSTEM_PREVIEWS.has(type)) {
      const picture = await thumbnailOf?.(verified);
      if (!picture) throw new DomainError('PRECONDITION_FAILED', 'This computer cannot show this type here. Open the file to see it.');
      return { name, picture };
    }
    if ((await fs.stat(verified)).size > PREVIEW_MAX_BYTES) throw new DomainError('VALIDATION_ERROR', 'This file is too large for a preview. Open it to see it.');
    return { name, bytes: new Uint8Array(await fs.readFile(verified)) };
  }

  /**
   * Returns the content of one file a person explicitly chose to attach to an AI question. It passes the same checks
   * as opening the file. Network storage stays metadata-only for AI unless the Organisation says otherwise (AI-DATA-01).
   */
  async readForAttachment(input: { sourceIdentityId: string; contextId: string }): Promise<{ name: string; bytes: Uint8Array }> {
    const verifiedPath = await this.authorizeAndVerifyOpen(input);
    const { connection, entry } = this.registry.resolveVerifiedSourcePath(input.sourceIdentityId, input.contextId);
    if (entry.isDirectory) throw new DomainError('VALIDATION_ERROR', 'Choose a file, not a folder.');
    if (connection.providerKind !== 'local_fs') {
      throw new DomainError('FORBIDDEN', 'Files in this storage location are not approved for AI.');
    }
    const name = path.basename(verifiedPath);
    if (!ATTACHMENT_EXTENSIONS.has(path.extname(name).toLowerCase())) throw new DomainError('VALIDATION_ERROR', `${name} cannot be read by the AI service.`);
    const { size } = await fs.stat(verifiedPath);
    if (size > ATTACHMENT_MAX_BYTES) throw new DomainError('VALIDATION_ERROR', `${name} is too large to attach.`);
    return { name, bytes: new Uint8Array(await fs.readFile(verifiedPath)) };
  }

  /** Whether the person signed in here may open what belongs to this place. */
  mayRead(contextId: string, sectionScope: SectionScopeKind): boolean {
    return this.resolveAccessForScope(contextId, sectionScope) !== 'none';
  }

  async authorizeAndVerifyOpen(input: {
    sourceIdentityId: string;
    contextId: string;
  }): Promise<string> {
    const session = this.localStore.getActiveSession();
    const resolved = this.registry.resolveVerifiedSourcePath(input.sourceIdentityId, input.contextId);
    if (resolved.connection.contextId !== input.contextId) {
      throw new DomainError('FORBIDDEN', 'This file is not in this Project.');
    }
    const effectiveProjectAccess = this.resolveAccessForScope(
      resolved.connection.contextId,
      resolved.connection.sectionScope
    );
    const adapter = this.createAdapterForConnection(
      resolved.connection.connectionId,
      resolved.connection.providerKind
    );
    const providerAuthority = await adapter.inspectAuthority({
      targetPath: resolved.fullPath,
      operation: 'open',
      connected: resolved.connection.state === 'connected' || resolved.connection.state === 'unindexed_unsupported'
    });
    const decision = canPerformPhysicalStorageAction({
      effectiveProjectAccess,
      orgLifecycle: session.orgLifecycle,
      providerAuthority,
      operation: 'open'
    });
    if (!decision.allowed) {
      throw new DomainError('FORBIDDEN', decision.reason);
    }
    return this.registry.verifyReadableForOpen(input.sourceIdentityId, input.contextId);
  }

  /**
   * Someone who may only look, at a file of a Project or at a master in the Library, gets a copy that cannot be written, when this
   * computer would let them change the real file. Null means the file itself opens: it is read-only already, or theirs to change.
   * shortcut: a drawing that points to files beside it does not find them from the copy, open the whole folder as a Project copy then.
   */
  async copyForReading(input: { sourceIdentityId: string; contextId: string }, verifiedPath: string, folder: string): Promise<string | null> {
    const resolved = this.registry.resolveVerifiedSourcePath(input.sourceIdentityId, input.contextId);
    const level = this.resolveSourceAccess(resolved);
    if (level === 'full' || (level === 'edit' && resolved.connection.sectionScope !== 'organisation_library')) return null;
    // Windows calls a file writable that its permissions protect, so the only honest check is to open it for writing. Nothing is written.
    const refused = await fs.open(verifiedPath, 'r+').then(async (file) => { await file.close(); return false; }, (cause: NodeJS.ErrnoException) => ['EACCES', 'EPERM', 'EROFS'].includes(cause.code ?? ''));
    if (refused) return null;
    const place = path.join(folder, crypto.randomUUID());
    await fs.mkdir(place, { recursive: true });
    const copy = path.join(place, path.basename(verifiedPath));
    await fs.copyFile(verifiedPath, copy);
    await fs.chmod(copy, 0o444);
    return copy;
  }

  async prepareAction(
    input: PrepareFileActionInput,
    options?: {
      canDeleteProvider?: boolean;
      canWriteProvider?: boolean;
    }
  ): Promise<PreparedFileActionResult> {
    const session = this.localStore.getActiveSession();
    const { status: leaseStatus, lease } = this.localStore.evaluateCurrentOfflineLease();
    if (lease && !leaseStatus.valid) {
      throw new DomainError('FORBIDDEN', `Connect to the internet once to keep working on this computer. (${leaseStatus.reason})`);
    }

    const destConn = this.registry.getConnection(input.destinationConnectionId);
    const destAdapter = this.createAdapterForConnection(destConn.connectionId, destConn.providerKind);
    if (!destAdapter.assessment.implemented) {
      throw new DomainError(
        'PRECONDITION_FAILED',
        destAdapter.assessment.unavailableReason ?? 'The place you chose cannot be reached now.'
      );
    }

    // Fail-closed authoritative Project access resolution from localStore (NO renderer/mock override)
    const destProjectAccess = this.resolveAccessForScope(destConn.contextId, destConn.sectionScope);
    const destProviderAuthority = await destAdapter.inspectAuthority({
      targetPath: destConn.rootPath,
      destinationDir: destConn.rootPath,
      operation: input.operation === 'delete_from_storage' ? 'delete_from_storage' : input.operation,
      connected: destConn.state === 'connected'
    });
    if (options?.canWriteProvider !== undefined) {
      destProviderAuthority.canWrite = options.canWriteProvider;
    }
    if (options?.canDeleteProvider !== undefined) {
      destProviderAuthority.canDelete = options.canDeleteProvider;
    }

    let sourceFullPath = destConn.rootPath;
    let sourceConnectionId: string | undefined;
    let sourceContextId = destConn.contextId;
    let sourceSectionScope: SectionScopeKind = destConn.sectionScope;
    let sourceIsFolder = false;
    let sourceKind: StorageProviderKind | undefined;
    let isCrossProvider = false;

    if (input.operation !== 'create_folder') {
      const resolved = this.registry.resolveVerifiedSourcePath(input.sourceIdentityId, input.sourceContextId);
      // The same file can be in the person's Workspace and in a Project. The place it is used from decides.
      if (input.sourceContextId && resolved.connection.contextId !== input.sourceContextId) {
        throw new DomainError('FORBIDDEN', 'This file is not in this Project.');
      }
      if (input.operation !== 'copy' && this.registry.isRootFolder(input.sourceIdentityId)) {
        throw new DomainError('FORBIDDEN', 'This is the registered folder itself. Move, rename or delete it in your file manager, then connect it again.');
      }
      if (resolved.entry.isDirectory && this.registry.hasClosedInside(resolved.connection.connectionId, resolved.entry.relativePath)) {
        throw new DomainError('FORBIDDEN', 'There is something in this folder that you cannot open, so you cannot do this with the whole folder. Someone with Full Access can.');
      }
      const srcAdapter = this.createAdapterForConnection(
        resolved.connection.connectionId,
        resolved.connection.providerKind
      );
      if (!srcAdapter.assessment.implemented) {
        throw new DomainError(
          'PRECONDITION_FAILED',
          srcAdapter.assessment.unavailableReason ?? 'The place of this file cannot be reached now.'
        );
      }

      sourceFullPath = resolved.fullPath;
      sourceIsFolder = resolved.entry.isDirectory && (input.operation === 'move' || input.operation === 'copy');
      sourceKind = resolved.connection.providerKind;
      sourceConnectionId = resolved.connection.connectionId;
      sourceContextId = resolved.connection.contextId;
      sourceSectionScope = resolved.connection.sectionScope;
      isCrossProvider =
        resolved.connection.providerKind !== destConn.providerKind ||
        (input.operation === 'move' &&
          resolved.connection.connectionId !== destConn.connectionId &&
          resolved.connection.providerKind === 'nas_smb');

      const sourceAccess = this.resolveSourceAccess(resolved);
      if (sourceAccess === 'none') {
        throw new DomainError('FORBIDDEN', 'You do not have access to this file.');
      }

      const libDecision = evaluateLibraryOperationPolicy({
        actorRole: session.role ?? 'member',
        sourceSection: sourceSectionScope,
        destinationSection: destConn.sectionScope,
        sourceProjectId: sourceContextId,
        destinationProjectId: destConn.contextId,
        operation: input.operation
      });
      if (!libDecision.allowed) {
        throw new DomainError('FORBIDDEN', libDecision.reason ?? 'Library transfer policy rejected');
      }

      const itemOperational =
        resolved.connection.state !== 'disconnected' &&
        resolved.connection.state !== 'permission_revoked' &&
        resolved.connection.state !== 'storage_unavailable' &&
        resolved.connection.state !== 'temporarily_unavailable' &&
        resolved.inclusion.availability !== 'identity_ambiguous' &&
        resolved.inclusion.availability !== 'physically_deleted';

      const srcProviderAuthority = await srcAdapter.inspectAuthority({
        targetPath: sourceFullPath,
        destinationDir: destConn.rootPath,
        operation: input.operation,
        connected: itemOperational
      });
      if (options?.canDeleteProvider !== undefined) {
        srcProviderAuthority.canDelete = options.canDeleteProvider;
      }

      if (input.operation === 'delete_from_storage') {
        const srcDecision = canPerformPhysicalStorageAction({
          effectiveProjectAccess: sourceAccess,
          orgLifecycle: session.orgLifecycle,
          providerAuthority: srcProviderAuthority,
          operation: 'delete_from_storage'
        });
        if (!srcDecision.allowed) {
          throw new DomainError('FORBIDDEN', srcDecision.reason);
        }
        if (input.confirmDeleteFromStorage !== true) {
          throw new DomainError(
            'PRECONDITION_FAILED',
            'Delete from Storage requires explicit physical-deletion confirmation'
          );
        }
      } else if (input.operation === 'move') {
        if (isCrossProvider) {
          // Cross-provider move requires Full Access + actual source delete permission (§20)
          if (sourceAccess !== 'full') {
            throw new DomainError(
              'FORBIDDEN',
              'Full access is needed to move a file to other storage, because the original is deleted there. Copy it instead.'
            );
          }
          if (!srcProviderAuthority.canDelete) {
            throw new DomainError(
              'FORBIDDEN',
              'Your storage does not let you delete the original. Copy the file instead.'
            );
          }
          if (input.crossProviderApproved !== true) {
            throw new DomainError(
              'PRECONDITION_FAILED',
              'Confirm first that the original is deleted after the copy was checked.'
            );
          }
        } else if (sourceAccess === 'view') {
          throw new DomainError('FORBIDDEN', 'You can look at this file, but you cannot move it. Edit access is needed.');
        }
        if (!srcProviderAuthority.canDelete) {
          throw new DomainError('FORBIDDEN', 'Your storage does not let you move or delete this file.');
        }
      } else if (input.operation === 'rename') {
        if (sourceAccess === 'view') {
          throw new DomainError('FORBIDDEN', 'You can look at this file, but you cannot rename it. Edit access is needed.');
        }
        if (!srcProviderAuthority.canDelete) {
          throw new DomainError('FORBIDDEN', 'Your storage does not let you change this file.');
        }
      }
    } else {
      const libDecision = evaluateLibraryOperationPolicy({
        actorRole: session.role ?? 'member',
        sourceSection: destConn.sectionScope,
        destinationSection: destConn.sectionScope,
        destinationProjectId: destConn.contextId,
        operation: 'create_folder'
      });
      if (!libDecision.allowed) {
        throw new DomainError('FORBIDDEN', libDecision.reason ?? 'Library policy denied');
      }
      // If sourceIdentityId resolves to an existing connected subfolder inside destConn, create inside that folder!
      try {
        const parentResolved = this.registry.resolveVerifiedSourcePath(
          input.sourceIdentityId,
          destConn.contextId
        );
        if (
          parentResolved.entry.isDirectory &&
          parentResolved.connection.connectionId === destConn.connectionId
        ) {
          sourceFullPath = parentResolved.fullPath;
        }
      } catch {
        // Fallback cleanly to destination root when creating a root-level folder
      }
    }

    const destDecision = canPerformPhysicalStorageAction({
      effectiveProjectAccess: destProjectAccess,
      orgLifecycle: session.orgLifecycle,
      providerAuthority: destProviderAuthority,
      operation: input.operation
    });
    if (!destDecision.allowed) {
      throw new DomainError('FORBIDDEN', destDecision.reason);
    }

    // Dropping onto a folder must put the file in that folder, never silently in the connection's top folder.
    let destinationFolder = destConn.rootPath;
    if (input.destinationFolderIdentityId && (input.operation === 'move' || input.operation === 'copy')) {
      const folder = this.registry.resolveVerifiedSourcePath(input.destinationFolderIdentityId, destConn.contextId);
      if (!folder.entry.isDirectory || folder.connection.connectionId !== destConn.connectionId) {
        throw new DomainError('PRECONDITION_FAILED', 'The destination folder is no longer available.');
      }
      destinationFolder = folder.fullPath;
    }
    if ((input.operation === 'move' || input.operation === 'copy') && !this.isCloudKind(destConn.providerKind)) {
      const from = path.resolve(sourceFullPath);
      const to = path.resolve(destinationFolder);
      if (to === from || to.startsWith(from + path.sep)) throw new DomainError('PRECONDITION_FAILED', 'A folder cannot go inside itself.');
      if (input.operation === 'move' && path.dirname(from) === to) throw new DomainError('PRECONDITION_FAILED', 'This item is already in that folder.');
    }
    if (sourceIsFolder && input.operation !== 'rename') {
      if (input.collisionPolicy === 'replace') throw new DomainError('PRECONDITION_FAILED', 'Folders are not replaced. Choose Keep both.');
      if (this.isCloudKind(destConn.providerKind) || this.isCloudKind(sourceKind!)) {
        if (isCrossProvider || input.operation === 'copy') throw new DomainError('PRECONDITION_FAILED', 'A whole folder cannot be copied to or from cloud storage here. Open the folder and choose its files.');
      }
    }

    const destBaseDir =
      input.operation === 'rename'
        ? this.isCloudKind(destConn.providerKind)
          ? destConn.rootPath
          : path.dirname(sourceFullPath)
        : input.operation === 'create_folder'
          ? sourceFullPath
          : destinationFolder;
    let collisionDetected = false;
    if (this.isCloudKind(destConn.providerKind)) {
      if (destAdapter.listChildren && destBaseDir) {
        const children = await destAdapter.listChildren(destBaseDir).catch(() => ({ items: [] }));
        collisionDetected = children.items.some((c) => c.name === input.targetName);
      }
    } else {
      const targetCandidate = path.join(destBaseDir, input.targetName);
      try {
        await fs.access(targetCandidate);
        collisionDetected = true;
      } catch {
        collisionDetected = false;
      }
    }

    if (collisionDetected && input.collisionPolicy === 'replace' && input.confirmReplace !== true) {
      throw new DomainError(
        'PRECONDITION_FAILED',
        'Replace collision policy requires explicit destructive confirmation'
      );
    }

    const preparedActionId = crypto.randomUUID();
    const confirmationId = crypto.randomUUID();

    let state: PhysicalOperationState = 'proposed';
    state = transitionPhysicalOpState(state, 'precondition_checked');
    state = transitionPhysicalOpState(state, 'approved');

    const requiresDestructiveConfirm =
      input.operation === 'delete_from_storage' ||
      (collisionDetected && input.collisionPolicy === 'replace') ||
      (isCrossProvider && input.operation === 'move');

    const pending: PendingPreparedAction = {
      preparedActionId,
      confirmationId,
      actorAccountId: session.accountId,
      orgId: session.orgId,
      deviceId: session.deviceId,
      activationGeneration: session.activationGeneration,
      input,
      sourceFullPath,
      sourceConnectionId,
      sourceContextId,
      sourceSectionScope,
      destinationRootPath: input.operation === 'create_folder' ? sourceFullPath : destinationFolder,
      destinationContextId: destConn.contextId,
      destinationSectionScope: destConn.sectionScope,
      isCrossProvider,
      requiresDestructiveConfirm,
      state,
      expiresAtMs: Date.now() + 5 * 60 * 1000,
      executed: false,
      cancelled: false
    };
    this.preparedActions.set(preparedActionId, pending);

    this.localStore.recordPhysicalOperation({
      opId: preparedActionId,
      operationKind: input.operation,
      sourceIdentityId: input.sourceIdentityId,
      destinationConnectionId: input.destinationConnectionId,
      state,
      details: {
        actorAccountId: session.accountId,
        sourceContextId,
        destinationContextId: destConn.contextId,
        targetName: input.targetName,
        collisionPolicy: input.collisionPolicy,
        isCrossProvider
      }
    });

    return {
      preparedActionId,
      confirmationId,
      operation: input.operation,
      collisionDetected,
      resolvedCollisionPolicy: input.collisionPolicy,
      isCrossProvider,
      requiresDestructiveConfirm,
      summary: `${input.operation} '${input.targetName}' (${collisionDetected ? 'collision detected' : 'no collision'})`
    };
  }

  async executePreparedAction(
    preparedActionId: string,
    confirmationId: string
  ): Promise<ExecutedFileActionResult> {
    const pending = this.preparedActions.get(preparedActionId);
    if (!pending || pending.confirmationId !== confirmationId) {
      throw new DomainError('FORBIDDEN', 'Invalid or mismatched physical-operation confirmation token');
    }
    if (pending.cancelled) {
      throw new DomainError('CONFLICT', 'This was cancelled.');
    }
    if (pending.executed) {
      throw new DomainError('CONFLICT', 'This was done already.');
    }
    if (Date.now() > pending.expiresAtMs) {
      pending.state = transitionPhysicalOpState(pending.state, 'failed_precondition');
      throw new DomainError('PRECONDITION_FAILED', 'This took too long. Try again.');
    }

    // CRITICAL §14 & §16: Pre-execution revalidation immediately before storage mutation
    const currentSession = this.localStore.getActiveSession();
    if (
      currentSession.accountId !== pending.actorAccountId ||
      currentSession.orgId !== pending.orgId ||
      currentSession.deviceId !== pending.deviceId ||
      currentSession.activationGeneration !== pending.activationGeneration
    ) {
      pending.state = transitionPhysicalOpState(pending.state, 'blocked');
      this.persistOpTransition(pending, 'Actor session changed or membership re-activated after prepare');
      throw new DomainError('FORBIDDEN', 'Session identity or activation generation changed before execution');
    }

    const { status: leaseStatus, lease } = this.localStore.evaluateCurrentOfflineLease();
    if (lease && !leaseStatus.valid) {
      pending.state = transitionPhysicalOpState(pending.state, 'blocked');
      this.persistOpTransition(pending, `Lease invalid at execution boundary: ${leaseStatus.reason}`);
      throw new DomainError('FORBIDDEN', 'You have been offline too long. Connect once, then try again.');
    }

    const destConn = this.registry.getConnection(pending.input.destinationConnectionId);
    const destAdapter = this.createAdapterForConnection(destConn.connectionId, destConn.providerKind);
    const destAccess = this.resolveAccessForScope(destConn.contextId, destConn.sectionScope);
    const destProviderAuth = await destAdapter.inspectAuthority({
      targetPath: destConn.rootPath,
      destinationDir: destConn.rootPath,
      operation: pending.input.operation,
      connected: destConn.state === 'connected'
    });
    const destDecision = canPerformPhysicalStorageAction({
      effectiveProjectAccess: destAccess,
      orgLifecycle: currentSession.orgLifecycle,
      providerAuthority: destProviderAuth,
      operation: pending.input.operation
    });
    if (!destDecision.allowed) {
      pending.state = transitionPhysicalOpState(pending.state, 'blocked');
      this.persistOpTransition(pending, destDecision.reason);
      throw new DomainError('FORBIDDEN', `Pre-execution revalidation denied: ${destDecision.reason}`);
    }

    if (pending.input.operation !== 'create_folder') {
      let resolved;
      try {
        resolved = this.registry.resolveVerifiedSourcePath(
          pending.input.sourceIdentityId,
          pending.sourceContextId
        );
      } catch (err) {
        pending.state = transitionPhysicalOpState(pending.state, 'blocked');
        this.persistOpTransition(
          pending,
          err instanceof Error ? err.message : 'Source no longer bound'
        );
        throw err;
      }

      if (resolved.fullPath !== pending.sourceFullPath) {
        pending.state = transitionPhysicalOpState(pending.state, 'blocked');
        this.persistOpTransition(pending, 'The file was moved meanwhile. Try again.');
        throw new DomainError('CONFLICT', 'The file was moved meanwhile. Try again.');
      }

      const sourceAccess = this.resolveSourceAccess(resolved);
      const srcAdapter = this.createAdapterForConnection(
        resolved.connection.connectionId,
        resolved.connection.providerKind
      );
      const itemOperational =
        resolved.connection.state !== 'disconnected' &&
        resolved.connection.state !== 'permission_revoked' &&
        resolved.connection.state !== 'storage_unavailable' &&
        resolved.connection.state !== 'temporarily_unavailable' &&
        resolved.inclusion.availability !== 'identity_ambiguous' &&
        resolved.inclusion.availability !== 'physically_deleted';

      const srcAuth = await srcAdapter.inspectAuthority({
        targetPath: resolved.fullPath,
        destinationDir: destConn.rootPath,
        operation: pending.input.operation,
        connected: itemOperational
      });

      const libDecision = evaluateLibraryOperationPolicy({
        actorRole: currentSession.role ?? 'member',
        sourceSection: resolved.connection.sectionScope,
        destinationSection: destConn.sectionScope,
        sourceProjectId: resolved.connection.contextId,
        destinationProjectId: destConn.contextId,
        operation: pending.input.operation
      });
      if (!libDecision.allowed) {
        pending.state = transitionPhysicalOpState(pending.state, 'blocked');
        this.persistOpTransition(pending, libDecision.reason ?? 'Library policy blocked execution');
        throw new DomainError('FORBIDDEN', libDecision.reason ?? 'Library policy blocked execution');
      }

      if (pending.input.operation === 'delete_from_storage') {
        const srcDelDecision = canPerformPhysicalStorageAction({
          effectiveProjectAccess: sourceAccess,
          orgLifecycle: currentSession.orgLifecycle,
          providerAuthority: srcAuth,
          operation: 'delete_from_storage'
        });
        if (!srcDelDecision.allowed) {
          pending.state = transitionPhysicalOpState(pending.state, 'blocked');
          this.persistOpTransition(pending, srcDelDecision.reason);
          throw new DomainError(
            'FORBIDDEN',
            `Pre-execution revalidation denied: ${srcDelDecision.reason}`
          );
        }
      } else if (
        sourceAccess === 'none' ||
        (pending.input.operation === 'move' &&
          (pending.isCrossProvider ? sourceAccess !== 'full' : sourceAccess === 'view')) ||
        (pending.input.operation === 'rename' && sourceAccess === 'view') ||
        ((pending.input.operation === 'move' || pending.input.operation === 'rename') &&
          !srcAuth.canDelete)
      ) {
        pending.state = transitionPhysicalOpState(pending.state, 'blocked');
        this.persistOpTransition(pending, 'Source permission revoked or downgraded after prepare');
        throw new DomainError(
          'FORBIDDEN',
          'You no longer have the access this needs.'
        );
      }
    }

    pending.executed = true;
    pending.state = transitionPhysicalOpState(pending.state, 'executing');
    this.persistOpTransition(pending, 'Executing real storage action');

    const destDirForExec =
      pending.input.operation === 'rename'
        ? this.isCloudKind(destConn.providerKind)
          ? destConn.rootPath
          : path.dirname(pending.sourceFullPath)
        : pending.destinationRootPath;

    let outcome: SafeFileOperationOutcome = {
      state: 'failed_precondition',
      verifiedSha256Match: false,
      sourceStillExists: true,
      message: 'Unresolved operation state'
    };
    const srcConn = pending.sourceConnectionId ? this.registry.getConnection(pending.sourceConnectionId) : null;
    const involvesCloud =
      this.isCloudKind(destConn.providerKind) || (srcConn !== null && this.isCloudKind(srcConn.providerKind));

    if (
      involvesCloud &&
      pending.isCrossProvider &&
      (pending.input.operation === 'copy' || pending.input.operation === 'move') &&
      srcConn
    ) {
      const srcAdapter = this.createAdapterForConnection(srcConn.connectionId, srcConn.providerKind);
      if (!srcAdapter.downloadBytes || !destAdapter.uploadBytes) {
        throw new DomainError(
          'PRECONDITION_FAILED',
          'Cross-provider transfer requires streaming byte upload/download support'
        );
      }
      const downloaded = await srcAdapter.downloadBytes(pending.sourceFullPath);
      const sourceSha = crypto.createHash('sha256').update(downloaded.bytes).digest('hex');

      let resolvedTargetName = pending.input.targetName;
      if (this.isCloudKind(destConn.providerKind) && destAdapter.listChildren) {
        const destChildren = await destAdapter.listChildren(destDirForExec).catch(() => ({ items: [] }));
        const hasCollision = destChildren.items.some((c) => c.name === resolvedTargetName);
        if (hasCollision) {
          if (pending.input.collisionPolicy === 'skip') {
            outcome = {
              state: 'cancelled',
              destinationPath: destDirForExec,
              verifiedSha256Match: true,
              sourceStillExists: true,
              message: 'A file with this name is there already, so nothing was changed.'
            };
            resolvedTargetName = '';
          } else if (pending.input.collisionPolicy === 'keep_both') {
            const names = new Set(destChildren.items.map((c) => c.name));
            const dot = resolvedTargetName.lastIndexOf('.');
            let i = 1;
            let candidate =
              dot > 0
                ? `${resolvedTargetName.slice(0, dot)} (${i})${resolvedTargetName.slice(dot)}`
                : `${resolvedTargetName} (${i})`;
            while (names.has(candidate)) {
              i += 1;
              candidate =
                dot > 0
                  ? `${resolvedTargetName.slice(0, dot)} (${i})${resolvedTargetName.slice(dot)}`
                  : `${resolvedTargetName} (${i})`;
            }
            resolvedTargetName = candidate;
          }
        }
      } else if (!this.isCloudKind(destConn.providerKind)) {
        const candidatePath = path.join(destDirForExec, resolvedTargetName);
        const existsLocal = await fs.access(candidatePath).then(() => true).catch(() => false);
        if (existsLocal) {
          if (pending.input.collisionPolicy === 'skip') {
            outcome = {
              state: 'cancelled',
              destinationPath: candidatePath,
              verifiedSha256Match: true,
              sourceStillExists: true,
              message: 'A file with this name is there already, so nothing was changed.'
            };
            resolvedTargetName = '';
          } else if (pending.input.collisionPolicy === 'keep_both') {
            const dot = resolvedTargetName.lastIndexOf('.');
            let i = 1;
            let candidate =
              dot > 0
                ? `${resolvedTargetName.slice(0, dot)} (${i})${resolvedTargetName.slice(dot)}`
                : `${resolvedTargetName} (${i})`;
            while (await fs.access(path.join(destDirForExec, candidate)).then(() => true).catch(() => false)) {
              i += 1;
              candidate =
                dot > 0
                  ? `${resolvedTargetName.slice(0, dot)} (${i})${resolvedTargetName.slice(dot)}`
                  : `${resolvedTargetName} (${i})`;
            }
            resolvedTargetName = candidate;
          }
        }
      }

      if (resolvedTargetName) {
        try {
          const uploaded = await destAdapter.uploadBytes({
            parentRef: destDirForExec,
            fileName: resolvedTargetName,
            bytes: downloaded.bytes,
            replaceExisting:
              pending.input.collisionPolicy === 'replace' && pending.input.confirmReplace === true
          });
          if (uploaded.sha256.toLowerCase() !== sourceSha.toLowerCase()) {
            outcome = {
              state: 'partial_requires_review',
              destinationPath: uploaded.resultPath,
              verifiedSha256Match: false,
              sourceStillExists: true,
              message: 'Destination SHA-256 verification mismatch; source preserved intact'
            };
          } else if (pending.input.operation === 'move') {
            await srcAdapter.executePhysicalAction({
              operation: 'delete_from_storage',
              sourcePath: pending.sourceFullPath,
              targetName: pending.input.targetName,
              collisionPolicy: pending.input.collisionPolicy,
              confirmReplace: true
            });
            outcome = {
              state: 'confirmed',
              destinationPath: uploaded.resultPath,
              verifiedSha256Match: true,
              sourceStillExists: false,
              usedTrash: srcAdapter.assessment.supportsTrash,
              message: 'Cross-provider copy-verify-delete Move completed with SHA-256 verification'
            };
          } else {
            outcome = {
              state: 'confirmed',
              destinationPath: uploaded.resultPath,
              verifiedSha256Match: true,
              sourceStillExists: true,
              message: 'Cross-provider Copy completed with SHA-256 verification'
            };
          }
        } catch (err) {
          outcome = {
            state: 'partial_requires_review',
            verifiedSha256Match: false,
            sourceStillExists: true,
            message: err instanceof Error ? err.message : 'It could not be finished. Check both places before you try again.'
          };
        }
      }
    } else if (involvesCloud) {
      outcome = await destAdapter.executePhysicalAction({
        operation: pending.input.operation,
        sourcePath: pending.sourceFullPath,
        destinationDir: destDirForExec,
        targetName: pending.input.targetName,
        collisionPolicy: pending.input.collisionPolicy,
        confirmReplace: pending.input.confirmReplace
      });
    } else {
      outcome = await (destAdapter.assessment.supportsTrash &&
      pending.input.operation === 'delete_from_storage' &&
      this.options?.trashItemFn
        ? destAdapter.executePhysicalAction({
            operation: pending.input.operation,
            sourcePath: pending.sourceFullPath,
            destinationDir: destDirForExec,
            targetName: pending.input.targetName,
            collisionPolicy: pending.input.collisionPolicy,
            confirmReplace: pending.input.confirmReplace
          })
        : this.options?.utilityWorker
          ? this.options.utilityWorker.executeFileOp({
              operation: pending.input.operation,
              sourcePath: pending.sourceFullPath,
              destinationDir: destDirForExec,
              targetName: pending.input.targetName,
              collisionPolicy: pending.input.collisionPolicy
            })
          : destAdapter.executePhysicalAction({
              operation: pending.input.operation,
              sourcePath: pending.sourceFullPath,
              destinationDir: destDirForExec,
              targetName: pending.input.targetName,
              collisionPolicy: pending.input.collisionPolicy,
              confirmReplace: pending.input.confirmReplace
            }));
    }

    pending.state = transitionPhysicalOpState(pending.state, 'verifying');
    const finalState: ExecutedFileActionResult['state'] =
      outcome.state === 'confirmed'
        ? 'confirmed'
        : outcome.state === 'partial_requires_review'
          ? 'partial_requires_review'
          : outcome.state === 'uncertain'
            ? 'uncertain'
            : outcome.state === 'blocked'
              ? 'blocked'
              : outcome.state === 'cancelled'
                ? 'cancelled'
                : 'failed_precondition';

    if (finalState === 'confirmed' || finalState === 'partial_requires_review' || finalState === 'uncertain') {
      pending.state = transitionPhysicalOpState(pending.state, finalState);
    }
    this.persistOpTransition(pending, outcome.message);

    if (finalState === 'confirmed') {
      if (
        this.activeClipboard?.intent === 'cut' &&
        this.activeClipboard.sourceIdentityId === pending.input.sourceIdentityId &&
        pending.input.operation === 'move'
      ) {
        this.clearClipboardIntent();
      }
      if (pending.input.collisionPolicy === 'replace' && outcome.destinationPath) {
        await this.registry.refreshEntryAfterAuthorizedWrite(
          pending.input.destinationConnectionId,
          outcome.destinationPath
        );
      }
      if (pending.sourceConnectionId) {
        await this.registry.observeConnection(pending.sourceConnectionId).catch(() => undefined);
      }
      await this.registry.observeConnection(pending.input.destinationConnectionId).catch(() => undefined);
      if (pending.input.operation === 'delete_from_storage') await this.registry.forgetDeleted(pending.input.sourceIdentityId);
    }
    const made = finalState === 'confirmed' && outcome.destinationPath ? this.registry.findByPath(pending.input.destinationConnectionId, outcome.destinationPath) : undefined;

    return {
      preparedActionId,
      ...(made ? { destinationIdentityId: made.physicalIdentityId, destinationInclusionId: made.inclusionId } : {}),
      state: finalState,
      verifiedIdentityMatch: outcome.verifiedSha256Match,
      reconciliationRequired: finalState === 'partial_requires_review' || finalState === 'uncertain',
      usedTrash: outcome.usedTrash,
      message: outcome.message
    };
  }

  cancelPreparedAction(preparedActionId: string): { cancelled: boolean } {
    this.localStore.getActiveSession();
    const pending = this.preparedActions.get(preparedActionId);
    if (!pending || pending.executed) {
      return { cancelled: false };
    }
    if (!pending.cancelled) {
      pending.cancelled = true;
      pending.state = transitionPhysicalOpState(pending.state, 'cancelled');
      this.persistOpTransition(pending, 'Cancelled before physical execution');
    }
    return { cancelled: true };
  }

  getPhysicalOperationState(preparedActionId: string): PhysicalOpStateSummary {
    this.localStore.getActiveSession();
    const mem = this.preparedActions.get(preparedActionId);
    if (mem) {
      return {
        preparedActionId,
        operation: mem.input.operation,
        state: mem.state,
        updatedAt: new Date().toISOString()
      };
    }
    const stored = this.localStore.getPhysicalOperation(preparedActionId);
    if (!stored) {
      throw new DomainError('NOT_FOUND', 'Unknown physical operation ID');
    }
    return {
      preparedActionId: stored.opId,
      operation: stored.operationKind as PhysicalOpStateSummary['operation'],
      state: stored.state as PhysicalOpStateSummary['state'],
      diagnosticMessage: typeof stored.details.message === 'string' ? stored.details.message : undefined,
      updatedAt: stored.updatedAt
    };
  }

  private persistOpTransition(pending: PendingPreparedAction, message: string): void {
    try {
      this.localStore.recordPhysicalOperation({
        opId: pending.preparedActionId,
        operationKind: pending.input.operation,
        sourceIdentityId: pending.input.sourceIdentityId,
        destinationConnectionId: pending.input.destinationConnectionId,
        state: pending.state,
        details: {
          actorAccountId: pending.actorAccountId,
          targetName: pending.input.targetName,
          message
        }
      });
    } catch {
      // Session may already be locked cleanly when recording cancellation
    }
  }
}
