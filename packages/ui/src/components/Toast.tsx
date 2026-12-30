import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from './Button';
import { CheckIcon, CloseIcon } from './Icons';

export type ToastTone = 'info' | 'success' | 'warning' | 'error' | 'progress' | 'offline' | 'sync';

export interface ToastOptions {
  tone?: ToastTone;
  /** Keep visible until dismissed (e.g. critical actionable errors or active progress). */
  persistent?: boolean;
  /** Optional deduplication key; defaults to message text. */
  dedupeKey?: string;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: ToastTone;
  persistent: boolean;
  dedupeKey: string;
  timestamp: number;
  undo?: () => unknown;
  open?: { label: string; run: () => void };
}

let current: ToastMessage | null = null;
let lastId = 0;
const listeners = new Set<() => void>();
const set = (next: ToastMessage | null) => {
  current = next;
  listeners.forEach((run) => run());
};

function inferTone(text: string, undo?: () => unknown): ToastTone {
  const lower = text.toLowerCase();
  if (lower.includes('failed') || lower.includes('error') || lower.includes('could not') || lower.includes('unable to')) {
    return 'error';
  }
  if (lower.includes('offline')) return 'offline';
  if (lower.includes('sync')) return 'sync';
  if (lower.includes('warning') || lower.includes('restricted')) return 'warning';
  if (
    undo ||
    lower.includes('saved') ||
    lower.includes('created') ||
    lower.includes('restored') ||
    lower.includes('archived') ||
    lower.includes('deleted') ||
    lower.includes('completed') ||
    lower.includes('pinned') ||
    lower.includes('copied') ||
    lower.includes('updated')
  ) {
    return 'success';
  }
  return 'info';
}

/**
 * Short feedback at the bottom of the window.
 * Deduplicates rapid identical messages, supports Undo (Ctrl/Cmd+Z),
 * and keeps critical errors readable.
 */
export const showToast = (
  text: string,
  undo?: () => unknown,
  open?: ToastMessage['open'],
  options?: ToastOptions
) => {
  const now = Date.now();
  const dedupeKey = options?.dedupeKey ?? text;
  if (current && current.dedupeKey === dedupeKey && now - current.timestamp < 1500) {
    return;
  }
  const tone = options?.tone ?? inferTone(text, undo);
  const persistent = options?.persistent ?? (tone === 'progress' || (tone === 'error' && Boolean(open)));
  set({ id: ++lastId, text, tone, persistent, dedupeKey, timestamp: now, undo, open });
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
  const id = toast?.id;

  useEffect(() => {
    if (id === undefined || held || toast?.persistent) return;
    const duration = toast?.tone === 'error' ? 8_000 : toast?.undo || toast?.open ? 10_000 : 5_000;
    const timer = window.setTimeout(() => {
      if (current?.id === id) set(null);
    }, duration);
    return () => window.clearTimeout(timer);
  }, [id, held, toast?.persistent, toast?.tone, toast?.undo, toast?.open]);

  // Ctrl or Cmd+Z takes back what this message offers. Text fields and Boards keep their own undo.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (
        !current?.undo ||
        event.defaultPrevented ||
        event.repeat ||
        event.shiftKey ||
        event.altKey ||
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== 'z' ||
        target?.closest('input, textarea, [contenteditable="true"], [role="textbox"]') ||
        document.querySelector('[data-testid="visual-board-studio"]')
      ) {
        return;
      }
      event.preventDefault();
      const { undo } = current;
      set(null);
      void undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    // The live region stays in the page, so a screen reader announces what appears in it.
    <div
      role="status"
      aria-live={toast?.tone === 'error' ? 'assertive' : 'polite'}
      className="cw-toast-region"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {toast ? (
        <div className="cw-toast" key={toast.id} data-testid="toast" data-tone={toast.tone}>
          {toast.tone === 'success' ? (
            <span className="cw-toast-icon" aria-hidden="true">
              <CheckIcon size={14} />
            </span>
          ) : toast.tone === 'sync' || toast.tone === 'progress' ? (
            <span className="cw-sync-dot" aria-hidden="true" />
          ) : null}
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
          {toast.undo ? (
            <Button
              variant="ghost"
              onClick={() => {
                const { undo } = toast;
                set(null);
                void undo?.();
              }}
            >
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
