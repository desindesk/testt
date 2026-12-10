import fs from 'node:fs/promises';
import path from 'node:path';
import { ObservedFileEntry, extractFileIdentityEvidence } from '../file-identity/file-identity';

export interface ScanOptions {
  rootPath: string;
  providerKind?: 'local_fs' | 'nas_smb';
  maxDepth?: number;
  maxEntries?: number;
  offset?: number;
  limit?: number;
  signal?: AbortSignal;
}

export interface ScanResult {
  rootPath: string;
  entries: ObservedFileEntry[];
  truncated: boolean;
  totalDiscovered: number;
  nextOffset: number | null;
  skippedUnsafeLinks: number;
  isIndividualFile?: boolean;
  unavailableReason?: string;
  unavailableCode?: string;
}

function isPathWithinRoot(canonicalRoot: string, candidatePath: string): boolean {
  const normRoot = process.platform === 'win32' ? canonicalRoot.toLowerCase() : canonicalRoot;
  const normCandidate = process.platform === 'win32' ? candidatePath.toLowerCase() : candidatePath;
  if (normCandidate === normRoot) {
    return true;
  }
  const withSep = normRoot.endsWith(path.sep) ? normRoot : `${normRoot}${path.sep}`;
  return normCandidate.startsWith(withSep);
}

/**
 * Bounded filesystem tree scanner running outside renderer & main event loops.
 * Enforces maxDepth, maxEntries, pagination, AbortSignal cancellation, individual file roots,
 * and strict symlink/junction containment checks (Phase 06 §6, §9; Tech Spec §40.1 & §40.6).
 */
export async function scanDirectoryBounded(options: ScanOptions): Promise<ScanResult> {
  const maxDepth = options.maxDepth ?? 16;
  const maxEntries = options.maxEntries ?? 10_000;
  const providerKind = options.providerKind ?? 'local_fs';
  const offset = Math.max(0, options.offset ?? 0);
  const limit = options.limit ?? maxEntries;
  const entries: ObservedFileEntry[] = [];
  let truncated = false;
  let skippedUnsafeLinks = 0;

  let canonicalRoot: string;
  let rootLstat;
  try {
    await fs.access(options.rootPath);
    rootLstat = await fs.lstat(options.rootPath);
    canonicalRoot = await fs.realpath(options.rootPath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | undefined)?.code ?? 'UNKNOWN';
    return {
      rootPath: options.rootPath,
      entries: [],
      truncated: false,
      totalDiscovered: 0,
      nextOffset: null,
      skippedUnsafeLinks: 0,
      unavailableReason: err instanceof Error ? err.message : 'Source root inaccessible',
      unavailableCode: code
    };
  }

  // Individual file selection without parent folder connection (§6, §9)
  if (!rootLstat.isDirectory()) {
    try {
      const evidence = await extractFileIdentityEvidence(options.rootPath, providerKind);
      const singleEntry: ObservedFileEntry = {
        relativePath: '',
        name: path.basename(options.rootPath),
        isDirectory: false,
        evidence
      };
      const paged = offset === 0 && limit > 0 ? [singleEntry] : [];
      return {
        rootPath: options.rootPath,
        entries: paged,
        truncated: false,
        totalDiscovered: 1,
        nextOffset: null,
        skippedUnsafeLinks: 0,
        isIndividualFile: true
      };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | undefined)?.code ?? 'UNKNOWN';
      return {
        rootPath: options.rootPath,
        entries: [],
        truncated: false,
        totalDiscovered: 0,
        nextOffset: null,
        skippedUnsafeLinks: 0,
        isIndividualFile: true,
        unavailableReason: err instanceof Error ? err.message : 'Source file inaccessible',
        unavailableCode: code
      };
    }
  }

  const visitedCanonicalDirs = new Set<string>([
    process.platform === 'win32' ? canonicalRoot.toLowerCase() : canonicalRoot
  ]);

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

      let entryLstat;
      try {
        entryLstat = await fs.lstat(fullPath);
      } catch {
        continue;
      }

      // Reject symlinks/junctions pointing outside authorized root or broken targets (§9)
      if (item.isSymbolicLink() || entryLstat.isSymbolicLink()) {
        try {
          const resolvedTarget = await fs.realpath(fullPath);
          if (!isPathWithinRoot(canonicalRoot, resolvedTarget)) {
            skippedUnsafeLinks += 1;
            continue;
          }
          const targetStat = await fs.stat(resolvedTarget);
          if (targetStat.isDirectory()) {
            const key =
              process.platform === 'win32' ? resolvedTarget.toLowerCase() : resolvedTarget;
            if (visitedCanonicalDirs.has(key)) {
              skippedUnsafeLinks += 1;
              continue;
            }
          }
        } catch {
          skippedUnsafeLinks += 1;
          continue;
        }
      }

      try {
        const evidence = await extractFileIdentityEvidence(fullPath, providerKind);
        const stat = await fs.stat(fullPath);
        entries.push({
          relativePath,
          name: item.name,
          isDirectory: stat.isDirectory(),
          evidence
        });

        if (stat.isDirectory()) {
          const nextCanonical = await fs.realpath(fullPath);
          const dirKey =
            process.platform === 'win32' ? nextCanonical.toLowerCase() : nextCanonical;
          if (!visitedCanonicalDirs.has(dirKey)) {
            visitedCanonicalDirs.add(dirKey);
            await walk(fullPath, depth + 1);
          }
        }
      } catch {
        // Skip transiently unreadable entries without crashing scan
        continue;
      }
    }
  }

  await walk(options.rootPath, 0);
  const sliced = entries.slice(offset, offset + limit);
  const nextOffset = offset + sliced.length < entries.length ? offset + sliced.length : null;
  return {
    rootPath: options.rootPath,
    entries: sliced,
    truncated,
    totalDiscovered: entries.length,
    nextOffset,
    skippedUnsafeLinks,
    isIndividualFile: false
  };
}
