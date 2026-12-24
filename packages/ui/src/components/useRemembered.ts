import { useRef, useState } from 'react';

const kept = new Map<string, unknown>();
/** Forget every remembered place, for example at sign out. */
export const forgetPlaces = () => kept.clear();

/** State that is still there when the person comes back to the page during this visit (UX-117). Nothing is stored on the device. */
export function useRemembered<T>(key: string, initial: T | (() => T)): [T, (next: T | ((current: T) => T)) => void] {
  const read = () => (kept.has(key) ? (kept.get(key) as T) : typeof initial === 'function' ? (initial as () => T)() : initial);
  const [state, setState] = useState(() => ({ key, value: read() }));
  // Another folder or Project has its own value, from the first moment it shows.
  const current = state.key === key ? state : { key, value: read() };
  if (current !== state) setState(current);
  return [current.value, (next) => setState((before) => {
    const from = before.key === key ? before.value : read();
    const value = typeof next === 'function' ? (next as (current: T) => T)(from) : next;
    kept.set(key, value);
    return { key, value };
  })];
}

/** Keeps how far an area was scrolled, for each place. Put the result on the scrolling element. */
export function useRememberedScroll(key: string) {
  const at = useRef<string | null>(null);
  const element = useRef<HTMLElement | null>(null);
  const restore = (node: HTMLElement | null) => {
    element.current = node;
    if (!node || at.current === key) return;
    at.current = key;
    node.scrollTop = (kept.get(`scroll:${key}`) as number | undefined) ?? 0;
  };
  return { ref: restore, onScroll: () => { if (element.current && at.current === key) kept.set(`scroll:${key}`, element.current.scrollTop); } };
}
