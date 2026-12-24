import { constants as fsConstants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { CollisionPolicy, PhysicalOperationState } from '@cwos/domain';
import { computeFullFileSha256 } from '../file-identity/file-identity';

export interface SafeFileOperationInput {
  operation: 'create_folder' | 'rename' | 'copy' | 'move' | 'delete_from_storage';
  sourcePath: string;
  destinationDir?: string;
  targetName: string;
  collisionPolicy: CollisionPolicy;
  confirmReplace?: boolean;
  /** Prefer OS Trash / recycle bin when supported by the provider & host shell */
  trashItem?: (targetPath: string) => Promise<void>;
  /** Test hook simulating an uncertain intermediate error after copy before source delete */
  simulateFaultAfterCopy?: boolean;
}

export interface SafeFileOperationOutcome {
  state: PhysicalOperationState;
  destinationPath?: string;
  verifiedSha256Match: boolean;
  sourceStillExists: boolean;
  usedTrash?: boolean;
  message: string;
}

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function verifyOsReadPermission(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath, fsConstants.R_OK);
    return true;
  } catch {
    return false;
  }
}

export async function verifyOsWritePermission(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath, fsConstants.W_OK);
    const st = await fs.stat(targetPath);
    if (process.platform === 'win32' && !st.isDirectory() && (st.mode & 0o200) === 0) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function verifyRecursiveDeleteOrMovePermission(targetPath: string): Promise<{
  allowed: boolean;
  blockedPath?: string;
  reason?: string;
}> {
  const parentDir = path.dirname(targetPath);
  if (!(await verifyOsWritePermission(parentDir))) {
    return {
      allowed: false,
      blockedPath: parentDir,
      reason: 'Parent directory is not writable for structural delete/move'
    };
  }
  const st = await fs.lstat(targetPath);
  if (st.isSymbolicLink()) {
    return { allowed: true };
  }
  if (!st.isDirectory()) {
    if (!(await verifyOsWritePermission(targetPath))) {
      return {
        allowed: false,
        blockedPath: targetPath,
        reason: `OS write/delete permission denied on ${path.basename(targetPath)}`
      };
    }
    return { allowed: true };
  }

  if (!(await verifyOsWritePermission(targetPath))) {
    return {
      allowed: false,
      blockedPath: targetPath,
      reason: `OS write permission denied on folder ${path.basename(targetPath)}`
    };
  }

  const children = await fs.readdir(targetPath, { withFileTypes: true });
  for (const child of children) {
    const childCheck = await verifyRecursiveDeleteOrMovePermission(path.join(targetPath, child.name));
    if (!childCheck.allowed) {
      return childCheck;
    }
  }
  return { allowed: true };
}

async function collectFileDigestsRelative(rootDir: string, base = ''): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const items = await fs.readdir(rootDir, { withFileTypes: true });
  for (const item of items) {
    const full = path.join(rootDir, item.name);
    const rel = base ? `${base}/${item.name}` : item.name;
    if (item.isSymbolicLink()) continue;
    if (item.isDirectory()) {
      const sub = await collectFileDigestsRelative(full, rel);
      for (const [k, v] of sub) result.set(k, v);
    } else if (item.isFile()) {
      result.set(rel, await computeFullFileSha256(full));
    }
  }
  return result;
}

async function resolveCollisionTargetPath(
  destDir: string,
  targetName: string,
  policy: CollisionPolicy
): Promise<{ action: 'write' | 'skip'; finalPath: string; collided: boolean }> {
  const candidate = path.join(destDir, targetName);
  if (!(await pathExists(candidate))) {
    return { action: 'write', finalPath: candidate, collided: false };
  }
  if (policy === 'skip') {
    return { action: 'skip', finalPath: candidate, collided: true };
  }
  if (policy === 'replace') {
    return { action: 'write', finalPath: candidate, collided: true };
  }

  // Keep Both (default): generate collision-safe suffix
  const ext = path.extname(targetName);
  const base = ext ? targetName.slice(0, -ext.length) : targetName;
  let counter = 1;
  while (counter < 10_000) {
    const nextName = `${base} (${counter})${ext}`;
    const nextPath = path.join(destDir, nextName);
    if (!(await pathExists(nextPath))) {
      return { action: 'write', finalPath: nextPath, collided: true };
    }
    counter += 1;
  }
  throw new Error('Could not allocate unique Keep Both destination name');
}

/**
 * Executes real physical filesystem actions with strict preflight, recursive permission checks,
 * OS Trash preference, collision handling, and copy -> verify SHA-256 -> delete safety.
 */
