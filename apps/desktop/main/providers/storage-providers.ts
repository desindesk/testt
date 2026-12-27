import crypto from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DomainError,
  ProviderAuthoritySnapshot,
  ProviderCapabilityAssessment,
  SourceAvailabilityState,
  StorageProviderKind,
  assessProviderCapabilities
} from '@cwos/domain';
import {
  SafeFileOperationInput,
  SafeFileOperationOutcome,
  executeSafeFileOperation,
  verifyOsReadPermission,
  verifyOsWritePermission,
  verifyRecursiveDeleteOrMovePermission
} from '../../utility/file-operations/executor';
import {
  CloudAdapterOptions,
  DropboxStorageAdapter,
  GoogleDriveStorageAdapter,
  OneDriveGraphStorageAdapter,
  ProviderChangesPage,
  ProviderEntryItem
} from './cloud-providers';

export * from './cloud-oauth';
export * from './cloud-providers';

export interface StorageProviderAdapter {
  readonly providerKind: StorageProviderKind;
  readonly assessment: ProviderCapabilityAssessment;
  probeAvailability(targetPath: string, isDirectoryExpected?: boolean): Promise<SourceAvailabilityState>;
  inspectAuthority(params: {
    targetPath: string;
    operation: 'open' | 'create_folder' | 'rename' | 'copy' | 'move' | 'delete_from_storage';
    destinationDir?: string;
    connected: boolean;
  }): Promise<ProviderAuthoritySnapshot>;
  executePhysicalAction(input: SafeFileOperationInput): Promise<SafeFileOperationOutcome>;
  listChildren?(parentRef: string, pageToken?: string): Promise<{ items: ProviderEntryItem[]; nextPageToken?: string }>;
  observeChanges?(checkpoint?: string): Promise<ProviderChangesPage>;
  /** The page of a file at its provider, for opening it there. */
  webPage?(targetRef: string): Promise<string | null>;
  downloadBytes?(targetRef: string): Promise<{ bytes: Buffer; sha256: string }>;
  uploadBytes?(params: {
    parentRef: string;
    fileName: string;
    bytes: Buffer;
    replaceExisting?: boolean;
  }): Promise<{ providerObjectId: string; resultPath: string; sha256: string }>;
}

/**
 * Real OS filesystem adapter for local_fs and mounted SMB/NAS network shares.
 */
export class LocalAndNasStorageProviderAdapter implements StorageProviderAdapter {
  readonly assessment: ProviderCapabilityAssessment;

  constructor(
    readonly providerKind: 'local_fs' | 'nas_smb',
    private readonly trashItemFn?: (targetPath: string) => Promise<void>
  ) {
    this.assessment = assessProviderCapabilities(providerKind);
  }

  async probeAvailability(targetPath: string, isDirectoryExpected?: boolean): Promise<SourceAvailabilityState> {
    try {
      await fs.access(targetPath, fsConstants.R_OK);
      const stat = await fs.stat(targetPath);
      if (isDirectoryExpected !== undefined && isDirectoryExpected !== stat.isDirectory()) {
        return 'identity_ambiguous';
      }
      return 'available';
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | undefined)?.code;
      if (code === 'EACCES' || code === 'EPERM') {
        return 'permission_revoked';
      }
      if (code === 'ENOENT' || code === 'ENOTDIR') {
        const parentReachable = await fs
          .access(path.dirname(targetPath))
          .then(() => true)
          .catch(() => false);
        if (!parentReachable || this.providerKind === 'nas_smb') {
          return 'storage_unavailable';
        }
        return 'temporarily_unavailable';
      }
      return 'temporarily_unavailable';
    }
  }

  async inspectAuthority(params: {
    targetPath: string;
    operation: 'open' | 'create_folder' | 'rename' | 'copy' | 'move' | 'delete_from_storage';
    destinationDir?: string;
    connected: boolean;
  }): Promise<ProviderAuthoritySnapshot> {
    if (!params.connected) {
      return {
        providerConnected: false,
        canRead: false,
        canWrite: false,
        canDelete: false
      };
    }

    const canRead = await verifyOsReadPermission(params.targetPath);
    let canWrite = false;
    let canDelete = false;

    if (params.operation === 'create_folder') {
      canWrite = await verifyOsWritePermission(params.destinationDir ?? params.targetPath);
    } else {
      const writeTarget = params.destinationDir ?? path.dirname(params.targetPath);
      canWrite = await verifyOsWritePermission(writeTarget);
      if (params.operation === 'delete_from_storage' || params.operation === 'move' || params.operation === 'rename') {
        const delCheck = await verifyRecursiveDeleteOrMovePermission(params.targetPath).catch(() => ({
          allowed: false
        }));
        canDelete = delCheck.allowed;
      }
    }

    return {
      providerConnected: true,
      canRead,
      canWrite,
      canDelete
    };
  }

  async downloadBytes(targetPath: string): Promise<{ bytes: Buffer; sha256: string }> {
    const bytes = await fs.readFile(targetPath);
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    return { bytes, sha256 };
  }

  async uploadBytes(params: {
    parentRef: string;
    fileName: string;
    bytes: Buffer;
    replaceExisting?: boolean;
  }): Promise<{ providerObjectId: string; resultPath: string; sha256: string }> {
    const destPath = path.join(params.parentRef, params.fileName);
    if (!params.replaceExisting) {
      const exists = await fs.stat(destPath).then(() => true).catch(() => false);
      if (exists) {
        throw new DomainError('PRECONDITION_FAILED', `Destination already exists: ${params.fileName}`);
      }
    }
    const tmpPath = `${destPath}.cwos-tmp-${crypto.randomUUID()}`;
    await fs.writeFile(tmpPath, params.bytes);
    await fs.rename(tmpPath, destPath);
    const verifyBytes = await fs.readFile(destPath);
    const sha256 = crypto.createHash('sha256').update(verifyBytes).digest('hex');
    return {
      providerObjectId: destPath,
      resultPath: destPath,
      sha256
    };
  }

  async executePhysicalAction(input: SafeFileOperationInput): Promise<SafeFileOperationOutcome> {
    const useTrash =
      this.assessment.supportsTrash && input.operation === 'delete_from_storage' ? this.trashItemFn : undefined;
    return executeSafeFileOperation({
      ...input,
      trashItem: useTrash
    });
  }
}

export interface StorageProviderFactoryOptions {
  trashItemFn?: (targetPath: string) => Promise<void>;
  cloud?: CloudAdapterOptions;
}

export function createStorageProviderAdapter(
  providerKind: StorageProviderKind,
  trashOrOptions?: ((targetPath: string) => Promise<void>) | StorageProviderFactoryOptions
): StorageProviderAdapter {
  const opts: StorageProviderFactoryOptions =
    typeof trashOrOptions === 'function' ? { trashItemFn: trashOrOptions } : (trashOrOptions ?? {});
  switch (providerKind) {
    case 'local_fs':
    case 'nas_smb':
      return new LocalAndNasStorageProviderAdapter(providerKind, opts.trashItemFn);
    case 'google_drive':
      return new GoogleDriveStorageAdapter(opts.cloud);
    case 'onedrive':
      return new OneDriveGraphStorageAdapter(opts.cloud);
    case 'dropbox':
      return new DropboxStorageAdapter(opts.cloud);
  }
}
