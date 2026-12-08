import fs from 'node:fs';
import { SourceAvailabilityState } from '@cwos/domain';
import { ObservedFileEntry, matchObservedIdentity } from '../file-identity/file-identity';
import { scanDirectoryBounded } from '../scanning/scanner';

export interface WatchedSourceState {
  connectionId: string;
  rootPath: string;
  providerKind: 'local_fs' | 'nas_smb';
  lastEntries: ObservedFileEntry[];
  ambiguousNames: string[];
  availability: SourceAvailabilityState;
  lastReconciledAt: string;
}

/**
 * Combines fs.watch with explicit periodic reconciliation (Tech Spec §40.4):
 * SMB/NAS watcher events are not assumed reliable, so reconciliation checks live identity
 * and distinguishes temporarily unavailable roots from physically deleted files.
 */
export class SourceDirectoryMonitor {
  private readonly watchers = new Map<string, fs.FSWatcher>();
  private readonly states = new Map<string, WatchedSourceState>();

  async reconcileSource(
    connectionId: string,
    rootPath: string,
    providerKind: 'local_fs' | 'nas_smb' = 'local_fs'
  ): Promise<WatchedSourceState> {
    const prior = this.states.get(connectionId);
    const scan = await scanDirectoryBounded({ rootPath, providerKind });

    if (scan.unavailableReason) {
      const state: WatchedSourceState = {
        connectionId,
        rootPath,
        providerKind,
        lastEntries: prior?.lastEntries ?? [],
        ambiguousNames: [],
        availability: 'temporarily_unavailable',
        lastReconciledAt: new Date().toISOString()
      };
      this.states.set(connectionId, state);
      return state;
    }

    const ambiguousNames: string[] = [];
    if (prior) {
      for (const oldEntry of prior.lastEntries) {
        if (oldEntry.isDirectory) continue;
        const matchResult = matchObservedIdentity(oldEntry.evidence, scan.entries);
        if (matchResult.status === 'ambiguous') {
          ambiguousNames.push(oldEntry.name);
        }
      }
    }

    const state: WatchedSourceState = {
      connectionId,
      rootPath,
      providerKind,
      lastEntries: scan.entries,
      ambiguousNames,
      availability: ambiguousNames.length > 0 ? 'identity_ambiguous' : 'available',
      lastReconciledAt: new Date().toISOString()
    };
    this.states.set(connectionId, state);
    return state;
  }

  startWatching(connectionId: string, rootPath: string, onEvent: () => void): void {
    this.stopWatching(connectionId);
    try {
      const watcher = fs.watch(rootPath, { recursive: false }, () => {
        onEvent();
      });
      watcher.on('error', () => {
        // Watcher errors do not crash utility worker; reconciliation handles recovery
      });
      this.watchers.set(connectionId, watcher);
    } catch {
      // Unavailable mount handled gracefully during reconcileSource
    }
  }

  stopWatching(connectionId: string): void {
    const existing = this.watchers.get(connectionId);
    if (existing) {
      existing.close();
      this.watchers.delete(connectionId);
    }
  }

  stopAll(): void {
    for (const [id] of this.watchers) {
      this.stopWatching(id);
    }
  }
}
