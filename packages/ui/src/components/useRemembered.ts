import { useState } from 'react';

const kept = new Map<string, unknown>();
/** Forget every remembered place, for example at sign out. */
export const forgetPlaces = () => kept.clear();

/** State that is still there when the person comes back to the page during this visit (UX-117). Nothing is stored on the device. */
export function useRemembered<T>(key: string, initial: T | (() => T)): [T, (next: T | ((current: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : typeof initial === 'function' ? (initial as () => T)() : initial));
  return [value, (next) => setValue((current) => {
    const result = typeof next === 'function' ? (next as (current: T) => T)(current) : next;
    kept.set(key, result);
    return result;
  })];
}
