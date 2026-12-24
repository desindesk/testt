import type { AppearanceMode } from '../design-system/appearance.js';

export type { AppearanceMode };

/** Marks the chosen appearance on the document; colours come from DesignSystemProvider. */
export function applyAppearanceTheme(mode: AppearanceMode, rootElement?: HTMLElement): void {
  if (typeof document === 'undefined') return;
  const target = rootElement ?? document.documentElement;
  target.setAttribute('data-theme', mode);
}
