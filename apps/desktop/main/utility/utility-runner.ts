import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SafeFileOperationInput, SafeFileOperationOutcome } from '../../utility/file-operations/executor';
import type { WatchedSourceState } from '../../utility/monitoring/monitor';
import type { ScanOptions, ScanResult } from '../../utility/scanning/scanner';
import { UtilityWorkerRequest, UtilityWorkerResponse, handleUtilityRequest } from '../../utility/worker-entry';

export interface UtilityProcessLike {
  postMessage(message: unknown): void;
  on(event: 'message', listener: (message: unknown) => void): this;
  on(event: 'exit', listener: (code: number) => void): this;
  kill(): boolean;
}

export interface UtilityProcessForker {
  fork(modulePath: string, args?: string[], options?: { serviceName?: string }): UtilityProcessLike;
}

/**
 * Bounded utility worker coordinator for scanning, monitoring reconciliation, and physical operations.
 * Uses Electron `utilityProcess.fork(...)` when available in packaged/dev Electron main,
 * and falls back cleanly to in-process `handleUtilityRequest(...)` inside headless Vitest unit runs.
 */
export class UtilityWorkerCoordinator {
  private worker: UtilityProcessLike | null = null;
  private readonly pending = new Map<
    string,
    { resolve: (val: unknown) => void; reject: (err: Error) => void; timer: ReturnType<typeof setTimeout> | undefined }
  >();
  private shuttingDown = false;

  constructor(
    private readonly workerEntryPath: string = path.resolve(__dirname, '../../utility/worker-entry.js'),
    private readonly forker?: UtilityProcessForker,
    private readonly requestTimeoutMs = 30_000
  ) {}

  private ensureWorker(): UtilityProcessLike | null {
    if (this.shuttingDown || !this.forker || !fs.existsSync(this.workerEntryPath)) {
      return null;
    }
    if (this.worker) {
      return this.worker;
    }

    const child = this.forker.fork(this.workerEntryPath, [], {
      serviceName: 'cwos-file-connection-utility'
    });

    child.on('message', (raw) => {
      const resp = raw as UtilityWorkerResponse;
      if (!resp || typeof resp.id !== 'string') return;
      const waiter = this.pending.get(resp.id);
      if (!waiter) return;
      clearTimeout(waiter.timer);
      this.pending.delete(resp.id);
      if (resp.ok) {
        waiter.resolve(resp.result);
      } else {
        waiter.reject(new Error(resp.error));
      }
    });

    child.on('exit', () => {
      this.worker = null;
      for (const [id, waiter] of this.pending) {
        clearTimeout(waiter.timer);
        waiter.reject(new Error('Utility worker exited unexpectedly'));
        this.pending.delete(id);
      }
    });

    this.worker = child;
    return child;
  }

  private async dispatch<T>(req: UtilityWorkerRequest): Promise<T> {
    const child = this.ensureWorker();
    if (!child) {
      const resp = await handleUtilityRequest(req);
      if (!resp.ok) {
        throw new Error(resp.error);
      }
      return resp.result as T;
    }

    return new Promise<T>((resolve, reject) => {
      // Copying a large folder takes as long as it takes. Giving up on it here would report a failure while it still runs.
      const timer = req.kind === 'execute_file_op' ? undefined : setTimeout(() => {
        this.pending.delete(req.id);
        child.postMessage({ id: crypto.randomUUID(), kind: 'cancel', targetRequestId: req.id });
        reject(new Error(`Utility worker timed out after ${this.requestTimeoutMs}ms`));
      }, this.requestTimeoutMs);
      if (typeof timer?.unref === 'function') {
        timer.unref();
      }
      this.pending.set(req.id, {
        resolve: resolve as (val: unknown) => void,
        reject,
        timer
      });
      child.postMessage(req);
    });
  }

  async scanBounded(options: Omit<ScanOptions, 'signal'>): Promise<ScanResult> {
    return this.dispatch<ScanResult>({
      id: crypto.randomUUID(),
      kind: 'scan',
      rootPath: options.rootPath,
      providerKind: options.providerKind,
      maxEntries: options.maxEntries,
      maxDepth: options.maxDepth,
      offset: options.offset,
      limit: options.limit
    });
  }

  async reconcileSource(
    connectionId: string,
    rootPath: string,
    providerKind: 'local_fs' | 'nas_smb' = 'local_fs'
  ): Promise<WatchedSourceState> {
    return this.dispatch<WatchedSourceState>({
      id: crypto.randomUUID(),
      kind: 'reconcile',
      connectionId,
      rootPath,
      providerKind
    });
  }

  async executeFileOp(input: SafeFileOperationInput): Promise<SafeFileOperationOutcome> {
    if (input.trashItem) {
      // Host trash callback cannot cross process boundary; execute with explicit host callback
      const resp = await handleUtilityRequest({
        id: crypto.randomUUID(),
        kind: 'execute_file_op',
        input
      });
      if (!resp.ok) {
        throw new Error(resp.error);
      }
      return resp.result as SafeFileOperationOutcome;
    }
    return this.dispatch<SafeFileOperationOutcome>({
      id: crypto.randomUUID(),
      kind: 'execute_file_op',
      input
    });
  }

  async shutdown(): Promise<void> {
    this.shuttingDown = true;
    for (const [id, waiter] of this.pending) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error('Utility worker shutting down'));
      this.pending.delete(id);
    }
    if (this.worker) {
      try {
        this.worker.postMessage({ id: crypto.randomUUID(), kind: 'shutdown' });
      } catch {
        // ignore send errors during teardown
      }
      this.worker.kill();
      this.worker = null;
    } else {
      await handleUtilityRequest({ id: crypto.randomUUID(), kind: 'shutdown' }).catch(() => undefined);
    }
  }
}
