import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SourceAvailabilityState } from '@cwos/domain';
import { ObservedFileEntry, indexObserved, matchObservedIdentity } from '../file-identity/file-identity';
import { scanDirectoryBounded } from '../scanning/scanner';

export interface WatchedSourceState {
  connectionId: string;
  rootPath: string;
  providerKind: 'local_fs' | 'nas_smb';
  lastEntries: ObservedFileEntry[];
  ambiguousNames: string[];
  deletedNames: string[];
  renamedMappings: Array<{ previousName: string; currentName: string; relativePath: string }>;
  availability: SourceAvailabilityState;
  checkpoint: string;
  lastReconciledAt: string;
}

function computeCheckpoint(entries: readonly ObservedFileEntry[]): string {
  const hash = crypto.createHash('sha256');
  const sorted = [...entries].sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  for (const e of sorted) {
    hash.update(
      `${e.relativePath}|${e.evidence.osInode ?? ''}|${e.evidence.sizeBytes ?? ''}|${e.evidence.headerSha256 ?? ''};`
    );
  }
  return hash.digest('hex').slice(0, 24);
}

/**
 * Combines fs.watch with explicit bounded periodic reconciliation (Phase 06 §10; Tech Spec §40.4):
 * - SMB/NAS watcher events are not assumed complete, so reconciliation recovers from missed events,
 *   sleep/resume, and restart using verified identity evidence.
 * - Distinguishes storage/drive outages and permission revocations from physically deleted files.
 */
export class SourceDirectoryMonitor {
  private readonly watchers = new Map<string, fs.FSWatcher>();
  private readonly states = new Map<string, WatchedSourceState>();
  private readonly periodicTimers = new Map<string, ReturnType<typeof setInterval>>();

  async reconcileSource(
    connectionId: string,
    rootPath: string,
    providerKind: 'local_fs' | 'nas_smb' = 'local_fs'
  ): Promise<WatchedSourceState> {
    const prior = this.states.get(connectionId);
    const scan = await scanDirectoryBounded({ rootPath, providerKind });

    if (scan.unavailableReason) {
      let availability: SourceAvailabilityState = 'temporarily_unavailable';
      if (scan.unavailableCode === 'EACCES' || scan.unavailableCode === 'EPERM') {
        availability = 'permission_revoked';
      } else if (scan.unavailableCode === 'ENOENT' || scan.unavailableCode === 'ENOTDIR') {
        // Distinguish unreachable drive/mount volume vs isolated missing file while parent mount exists
        const parentExists = fs.existsSync(path.dirname(rootPath));
        availability = !parentExists || providerKind === 'nas_smb'
          ? 'storage_unavailable'
          : scan.isIndividualFile
            ? 'physically_deleted'
            : 'temporarily_unavailable';
      }

      const state: WatchedSourceState = {
        connectionId,
        rootPath,
        providerKind,
        lastEntries: prior?.lastEntries ?? [],
        ambiguousNames: [],
        deletedNames: [],
        renamedMappings: [],
        availability,
        checkpoint: prior?.checkpoint ?? 'unavailable',
        lastReconciledAt: new Date().toISOString()
      };
      this.states.set(connectionId, state);
      return state;
    }

    const ambiguousNames: string[] = [];
    const deletedNames: string[] = [];
    const renamedMappings: Array<{ previousName: string; currentName: string; relativePath: string }> = [];

    if (prior) {
      const seen = indexObserved(scan.entries);
      for (const oldEntry of prior.lastEntries) {
        if (oldEntry.isDirectory) continue;
        const matchResult = matchObservedIdentity(oldEntry.evidence, seen);
        if (matchResult.status === 'ambiguous') {
          ambiguousNames.push(oldEntry.name);
        } else if (matchResult.status === 'absent') {
          deletedNames.push(oldEntry.name);
        } else if (
          matchResult.status === 'certain' &&
          (matchResult.match.name !== oldEntry.name ||
            matchResult.match.relativePath !== oldEntry.relativePath)
        ) {
          renamedMappings.push({
            previousName: oldEntry.name,
            currentName: matchResult.match.name,
            relativePath: matchResult.match.relativePath
          });
        }
      }
    }

    const availability: SourceAvailabilityState =
      ambiguousNames.length > 0
        ? 'identity_ambiguous'
        : scan.entries.length === 0 && deletedNames.length > 0 && prior?.lastEntries.length === 1 && scan.isIndividualFile
          ? 'physically_deleted'
          : 'available';

    const state: WatchedSourceState = {
      connectionId,
      rootPath,
      providerKind,
      lastEntries: scan.entries,
      ambiguousNames,
      deletedNames,
      renamedMappings,
      availability,
      checkpoint: computeCheckpoint(scan.entries),
      lastReconciledAt: new Date().toISOString()
    };
    this.states.set(connectionId, state);
    return state;
  }

  async reconcileAll(): Promise<WatchedSourceState[]> {
    const results: WatchedSourceState[] = [];
    for (const [connectionId, state] of this.states) {
      results.push(await this.reconcileSource(connectionId, state.rootPath, state.providerKind));
    }
    return results;
  }

  startWatching(
    connectionId: string,
    rootPath: string,
    onEvent: () => void,
    reconcileIntervalMs?: number
  ): void {
    this.stopWatching(connectionId);
    try {
      const supportsRecursive = process.platform === 'win32' || process.platform === 'darwin';
      const watcher = fs.watch(rootPath, { recursive: supportsRecursive }, () => {
        onEvent();
      });
      watcher.on('error', () => {
        // Watcher errors do not crash utility worker; periodic reconciliation handles recovery
      });
      this.watchers.set(connectionId, watcher);
    } catch {
      // Unavailable mount handled gracefully during reconcileSource
    }

    if (reconcileIntervalMs && reconcileIntervalMs >= 100) {
      const timer = setInterval(() => {
        const current = this.states.get(connectionId);
        void this.reconcileSource(
          connectionId,
          rootPath,
          current?.providerKind ?? 'local_fs'
        ).then(() => onEvent());
      }, reconcileIntervalMs);
      if (typeof timer.unref === 'function') {
        timer.unref();
      }
      this.periodicTimers.set(connectionId, timer);
    }
  }

  stopWatching(connectionId: string): void {
    const existing = this.watchers.get(connectionId);
    if (existing) {
      existing.close();
      this.watchers.delete(connectionId);
    }
    const timer = this.periodicTimers.get(connectionId);
    if (timer) {
      clearInterval(timer);
      this.periodicTimers.delete(connectionId);
    }
  }

  stopAll(): void {
    for (const id of new Set([...this.watchers.keys(), ...this.periodicTimers.keys()])) {
      this.stopWatching(id);
    }
  }
}
