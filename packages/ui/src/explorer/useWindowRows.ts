import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

const EXTRA = 12;
/** Below this every row is drawn, so short lists behave like any other part of the page. */
export const DRAW_ALL = 150;

const COARSE = '(hover: none), (pointer: coarse)';
const finger = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(COARSE) : null);
/** Rows are 40 px, and 44 px where the pointer is a finger. */
export const useRowHeight = () => useSyncExternalStore(
  (run) => { const query = finger(); query?.addEventListener('change', run); return () => query?.removeEventListener('change', run); },
  () => finger()?.matches ?? false, () => false) ? 44 : 40;

function scrollerOf(node: HTMLElement): HTMLElement {
  for (let el = node.parentElement; el; el = el.parentElement) if (el.scrollHeight > el.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) return el;
  return document.documentElement;
}

/**
 * Draws only the rows near the visible part of a long list. Every row has the same height.
 * `hold` is a row that must stay, because something is being typed or chosen in it.
 */
export function useWindowRows(count: number, height: number, hold = -1) {
  const ref = useRef<HTMLDivElement>(null);
  const all = count <= DRAW_ALL;
  const [seen, setSeen] = useState({ start: 0, end: 60 });
  useLayoutEffect(() => {
    if (all) return;
    const measure = () => {
      const top = ref.current?.getBoundingClientRect().top;
      if (top === undefined) return;
      const start = Math.max(0, Math.floor(-top / height / EXTRA) * EXTRA - EXTRA);
      const end = Math.max(start + EXTRA, Math.ceil((window.innerHeight - top) / height / EXTRA) * EXTRA + EXTRA);
      setSeen((before) => (before.start === start && before.end === end ? before : { start, end }));
    };
    measure();
    document.addEventListener('scroll', measure, { capture: true, passive: true });
    window.addEventListener('resize', measure);
    return () => { document.removeEventListener('scroll', measure, { capture: true }); window.removeEventListener('resize', measure); };
  }, [all, height, count]);
  let start = all ? 0 : Math.min(seen.start, Math.max(0, count - EXTRA));
  let end = all ? count : Math.min(count, seen.end);
  if (hold >= 0 && hold < count) { start = Math.min(start, hold); end = Math.max(end, hold + 1); }
  /** Brings a row into view that may not be drawn yet, then runs `then`. */
  const reach = (index: number, then?: () => void) => {
    const box = ref.current;
    if (box && index >= 0) {
      const scroller = scrollerOf(box);
      const frame = scroller === document.documentElement ? 0 : scroller.getBoundingClientRect().top;
      scroller.scrollTop += box.getBoundingClientRect().top - frame + index * height - scroller.clientHeight / 2;
    }
    if (then) window.setTimeout(then, 60);
  };
  return { ref, start, end, before: start * height, after: (count - end) * height, reach };
}
