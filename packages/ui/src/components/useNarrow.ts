import { useSyncExternalStore } from 'react';

const PHONE = '(max-width: 767px)';
const list = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(PHONE) : null);

/** A phone, or a window as narrow as one. */
export const useNarrow = (): boolean => useSyncExternalStore(
  (run) => { const query = list(); query?.addEventListener('change', run); return () => query?.removeEventListener('change', run); },
  () => list()?.matches ?? false,
  () => false
);
