import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';

/** What the search field of the header looks through. A page with a list of its own gives this. */
export interface HeaderSearch {
  label: string;
  value: string;
  testId: string;
  onChange: (next: string) => void;
}

let current: HeaderSearch | null = null;
const listeners = new Set<() => void>();
const show = (next: HeaderSearch | null) => { current = next; for (const run of listeners) run(); };
const listen = (run: () => void) => { listeners.add(run); return () => { listeners.delete(run); }; };

/** The search of the open page. Null where the page has none, and the field then searches everything. */
export const useHeaderSearch = () => useSyncExternalStore(listen, () => current, () => null);

/** Puts the search of a page into the header, for as long as the page is open. Null while the page shows nothing to look through. */
export function useProvideHeaderSearch(search: HeaderSearch | null) {
  const { label = '', value = '', testId = '' } = search ?? {};
  const given = Boolean(search);
  const change = useRef(search?.onChange);
  change.current = search?.onChange;
  useLayoutEffect(() => {
    if (!given) return;
    const mine = { label, value, testId, onChange: (next: string) => change.current?.(next) };
    show(mine);
    return () => { if (current === mine) show(null); };
  }, [given, label, value, testId]);
}

export const focusHeaderSearch = () => document.getElementById('cw-header-search')?.focus();
