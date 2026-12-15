import { useEffect, useRef, useState } from 'react';

export type DropEffect = 'move' | 'copy' | 'link';

const EDGE = 48;
const STEP = 18;

/** Scrolls the nearest scrolling area while an item is held near its top or bottom edge. */
function scrollNearEdge(event: DragEvent) {
  for (let node = event.target as HTMLElement | null; node; node = node.parentElement) {
    const root = node === document.documentElement || node === document.body;
    if (!root && !(node.scrollHeight > node.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(node).overflowY))) continue;
    const box = root ? { top: 0, bottom: window.innerHeight } : node.getBoundingClientRect();
    const by = event.clientY < box.top + EDGE ? -STEP : event.clientY > box.bottom - EDGE ? STEP : 0;
    if (by) (root ? document.documentElement : node).scrollBy(0, by);
    return;
  }
}

/**
 * Drag and drop for records already in the app. `decide` says what a drop would do, or null when it is not allowed,
 * and the target shows that before anything is released. Nothing happens until the drop itself.
 * Every use must also offer the same action from a menu or keyboard command.
 */
export function useItemDrag<T>() {
  const [over, setOver] = useState<{ key: string; effect: DropEffect | null } | null>(null);
  const [active, setActive] = useState(false);
  const items = useRef<T[]>([]);

  useEffect(() => {
    if (!active) return;
    document.addEventListener('dragover', scrollNearEdge);
    return () => document.removeEventListener('dragover', scrollNearEdge);
  }, [active]);

  const end = () => { items.current = []; setActive(false); setOver(null); };

  return {
    active,
    source: (enabled: boolean, pick: () => T[], allowed: 'move' | 'copyMove' = 'move') => ({
      draggable: enabled,
      onDragStart: (event: React.DragEvent<HTMLElement>) => {
        if (!enabled) return;
        event.stopPropagation();
        items.current = pick();
        event.dataTransfer.effectAllowed = allowed;
        // Firefox needs some data. It names nothing, because other applications can read it.
        event.dataTransfer.setData('application/x-cwos-item', '1');
        if (items.current.length > 1) {
          const badge = document.createElement('div');
          badge.className = 'cw-drag-count';
          badge.textContent = `${items.current.length} items`;
          document.body.append(badge);
          event.dataTransfer.setDragImage(badge, 12, 12);
          window.setTimeout(() => badge.remove());
        }
        // After the browser has taken the drag image; changing the page during dragstart can cancel the drag.
        window.setTimeout(() => setActive(items.current.length > 0));
      },
      onDragEnd: end
    }),
    target: (key: string, decide: (dragged: T[], event: React.DragEvent) => DropEffect | null, onDrop: (dragged: T[], effect: DropEffect) => void) => ({
      'data-drop': over?.key === key ? (over.effect ? 'valid' : 'invalid') : undefined,
      onDragOver: (event: React.DragEvent<HTMLElement>) => {
        if (items.current.length === 0) return;
        event.stopPropagation();
        const effect = decide(items.current, event);
        event.dataTransfer.dropEffect = effect ?? 'none';
        // Without preventDefault the browser shows "not allowed" and refuses the drop.
        if (effect) event.preventDefault();
        if (over?.key !== key || over.effect !== effect) setOver({ key, effect });
      },
      onDragLeave: (event: React.DragEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver((current) => (current?.key === key ? null : current));
      },
      onDrop: (event: React.DragEvent<HTMLElement>) => {
        if (items.current.length === 0) return;
        event.preventDefault();
        event.stopPropagation();
        const dragged = items.current;
        const effect = decide(dragged, event);
        end();
        if (effect) onDrop(dragged, effect);
      }
    })
  };
}
