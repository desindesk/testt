import crypto from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DomainError,
  ProjectAccessLevel,
  SectionScopeKind,
  canPerformPhysicalStorageAction
} from '@cwos/domain';
import {
  ExecutedFileActionResult,
  PrepareFileActionInput,
  PreparedFileActionResult
} from '@cwos/desktop-contracts';
import { executeSafeFileOperation } from '../../utility/file-operations/executor';
import { LocalSqliteStore } from '../local-data/sqlite-store';
import { SourceCapabilityRegistry } from '../source-registry/capability-registry';

interface PendingPreparedAction {
  preparedActionId: string;
  confirmationId: string;
  input: PrepareFileActionInput;
  sourceFullPath: string;
  destinationRootPath: string;
  expiresAtMs: number;
  executed: boolean;
}

export class FileOperationsBroker {
  private readonly preparedActions = new Map<string, PendingPreparedAction>();

  constructor(
    private readonly registry: SourceCapabilityRegistry,
    private readonly localStore: LocalSqliteStore
  ) {}

  private resolveAccessForScope(
    contextId: string,
    sectionScope: SectionScopeKind,
    explicitOverride?: ProjectAccessLevel | 'none'
  ): ProjectAccessLevel | 'none' {
    if (explicitOverride !== undefined) {
      return explicitOverride;
    }
    return this.localStore.resolveEffectiveProjectAccess(contextId, sectionScope);
  }

  authorizeConnectSource(contextId: string, sectionScope: SectionScopeKind): void {
    const session = this.localStore.getActiveSession();
    const effectiveProjectAccess = this.resolveAccessForScope(contextId, sectionScope);
    if (sectionScope === 'organisation_library') {
      if (effectiveProjectAccess !== 'full' || session.orgLifecycle !== 'active') {
        throw new DomainError(
          'FORBIDDEN',
          'Connecting Organisation Library sources requires active Admin or Owner authority'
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

  async authorizeAndVerifyOpen(input: {
    sourceIdentityId: string;
    contextId: string;
  }): Promise<string> {
    const session = this.localStore.getActiveSession();
    const resolved = this.registry.resolveVerifiedSourcePath(input.sourceIdentityId);
    const effectiveProjectAccess = this.resolveAccessForScope(
      resolved.connection.contextId,
      resolved.connection.sectionScope
    );
    const decision = canPerformPhysicalStorageAction({
      effectiveProjectAccess,
      orgLifecycle: session.orgLifecycle,
      providerAuthority: { providerConnected: true, canRead: true, canWrite: false, canDelete: false },
      operation: 'open'
    });
    if (!decision.allowed) {
      throw new DomainError('FORBIDDEN', decision.reason);
    }
    return this.registry.verifyReadableForOpen(input.sourceIdentityId, input.contextId);
  }

  async prepareAction(
    input: PrepareFileActionInput,
    options?: {
      effectiveProjectAccess?: ProjectAccessLevel | 'none';
      canDeleteProvider?: boolean;
      canWriteProvider?: boolean;
    }
  ): Promise<PreparedFileActionResult> {
    const session = this.localStore.getActiveSession();
    const destConn = this.registry.getConnection(input.destinationConnectionId);

    // Fail-closed Project access resolution via localStore (never fall back to 'edit')
    const effectiveProjectAccess = this.resolveAccessForScope(
      destConn.contextId,
      destConn.sectionScope,
      options?.effectiveProjectAccess
    );

    let canWriteDest = options?.canWriteProvider;
    if (canWriteDest === undefined) {
      if (destConn.providerKind === 'local_fs' || destConn.providerKind === 'nas_smb') {
        try {
          await fs.access(destConn.rootPath, fsConstants.W_OK);
          canWriteDest = true;
        } catch {
          canWriteDest = false;
        }
      } else {
        canWriteDest = false;
      }
    }

    const providerAuthority = {
      providerConnected: destConn.state === 'connected',
      canRead: true,
      canWrite: canWriteDest,
      canDelete: options?.canDeleteProvider ?? false
    };

    const decision = canPerformPhysicalStorageAction({
      effectiveProjectAccess,
      orgLifecycle: session.orgLifecycle,
      providerAuthority,
      operation: input.operation
    });

    if (!decision.allowed) {
      throw new DomainError('FORBIDDEN', decision.reason);
    }

    let sourceFullPath = destConn.rootPath;
    if (input.operation !== 'create_folder') {
      const resolved = this.registry.resolveVerifiedSourcePath(input.sourceIdentityId);
      const sourceAccess = this.resolveAccessForScope(
        resolved.connection.contextId,
        resolved.connection.sectionScope,
        options?.effectiveProjectAccess
      );
      if (sourceAccess === 'none') {
        throw new DomainError('FORBIDDEN', 'No Project access for source item');
      }
      if (input.operation === 'move' && sourceAccess === 'view') {
        throw new DomainError('FORBIDDEN', 'Moving a source requires Edit or Full access on source context');
      }
      sourceFullPath = resolved.fullPath;
    }

    const targetCandidate = path.join(destConn.rootPath, input.targetName);
    let collisionDetected = false;
    try {
      await fs.access(targetCandidate);
      collisionDetected = true;
    } catch {
      collisionDetected = false;
    }

    const preparedActionId = crypto.randomUUID();
    const confirmationId = crypto.randomUUID();

    this.preparedActions.set(preparedActionId, {
      preparedActionId,
      confirmationId,
      input,
      sourceFullPath,
      destinationRootPath: destConn.rootPath,
      expiresAtMs: Date.now() + 5 * 60 * 1000,
      executed: false
    });

    return {
      preparedActionId,
      confirmationId,
      operation: input.operation,
      collisionDetected,
      resolvedCollisionPolicy: input.collisionPolicy,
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
    if (pending.executed) {
      throw new DomainError('CONFLICT', 'Physical operation confirmation has already been consumed');
    }
    if (Date.now() > pending.expiresAtMs) {
      throw new DomainError('PRECONDITION_FAILED', 'Physical operation confirmation expired');
    }

    pending.executed = true;

    const outcome = await executeSafeFileOperation({
      operation: pending.input.operation,
      sourcePath: pending.sourceFullPath,
      destinationDir: pending.destinationRootPath,
      targetName: pending.input.targetName,
      collisionPolicy: pending.input.collisionPolicy
    });

    const mappedState: ExecutedFileActionResult['state'] =
      outcome.state === 'confirmed'
        ? 'confirmed'
        : outcome.state === 'partial_requires_review'
          ? 'partial_requires_review'
          : 'failed_precondition';

    return {
      preparedActionId,
      state: mappedState,
      verifiedIdentityMatch: outcome.verifiedSha256Match,
      message: outcome.message
    };
  }
}