export async function executeSafeFileOperation(
  input: SafeFileOperationInput
): Promise<SafeFileOperationOutcome> {
  if (
    !input.targetName ||
    input.targetName.includes('\0') ||
    input.targetName.includes('..') ||
    input.targetName.includes('/') ||
    input.targetName.includes('\\')
  ) {
    return {
      state: 'failed_precondition',
      verifiedSha256Match: false,
      sourceStillExists: await pathExists(input.sourcePath),
      message: 'Unsafe target name rejected'
    };
  }

  if (input.operation === 'create_folder') {
    const destParent = input.destinationDir ?? path.dirname(input.sourcePath);
    if (!(await verifyOsWritePermission(destParent))) {
      return {
        state: 'blocked',
        verifiedSha256Match: false,
        sourceStillExists: true,
        message: 'Destination folder is not writable according to OS permissions'
      };
    }
    const folderPath = path.join(destParent, input.targetName);
    if (await pathExists(folderPath)) {
      return {
        state: 'failed_precondition',
        verifiedSha256Match: false,
        sourceStillExists: true,
        message: 'Destination folder already exists'
      };
    }
    await fs.mkdir(folderPath, { recursive: false });
    return {
      state: 'confirmed',
      destinationPath: folderPath,
      verifiedSha256Match: true,
      sourceStillExists: true,
      message: 'Real folder created on storage'
    };
  }

  if (!(await pathExists(input.sourcePath))) {
    return {
      state: 'failed_precondition',
      verifiedSha256Match: false,
      sourceStillExists: false,
      message: 'Source path does not exist'
    };
  }

  if (input.operation === 'delete_from_storage') {
    const recursivePerm = await verifyRecursiveDeleteOrMovePermission(input.sourcePath);
    if (!recursivePerm.allowed) {
      return {
        state: 'blocked',
        verifiedSha256Match: false,
        sourceStillExists: true,
        message: recursivePerm.reason ?? 'OS delete permission denied'
      };
    }
    let usedTrash = false;
    if (input.trashItem) {
      try {
        await input.trashItem(input.sourcePath);
        usedTrash = !(await pathExists(input.sourcePath));
      } catch {
        usedTrash = false;
      }
    }
    if (!usedTrash && (await pathExists(input.sourcePath))) {
      await fs.rm(input.sourcePath, { recursive: true, force: false });
    }
    return {
      state: 'confirmed',
      verifiedSha256Match: false,
      sourceStillExists: await pathExists(input.sourcePath),
      usedTrash,
      message: usedTrash
        ? 'Physical source moved to OS Trash'
        : 'Physical source deleted from storage'
    };
  }

  if (!(await verifyOsReadPermission(input.sourcePath))) {
    return {
      state: 'blocked',
      verifiedSha256Match: false,
      sourceStillExists: true,
      message: 'OS read permission denied on source'
    };
  }

  const destDir = input.destinationDir ?? path.dirname(input.sourcePath);
  if (!(await verifyOsWritePermission(destDir))) {
    return {
      state: 'blocked',
      verifiedSha256Match: false,
      sourceStillExists: true,
      message: 'OS write permission denied on destination folder'
    };
  }

  const resolved = await resolveCollisionTargetPath(destDir, input.targetName, input.collisionPolicy);
  if (resolved.action === 'skip') {
    return {
      state: 'cancelled',
      destinationPath: resolved.finalPath,
      verifiedSha256Match: false,
      sourceStillExists: true,
      message: 'Skipped existing destination file per collision policy'
    };
  }

  const sourceIsFolder = (await fs.stat(input.sourcePath)).isDirectory();
  // Replacing a whole folder would delete files nobody looked at.
  if (resolved.collided && input.collisionPolicy === 'replace' && (sourceIsFolder || (await fs.stat(resolved.finalPath)).isDirectory())) {
    return { state: 'failed_precondition', verifiedSha256Match: false, sourceStillExists: true, message: 'A folder with this name is already there. Folders are not replaced.' };
  }
  if (resolved.collided && input.collisionPolicy === 'replace') {
    const destPerm = await verifyRecursiveDeleteOrMovePermission(resolved.finalPath);
    if (!destPerm.allowed) {
      return {
        state: 'blocked',
        verifiedSha256Match: false,
        sourceStillExists: true,
        message: destPerm.reason ?? 'Destination cannot be replaced due to OS permissions'
      };
    }
  }

  if (input.operation === 'rename') {
    const permCheck = await verifyRecursiveDeleteOrMovePermission(input.sourcePath);
    if (!permCheck.allowed) {
      return {
        state: 'blocked',
        verifiedSha256Match: false,
        sourceStillExists: true,
        message: permCheck.reason ?? 'OS rename permission denied'
      };
    }
    if (resolved.collided && input.collisionPolicy === 'replace' && (await pathExists(resolved.finalPath))) {
      await fs.rm(resolved.finalPath, { recursive: true, force: false });
    }
    await fs.rename(input.sourcePath, resolved.finalPath);
    return {
      state: 'confirmed',
      destinationPath: resolved.finalPath,
      verifiedSha256Match: true,
      sourceStillExists: await pathExists(input.sourcePath),
      message: 'Renamed physical file'
    };
  }

  if (input.operation === 'move') {
    const permCheck = await verifyRecursiveDeleteOrMovePermission(input.sourcePath);
    if (!permCheck.allowed) {
      return {
        state: 'blocked',
        verifiedSha256Match: false,
        sourceStillExists: true,
        message: permCheck.reason ?? 'OS permission denied on move source or descendant'
      };
    }
    // On one disk a move is a rename: nothing is copied or deleted, and the file keeps its ID, so the app still
    // recognises it. Replacing a file and moving between disks use copy, verify, delete below.
    if (!input.simulateFaultAfterCopy && !(await pathExists(resolved.finalPath))) {
      try {
        await fs.rename(input.sourcePath, resolved.finalPath);
        return {
          state: 'confirmed',
          destinationPath: resolved.finalPath,
          verifiedSha256Match: true,
          sourceStillExists: await pathExists(input.sourcePath),
          message: 'Moved'
        };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error;
      }
    }
  }

  const sourceStat = await fs.stat(input.sourcePath);
  if (sourceStat.isDirectory()) {
    try {
      await fs.cp(input.sourcePath, resolved.finalPath, { recursive: true, force: false, errorOnExist: true });
    } catch {
      // Whatever was copied stays, so nothing is deleted by mistake, and the original is complete.
      return {
        state: 'partial_requires_review', destinationPath: resolved.finalPath, verifiedSha256Match: false, sourceStillExists: true,
        message: 'Not every file of the folder could be copied. The original folder is unchanged.'
      };
    }
    const [sourceDigests, destDigests] = [await collectFileDigestsRelative(input.sourcePath), await collectFileDigestsRelative(resolved.finalPath)];
    const digestsMatch = sourceDigests.size === destDigests.size && Array.from(sourceDigests.entries()).every(([rel, digest]) => destDigests.get(rel) === digest);
    if (!digestsMatch || input.simulateFaultAfterCopy) {
      return {
        state: 'partial_requires_review',
        destinationPath: resolved.finalPath,
        verifiedSha256Match: digestsMatch,
        sourceStillExists: true,
        message: 'Destination folder copied, verification interrupted; source preserved without blind delete'
      };
    }
    if (input.operation === 'move') await fs.rm(input.sourcePath, { recursive: true, force: false });
    return {
      state: 'confirmed',
      destinationPath: resolved.finalPath,
      verifiedSha256Match: true,
      sourceStillExists: await pathExists(input.sourcePath),
      message: input.operation === 'move' ? 'Folder moved safely' : 'Folder copied safely'
    };
  }

  // File copy / move: copy -> verify SHA-256 & byte size -> (for move) delete source ONLY after proof
  const sourceHash = await computeFullFileSha256(input.sourcePath);
  await fs.copyFile(input.sourcePath, resolved.finalPath);
  const destStat = await fs.stat(resolved.finalPath);
  const destHash = await computeFullFileSha256(resolved.finalPath);

  if (
    sourceHash !== destHash ||
    sourceStat.size !== destStat.size ||
    input.simulateFaultAfterCopy
  ) {
    return {
      state: 'partial_requires_review',
      destinationPath: resolved.finalPath,
      verifiedSha256Match: sourceHash === destHash && sourceStat.size === destStat.size,
      sourceStillExists: true,
      message: 'Copy verification uncertain or interrupted; original source preserved safely'
    };
  }

  if (input.operation === 'move') {
    try {
      await fs.unlink(input.sourcePath);
    } catch {
      return {
        state: 'uncertain',
        destinationPath: resolved.finalPath,
        verifiedSha256Match: true,
        sourceStillExists: await pathExists(input.sourcePath),
        message: 'Destination copy verified, but deleting source failed; reconciliation required'
      };
    }
  }

  return {
    state: 'confirmed',
    destinationPath: resolved.finalPath,
    verifiedSha256Match: true,
    sourceStillExists: await pathExists(input.sourcePath),
    message: input.operation === 'move' ? 'File copied, verified, and moved' : 'File copied and verified'
  };
}
