import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';

const CONTROLS = 'button, a[href], input, select, textarea, [role="checkbox"], [tabindex]';
/** Menus and pickers that open inside a row keep their own keys and tab stops. */
const INSIDE_LAYER = '.cw-menu-panel, .cw-stage-picker, [role="menu"], [role="listbox"], [role="dialog"]';

/** The tile above or below, the nearest one across. */
function beside(all: HTMLElement[], from: HTMLElement, down: 1 | -1): HTMLElement | undefined {
  const here = from.getBoundingClientRect();
  const [middle, half] = [here.left + here.width / 2, here.height / 2];
  let best: { row: HTMLElement; score: number } | undefined;
  for (const row of all) {
    const box = row.getBoundingClientRect();
    const away = (box.top + box.height / 2 - here.top - half) * down;
    if (away < Math.min(half, box.height / 2)) continue;
    const score = away * 1000 + Math.abs(box.left + box.width / 2 - middle);
    if (!best || score < best.score) best = { row, score };
  }
  return best?.row;
}

/**
 * Keys for a list of rows, as in Explorer, Finder and mail. The list is one tab stop. Up, Down, Home and End move by
 * row, Right and Left move through the controls of a row, and Escape goes from a control back to its row.
 * With `tiles` the rows stand side by side: all four arrows move between them, and Tab goes into the controls of one.
 * Put the returned props on the element that holds the rows, and `data-row` with a stable name on each row.
 */
export function useRowKeys<T extends HTMLElement = HTMLDivElement>(onMove?: (row: HTMLElement, event: KeyboardEvent<HTMLElement>) => void, tiles = false) {
  const ref = useRef<T>(null);
  const active = useRef<string | null>(null);
  const rows = () => Array.from(ref.current?.querySelectorAll<HTMLElement>('[data-row]') ?? []);
  const controls = (row: HTMLElement) => Array.from(row.querySelectorAll<HTMLElement>(CONTROLS))
    .filter((el) => !el.closest(INSIDE_LAYER) && !(el as HTMLButtonElement).disabled);

  const arrange = () => {
    const all = rows();
    const stop = all.find((row) => row.dataset.row === active.current) ?? all[0];
    for (const row of all) {
      row.tabIndex = row === stop ? 0 : -1;
      for (const control of controls(row)) control.tabIndex = tiles && row === stop ? 0 : -1;
    }
  };
  useLayoutEffect(arrange);

  return {
    ref,
    onFocus: (event: React.FocusEvent<HTMLElement>) => {
      const row = (event.target as HTMLElement).closest<HTMLElement>('[data-row]');
      if (!row || active.current === row.dataset.row) return;
      active.current = row.dataset.row ?? null;
      arrange();
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const target = event.target as HTMLElement;
      const row = target.closest<HTMLElement>('[data-row]');
      if (!row || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || target.closest(INSIDE_LAYER)) return;
      if (target !== row && target.matches('input:not([type="checkbox"]), textarea, select, [contenteditable="true"], [role="combobox"]')) return;
      const all = rows();
      const at = all.indexOf(row);
      if (tiles && target !== row && event.key.startsWith('Arrow')) return;
      const next = tiles && (event.key === 'ArrowDown' || event.key === 'ArrowUp') ? beside(all, row, event.key === 'ArrowDown' ? 1 : -1)
        : event.key === 'ArrowDown' || (tiles && event.key === 'ArrowRight') ? all[at + 1] : event.key === 'ArrowUp' || (tiles && event.key === 'ArrowLeft') ? all[at - 1]
        : event.key === 'Home' ? all[0] : event.key === 'End' ? all.at(-1) : undefined;
      if (['ArrowDown', 'ArrowUp', 'Home', 'End', ...(tiles ? ['ArrowLeft', 'ArrowRight'] : [])].includes(event.key)) {
        event.preventDefault();
        if (!next) return;
        next.focus();
        next.scrollIntoView({ block: 'nearest' });
        onMove?.(next, event);
        return;
      }
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        const list = [row, ...controls(row)];
        const to = list[list.indexOf(target) + (event.key === 'ArrowRight' ? 1 : -1)];
        if (!to) return;
        event.preventDefault();
        to.focus();
      } else if (event.key === 'Escape' && target !== row) {
        event.preventDefault();
        event.stopPropagation();
        row.focus();
      }
    }
  };
}
