import { App as AntApp, ConfigProvider, theme, type ThemeConfig } from 'antd';
import enGB from 'antd/locale/en_GB';
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { useSystemAppearance, type AppearanceMode } from './appearance.js';
import { buildAntdCssVariables } from './antdTokenBridge.js';

/**
 * The application's one design foundation: official Ant Design 6.7.2.
 *
 * - Official default and dark theme algorithms; no seed, map or alias token is overridden.
 * - Light, Dark or System appearance (the only appearance choice), following the OS live for System.
 * - Ant Design motion, switched off when the person asks for reduced motion.
 * - British English locale for built-in component text.
 * - `App` supplies the message, notification and modal context to every screen.
 *
 * Application layout CSS reads a few CSS variables; they are filled from the resolved official tokens
 * (see antdTokenBridge), so every surface follows the same Ant Design values in both modes.
 */
export function buildThemeConfig(options: { isDark: boolean; reducedMotion: boolean; coarsePointer?: boolean }): ThemeConfig {
  return {
    algorithm: options.isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: options.reducedMotion ? { motion: false } : undefined,
    // Finger-sized menu rows on touch screens, through Menu's own component token.
    components: options.coarsePointer ? { Menu: { itemHeight: 44 } } : undefined
  };
}

function useCoarsePointer(): boolean {
  const query = '(hover: none), (pointer: coarse)';
  const [coarse, setCoarse] = useState(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(query);
    const onChange = () => setCoarse(list.matches);
    list.addEventListener?.('change', onChange);
    return () => list.removeEventListener?.('change', onChange);
  }, []);
  return coarse;
}

export interface DesignSystemProviderProps {
  children: ReactNode;
  /** Light, Dark or System. Without it, the `data-theme` attribute on <html> and the OS decide. */
  appearance?: AppearanceMode;
}

export function DesignSystemProvider({ children, appearance }: DesignSystemProviderProps) {
  const { isDark, reducedMotion } = useSystemAppearance(appearance);
  const coarsePointer = useCoarsePointer();
  const themeConfig = useMemo(
    () => buildThemeConfig({ isDark, reducedMotion, coarsePointer }),
    [isDark, reducedMotion, coarsePointer]
  );
  const cssVariables = useMemo(() => buildAntdCssVariables(theme.getDesignToken(themeConfig)), [themeConfig]);

  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.cwosMode = isDark ? 'dark' : 'light';
    root.style.colorScheme = isDark ? 'dark' : 'light';
    for (const [name, value] of Object.entries(cssVariables)) root.style.setProperty(name, value);
    return () => {
      delete root.dataset.cwosMode;
      root.style.removeProperty('color-scheme');
      for (const name of Object.keys(cssVariables)) root.style.removeProperty(name);
    };
  }, [isDark, cssVariables]);

  return (
    <ConfigProvider theme={themeConfig} locale={enGB}>
      <AntApp>{children}</AntApp>
    </ConfigProvider>
  );
}
