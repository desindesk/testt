/**
 * Shared application-wide Undo manager (§14 Universal Ctrl+Z / Cmd+Z Undo).
 *
 * - Stores eligible reversible user operations across modules for the active account session.
 * - Executes the most recent eligible Undo operation once (guarded against duplicate invocation).
 * - Preserves native Ctrl+Z / Cmd+Z inside text inputs, textareas, contenteditable editors,
 *   open modal dialogs, and the Visual Board Studio canvas.
 * - Clears history on account sign-out / workspace switch to prevent cross-account reversal.
 * - Callbacks execute real authoritative API operations so live permissions and conflicts are
 *   always re-checked server-side before state changes.
 */

export interface UndoRegistration {
  id?: string;
  /** Short description of the action that can be undone (e.g. "Section created"). */
  label: string;
  /** Optional message shown if the callback itself does not surface a toast. */
  undoneMessage?: string;
  /** Async or sync reversal operation. Throw on failure to surface an error message. */
  run: () => unknown;
}

interface StoredUndoEntry {
  id: string;
  label: string;
  undoneMessage?: string;
  run: () => unknown;
  createdAt: number;
}

const MAX_UNDO_ENTRIES = 25;

let stack: StoredUndoEntry[] = [];
let executing = false;
let seq = 0;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((fn) => fn());
}

export function registerUndo(entry: UndoRegistration): string {
  const id = entry.id ?? `undo-${++seq}`;
  // Avoid stacking duplicate id entries.
  stack = stack.filter((item) => item.id !== id);
  stack = [
    ...stack.slice(-(MAX_UNDO_ENTRIES - 1)),
    {
      id,
      label: entry.label,
      undoneMessage: entry.undoneMessage,
      run: entry.run,
      createdAt: Date.now()
    }
  ];
  notify();
  return id;
}

export function removeUndoById(id: string): void {
  const next = stack.filter((item) => item.id !== id);
  if (next.length !== stack.length) {
    stack = next;
    notify();
  }
}

export function clearUndoHistory(): void {
  if (stack.length > 0) {
    stack = [];
    notify();
  }
}

export function peekUndo(): Readonly<Pick<StoredUndoEntry, 'id' | 'label' | 'createdAt'>> | null {
  const top = stack[stack.length - 1];
  return top ? { id: top.id, label: top.label, createdAt: top.createdAt } : null;
}

export function getUndoCount(): number {
  return stack.length;
}

export function isUndoExecuting(): boolean {
  return executing;
}

export function subscribeUndo(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Returns true if the keyboard event originates from a text-editing surface,
 * an open modal dialog, or Visual Board Studio (which owns its own canvas undo stack).
 */
export function isTextEditingOrScopedUndoTarget(target: EventTarget | null): boolean {
  const el = target instanceof HTMLElement ? target : null;
  if (el) {
    if (
      el.tagName === 'INPUT' ||
      el.tagName === 'TEXTAREA' ||
      el.isContentEditable ||
      Boolean(el.closest('input, textarea, [contenteditable="true"], [contenteditable=""], [role="textbox"], .ProseMirror, .ql-editor'))
    ) {
      return true;
    }
  }
  if (typeof document !== 'undefined') {
    if (document.querySelector('[data-testid="visual-board-studio"]')) return true;
    const openModal = document.querySelector('.ant-modal-wrap:not([style*="display: none"])');
    if (openModal) return true;
  }
  return false;
}

export interface ExecuteUndoOptions {
  onError?: (message: string) => void;
  onSuccess?: (message: string) => void;
}

/**
 * Executes a specific registered Undo entry (or the most recent entry if `id` is omitted).
 * Prevents concurrent/duplicate execution and always pops before running.
 */
export async function executeUndo(
  id?: string,
  options?: ExecuteUndoOptions
): Promise<{ ok: boolean; error?: string }> {
  if (executing) return { ok: false };
  const index = id
    ? stack.findIndex((item) => item.id === id)
    : stack.length - 1;
  if (index < 0) return { ok: false };

  const [entry] = stack.splice(index, 1);
  if (!entry) return { ok: false };
  executing = true;
  notify();

  try {
    await entry.run();
    if (entry.undoneMessage && options?.onSuccess) {
      options.onSuccess(entry.undoneMessage);
    }
    return { ok: true };
  } catch (cause) {
    const message =
      cause instanceof Error && cause.message.trim()
        ? cause.message
        : 'Could not undo that change.';
    options?.onError?.(message);
    return { ok: false, error: message };
  } finally {
    executing = false;
    notify();
  }
}
