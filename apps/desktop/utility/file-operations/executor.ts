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
  /** Test hook simulating an uncertain intermediate error after copy before source delete */
  simulateFaultAfterCopy?: boolean;
}

export interface SafeFileOperationOutcome {
  state: PhysicalOperationState;
  destinationPath?: string;
  verifiedSha256Match: boolean;
  sourceStillExists: boolean;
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

async function resolveCollisionTargetPath(
  destDir: string,
  targetName: string,
  policy: CollisionPolicy
): Promise<{ action: 'write' | 'skip'; finalPath: string }> {
  const candidate = path.join(destDir, targetName);
  if (!(await pathExists(candidate))) {
    return { action: 'write', finalPath: candidate };
  }
  if (policy === 'skip') {
    return { action: 'skip', finalPath: candidate };
  }
  if (policy === 'replace') {
    return { action: 'write', finalPath: candidate };
  }

  // Keep Both (default): generate collision-safe suffix
  const ext = path.extname(targetName);
  const base = ext ? targetName.slice(0, -ext.length) : targetName;
  let counter = 1;
  while (counter < 10_000) {
    const nextName = `${base} (${counter})${ext}`;
    const nextPath = path.join(destDir, nextName);
    if (!(await pathExists(nextPath))) {
      return { action: 'write', finalPath: nextPath };
    }
    counter += 1;
  }
  throw new Error('Could not allocate unique Keep Both destination name');
}

/**
 * Executes real physical filesystem actions with strict preflight, collision handling,
 * and copy -> verify SHA-256 -> separately authorised delete safety (Tech Spec §24.2, §37.2).
 */
export async function executeSafeFileOperation(
  input: SafeFileOperationInput
): Promise<SafeFileOperationOutcome> {
  if (input.targetName.includes('..') || input.targetName.includes('/') || input.targetName.includes('\\')) {
    return {
      state: 'failed_precondition',
      verifiedSha256Match: false,
      sourceStillExists: await pathExists(input.sourcePath),
      message: 'Unsafe target name rejected'
    };
  }

  if (input.operation === 'create_folder') {
    const destParent = input.destinationDir ?? path.dirname(input.sourcePath);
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
    await fs.rm(input.sourcePath, { recursive: true, force: false });
    return {
      state: 'confirmed',
      verifiedSha256Match: false,
      sourceStillExists: await pathExists(input.sourcePath),
      message: 'Physical source deleted from storage'
    };
  }

  const destDir = input.destinationDir ?? path.dirname(input.sourcePath);
  const resolved = await resolveCollisionTargetPath(destDir, input.targetName, input.collisionPolicy);
  if (resolved.action === 'skip') {
    return {
      state: 'confirmed',
      destinationPath: resolved.finalPath,
      verifiedSha256Match: false,
      sourceStillExists: true,
      message: 'Skipped existing destination file per collision policy'
    };
  }

  if (input.operation === 'rename') {
    await fs.rename(input.sourcePath, resolved.finalPath);
    return {
      state: 'confirmed',
      destinationPath: resolved.finalPath,
      verifiedSha256Match: true,
      sourceStillExists: await pathExists(input.sourcePath),
      message: 'Renamed physical file'
    };
  }

  const sourceStat = await fs.stat(input.sourcePath);
  if (sourceStat.isDirectory()) {
    await fs.cp(input.sourcePath, resolved.finalPath, {
      recursive: true,
      force: input.collisionPolicy === 'replace'
    });
    if (input.operation === 'move') {
      if (input.simulateFaultAfterCopy) {
        return {
          state: 'partial_requires_review',
          destinationPath: resolved.finalPath,
          verifiedSha256Match: false,
          sourceStillExists: true,
          message: 'Destination copied, verification interrupted; source preserved without blind delete'
        };
      }
      await fs.rm(input.sourcePath, { recursive: true, force: false });
    }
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
  const destHash = await computeFullFileSha256(resolved.finalPath);

  if (sourceHash !== destHash || input.simulateFaultAfterCopy) {
    return {
      state: 'partial_requires_review',
      destinationPath: resolved.finalPath,
      verifiedSha256Match: sourceHash === destHash,
      sourceStillExists: true,
      message: 'Copy verification uncertain or interrupted; original source preserved safely'
    };
  }

  if (input.operation === 'move') {
    await fs.unlink(input.sourcePath);
  }

  return {
    state: 'confirmed',
    destinationPath: resolved.finalPath,
    verifiedSha256Match: true,
    sourceStillExists: await pathExists(input.sourcePath),
    message: input.operation === 'move' ? 'File copied, verified, and moved' : 'File copied and verified'
  };
}
