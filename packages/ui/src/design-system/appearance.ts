import { useEffect, useState } from 'react';

export type AppearanceMode = 'light' | 'dark' | 'system';

function readDomTheme(): AppearanceMode {
  if (typeof document === 'undefined') return 'system';
  const attr = document.documentElement.dataset.theme;
  return attr === 'light' || attr === 'dark' ? attr : 'system';
}

function readSystemDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function resolveDark(mode: AppearanceMode, systemDark: boolean): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return systemDark;
}

/**
 * Tracks both the authoritative `data-theme` attribute on `<html>` (driven by WorkspaceProvider
 * or an explicit `appearance` override) and live OS `prefers-color-scheme` / `prefers-reduced-motion` changes.
 */
export function useSystemAppearance(explicitMode?: AppearanceMode): {
  mode: AppearanceMode;
  isDark: boolean;
  reducedMotion: boolean;
} {
  const [domMode, setDomMode] = useState<AppearanceMode>(() => readDomTheme());
  const [systemDark, setSystemDark] = useState<boolean>(() => readSystemDark());
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => readReducedMotion());

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      setDomMode(readDomTheme());
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mqDark = window.matchMedia('(prefers-color-scheme: dark)');
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onDark = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    const onMotion = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mqDark.addEventListener?.('change', onDark);
    mqMotion.addEventListener?.('change', onMotion);
    return () => {
      mqDark.removeEventListener?.('change', onDark);
      mqMotion.removeEventListener?.('change', onMotion);
    };
  }, []);

  const mode = explicitMode ?? domMode;
  return {
    mode,
    isDark: resolveDark(mode, systemDark),
    reducedMotion,
  };
}
