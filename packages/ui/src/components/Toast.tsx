import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from './Button';
import { CloseIcon } from './Icons';

interface ToastMessage { id: number; text: string; undo?: () => unknown; open?: { label: string; run: () => void } }
let current: ToastMessage | null = null;
let lastId = 0;
const listeners = new Set<() => void>();
const set = (next: ToastMessage | null) => { current = next; listeners.forEach((run) => run()); };

/** Short feedback at the bottom of the window. One at a time: ten seconds with Undo, five without. */
export const showToast = (text: string, undo?: () => unknown, open?: ToastMessage['open']) => set({ id: ++lastId, text, undo, open });
export const hideToast = () => set(null);

export const ToastHost: React.FC = () => {
  const toast = useSyncExternalStore((run) => { listeners.add(run); return () => listeners.delete(run); }, () => current);
  const [held, setHeld] = useState(false);
  const id = toast?.id;
  useEffect(() => {
    if (id === undefined || held) return;
    const timer = window.setTimeout(() => { if (current?.id === id) set(null); }, current?.undo || current?.open ? 10_000 : 5_000);
    return () => window.clearTimeout(timer);
  }, [id, held]);
  // Ctrl or Cmd+Z takes back what this message offers. Text fields keep their own undo.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (!current?.undo || event.defaultPrevented || event.repeat || event.shiftKey || event.altKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z'
        || target?.closest('input, textarea, [contenteditable="true"], [role="textbox"]') || document.querySelector('[data-testid="visual-board-studio"]')) return;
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
    <div role="status" className="cw-toast-region" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      {toast ? (
        <div className="cw-toast" key={toast.id} data-testid="toast">
          <span>{toast.text}</span>
          {toast.open ? <Button variant="ghost" onClick={() => { const { open } = toast; set(null); open?.run(); }}>{toast.open.label}</Button> : null}
          {toast.undo ? <Button variant="ghost" onClick={() => { const { undo } = toast; set(null); void undo?.(); }}>Undo</Button> : null}
          <Button variant="ghost" aria-label="Dismiss" onClick={() => set(null)}><CloseIcon size={14} /></Button>
        </div>
      ) : null}
    </div>
  );
};
