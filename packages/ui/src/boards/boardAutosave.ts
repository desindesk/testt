/**
 * Creative Work OS — Durable Board Autosave Queue & Honest Save-State Engine
 *
 * Guarantees:
 * - Persists pending incremental operations to scoped browser storage before network dispatch.
 * - Coalesces rapid updates to the same item/meta to avoid duplicate writes.
 * - Never claims "Synced" until the server promise resolves.
 * - Survives offline periods and flushes automatically on reconnect or Retry.
 * - Account/organisation isolated via `scopeKey` + `boardId`.
 */
export type BoardSaveStatus =
  | 'idle'
  | 'saving'
  | 'saved_locally'
  | 'synced'
  | 'offline_saved'
  | 'failed';

export type BoardQueuedOpInput =
  | { kind: 'update_item'; itemId: string; patch: Record<string, unknown> }
  | { kind: 'batch_update'; updates: Array<Record<string, unknown>> }
  | { kind: 'delete_item'; itemId: string }
  | { kind: 'update_meta'; patch: Record<string, unknown> };

export type BoardQueuedOp = BoardQueuedOpInput & { id: string; enqueuedAt: number };

export interface BoardAutosaveExecutors {
  onUpdateItem: (boardId: string, itemId: string, patch: Record<string, unknown>) => Promise<void>;
  onBatchUpdateItems: (boardId: string, updates: Array<Record<string, unknown>>) => Promise<void>;
  onDeleteItem: (boardId: string, itemId: string) => Promise<void>;
  onUpdateBoardMeta: (boardId: string, patch: Record<string, unknown>) => Promise<void>;
}

const STORAGE_PREFIX = 'cwos_board_autosave_queue_v1_';

export class BoardAutosaveQueue {
  private readonly storageKey: string;
  private readonly boardId: string;
  private queue: BoardQueuedOp[] = [];
  private flushing = false;
  private status: BoardSaveStatus = 'idle';
  private lastError: string | null = null;
  private readonly listeners = new Set<(status: BoardSaveStatus, pendingCount: number, error: string | null) => void>();

  constructor(scopeKey: string, boardId: string) {
    this.boardId = boardId;
    this.storageKey = `${STORAGE_PREFIX}${scopeKey}_${boardId}`;
    this.queue = this.load();
    if (this.queue.length > 0) {
      this.status = this.isOffline() ? 'offline_saved' : 'saved_locally';
    }
  }

  private isOffline(): boolean {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
  }

  private load(): BoardQueuedOp[] {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as BoardQueuedOp[]) : [];
    } catch {
      return [];
    }
  }

  private persist(): void {
    try {
      if (this.queue.length === 0) {
        localStorage.removeItem(this.storageKey);
      } else {
        localStorage.setItem(this.storageKey, JSON.stringify(this.queue));
      }
    } catch {
      // Storage quota full or unavailable — keep in-memory queue intact
    }
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener(this.status, this.queue.length, this.lastError);
    }
  }

  subscribe(listener: (status: BoardSaveStatus, pendingCount: number, error: string | null) => void): () => void {
    this.listeners.add(listener);
    listener(this.status, this.queue.length, this.lastError);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getPendingCount(): number {
    return this.queue.length;
  }

  getStatus(): BoardSaveStatus {
    return this.status;
  }

  enqueue(op: BoardQueuedOpInput, executors: BoardAutosaveExecutors): void {
    const stamped: BoardQueuedOp = {
      ...op,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      enqueuedAt: Date.now()
    } as BoardQueuedOp;

    // Coalesce consecutive updates to the same item or board metadata
    if (stamped.kind === 'update_item') {
      const existingIdx = this.queue.findIndex(
        (q) => q.kind === 'update_item' && q.itemId === stamped.itemId
      );
      if (existingIdx >= 0) {
        const prev = this.queue[existingIdx] as Extract<BoardQueuedOp, { kind: 'update_item' }>;
        this.queue[existingIdx] = {
          ...prev,
          patch: { ...prev.patch, ...stamped.patch },
          enqueuedAt: stamped.enqueuedAt
        };
      } else {
        this.queue.push(stamped);
      }
    } else if (stamped.kind === 'update_meta') {
      const existingIdx = this.queue.findIndex((q) => q.kind === 'update_meta');
      if (existingIdx >= 0) {
        const prev = this.queue[existingIdx] as Extract<BoardQueuedOp, { kind: 'update_meta' }>;
        this.queue[existingIdx] = {
          ...prev,
          patch: { ...prev.patch, ...stamped.patch },
          enqueuedAt: stamped.enqueuedAt
        };
      } else {
        this.queue.push(stamped);
      }
    } else if (stamped.kind === 'delete_item') {
      // Drop any pending updates for an item that is being deleted
      this.queue = this.queue.filter(
        (q) => !(q.kind === 'update_item' && q.itemId === stamped.itemId)
      );
      this.queue.push(stamped);
    } else {
      this.queue.push(stamped);
    }

    this.persist();
    this.lastError = null;
    this.status = this.isOffline() ? 'offline_saved' : 'saved_locally';
    this.notify();

    if (!this.isOffline()) {
      void this.flush(executors);
    }
  }

  async flush(executors: BoardAutosaveExecutors): Promise<boolean> {
    if (this.flushing) return true;
    if (this.queue.length === 0) return true;
    if (this.isOffline()) {
      this.status = 'offline_saved';
      this.notify();
      return false;
    }

    this.flushing = true;
    this.status = 'saving';
    this.lastError = null;
    this.notify();

    try {
      while (this.queue.length > 0) {
        const head = this.queue[0]!;
        if (head.kind === 'update_item') {
          await executors.onUpdateItem(this.boardId, head.itemId, head.patch);
        } else if (head.kind === 'batch_update') {
          await executors.onBatchUpdateItems(this.boardId, head.updates);
        } else if (head.kind === 'delete_item') {
          await executors.onDeleteItem(this.boardId, head.itemId);
        } else if (head.kind === 'update_meta') {
          await executors.onUpdateBoardMeta(this.boardId, head.patch);
        }
        this.queue.shift();
        this.persist();
      }
      this.status = 'synced';
      this.lastError = null;
      this.notify();
      return true;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Unable to sync changes';
      this.status = this.isOffline() ? 'offline_saved' : 'failed';
      this.notify();
      return false;
    } finally {
      this.flushing = false;
    }
  }
}

export function formatBoardSaveStatus(status: BoardSaveStatus): string | null {
  switch (status) {
    case 'saving':
      return 'Saving…';
    case 'saved_locally':
      return 'Saved locally';
    case 'synced':
      return 'Synced';
    case 'offline_saved':
      return 'Offline — Saved locally';
    case 'failed':
      return 'Sync failed — Retry';
    default:
      return null;
  }
}
