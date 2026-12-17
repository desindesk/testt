import type { AppearanceMode } from '../design-system/appearance.js';

export type { AppearanceMode };

export const DESIGN_TOKENS = {
  spacing: {
    1: '4px',
    2: '8px',
    3: '12px',
    4: '16px',
    5: '20px',
    6: '24px',
    8: '32px',
    10: '40px',
    12: '48px',
  },
  radii: {
    sm: '6px',
    md: '8px',
    lg: '12px',
    pill: '9999px',
  },
  breakpoints: {
    mobileMax: 640,
    tabletMax: 1024,
  },
  typography: {
    sans: 'var(--cw-font-sans)',
    mono: 'var(--cw-font-mono)',
  },
} as const;

export function applyAppearanceTheme(mode: AppearanceMode, rootElement?: HTMLElement): void {
  if (typeof document === 'undefined') return;
  const target = rootElement ?? document.documentElement;
  target.setAttribute('data-theme', mode);
}
