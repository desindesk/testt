import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from './Button';
import { CloseIcon } from './Icons';
import {
  executeUndo,
  isTextEditingOrScopedUndoTarget,
  registerUndo
} from './UndoManager';

interface ToastMessage {
  id: number;
  text: string;
  undoId?: string;
  open?: { label: string; run: () => void };
}

let current: ToastMessage | null = null;
let lastId = 0;
const listeners = new Set<() => void>();
const set = (next: ToastMessage | null) => {
  current = next;
  listeners.forEach((run) => run());
};

/**
 * Short feedback at the bottom of the window. One at a time: ten seconds with Undo, five without.
 * When `undo` is provided, the operation is also registered with the shared session UndoManager
 * so Ctrl+Z / Cmd+Z continues to reverse the most recent eligible action even after the toast fades.
 */
export const showToast = (
  text: string,
  undo?: () => unknown,
  open?: ToastMessage['open'],
  options?: { undoneMessage?: string }
) => {
  const id = ++lastId;
  let undoId: string | undefined;
  if (undo) {
    undoId = registerUndo({
      id: `toast-undo-${id}`,
      label: text,
      undoneMessage: options?.undoneMessage,
      run: undo
    });
  }
  set({ id, text, undoId, open });
};

export const hideToast = () => set(null);

export const ToastHost: React.FC = () => {
  const toast = useSyncExternalStore(
    (run) => {
      listeners.add(run);
      return () => listeners.delete(run);
    },
    () => current
  );
  const [held, setHeld] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const id = toast?.id;

  useEffect(() => {
    if (id === undefined || held) return;
    const timer = window.setTimeout(
      () => {
        if (current?.id === id) set(null);
      },
      current?.undoId || current?.open ? 10_000 : 5_000
    );
    return () => window.clearTimeout(timer);
  }, [id, held]);

  // Universal Ctrl+Z (Windows/Linux) and Cmd+Z (macOS) reverses the most recent eligible operation.
  // Native text-editing Undo inside inputs, textareas, rich text editors, modals, and Board Studio is preserved.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.shiftKey ||
        event.altKey ||
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== 'z'
      ) {
        return;
      }
      if (isTextEditingOrScopedUndoTarget(event.target)) return;

      const activeUndoId = current?.undoId;
      event.preventDefault();
      if (activeUndoId) {
        set(null);
      }
      void executeUndo(activeUndoId, {
        onError: (message) => showToast(message),
        onSuccess: (message) => showToast(message)
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const triggerToastUndo = () => {
    if (!toast?.undoId || undoing) return;
    const targetId = toast.undoId;
    set(null);
    setUndoing(true);
    void executeUndo(targetId, {
      onError: (message) => showToast(message),
      onSuccess: (message) => showToast(message)
    }).finally(() => setUndoing(false));
  };

  return (
    // The live region stays in the page, so a screen reader announces what appears in it.
    <div
      role="status"
      className="cw-toast-region"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {toast ? (
        <div className="cw-toast" key={toast.id} data-testid="toast">
          <span>{toast.text}</span>
          {toast.open ? (
            <Button
              variant="ghost"
              onClick={() => {
                const { open } = toast;
                set(null);
                open?.run();
              }}
            >
              {toast.open.label}
            </Button>
          ) : null}
          {toast.undoId ? (
            <Button variant="ghost" data-testid="toast-undo-btn" disabled={undoing} onClick={triggerToastUndo}>
              Undo
            </Button>
          ) : null}
          <Button variant="ghost" aria-label="Dismiss" onClick={() => set(null)}>
            <CloseIcon size={14} />
          </Button>
        </div>
      ) : null}
    </div>
  );
};
