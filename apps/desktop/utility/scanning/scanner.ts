import fs from 'node:fs/promises';
import path from 'node:path';
import { ObservedFileEntry, extractFileIdentityEvidence } from '../file-identity/file-identity';

export interface ScanOptions {
  rootPath: string;
  providerKind?: 'local_fs' | 'nas_smb';
  maxDepth?: number;
  maxEntries?: number;
  signal?: AbortSignal;
}

export interface ScanResult {
  rootPath: string;
  entries: ObservedFileEntry[];
  truncated: boolean;
  unavailableReason?: string;
}

/**
 * Bounded filesystem tree scanner running outside renderer & main event loops.
 * Enforces maxDepth, maxEntries, and AbortSignal cancellation (Tech Spec §40.1 & §40.6).
 */
export async function scanDirectoryBounded(options: ScanOptions): Promise<ScanResult> {
  const maxDepth = options.maxDepth ?? 16;
  const maxEntries = options.maxEntries ?? 10_000;
  const providerKind = options.providerKind ?? 'local_fs';
  const entries: ObservedFileEntry[] = [];
  let truncated = false;

  try {
    await fs.access(options.rootPath);
  } catch (err) {
    return {
      rootPath: options.rootPath,
      entries: [],
      truncated: false,
      unavailableReason: err instanceof Error ? err.message : 'Source root inaccessible'
    };
  }

  async function walk(currentDir: string, depth: number): Promise<void> {
    if (options.signal?.aborted) {
      truncated = true;
      return;
    }
    if (depth > maxDepth || entries.length >= maxEntries) {
      truncated = true;
      return;
    }

    const dirItems = await fs.readdir(currentDir, { withFileTypes: true });
    for (const item of dirItems) {
      if (options.signal?.aborted || entries.length >= maxEntries) {
        truncated = true;
        return;
      }

      const fullPath = path.join(currentDir, item.name);
      const relativePath = path.relative(options.rootPath, fullPath);

      try {
        const evidence = await extractFileIdentityEvidence(fullPath, providerKind);
        entries.push({
          relativePath,
          name: item.name,
          isDirectory: item.isDirectory(),
          evidence
        });
      } catch {
        // Skip transiently unreadable entries without crashing scan
        continue;
      }

      if (item.isDirectory()) {
        await walk(fullPath, depth + 1);
      }
    }
  }

  await walk(options.rootPath, 0);
  return { rootPath: options.rootPath, entries, truncated };
}
