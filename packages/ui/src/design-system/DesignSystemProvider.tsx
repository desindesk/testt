import { App as AntApp, ConfigProvider, theme, type ThemeConfig } from 'antd';
import enGB from 'antd/locale/en_GB';
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { useSystemAppearance, type AppearanceMode } from './appearance.js';
import { buildAntdCssVariables } from './antdTokenBridge.js';
import { LIGHT_ANTD_BADGE_TOKENS, LIGHT_ANTD_BUTTON_TOKENS, LIGHT_ANTD_COLOR_TOKENS } from './colorFoundation.js';
import { buildAntdMotionTokens, buildMotionCssVariables } from '../motion/motionTokens.js';
import { useMotionPreference, type ResolvedMotionPreference } from '../motion/motionPreferences.js';

/**
 * The application's one permanent design foundation: official Ant Design 6.7.4.
 *
 * - Official default and dark theme algorithms. Only the approved colours, three motion lengths and the touch size are set.
 * - Light, Dark or System appearance (the only appearance choice), following the OS live for System.
 * - Ant Design motion, switched off when the person asks for reduced motion.
 * - British English locale for built-in component text.
 * - `App` supplies the message, notification and modal context to every screen.
 *
 * Application layout CSS reads a few CSS variables; they are filled from the resolved official tokens
 * (see antdTokenBridge), so every surface follows the same Ant Design values in both modes.
 */
export function buildThemeConfig(options: {
  isDark: boolean;
  reducedMotion: boolean;
  coarsePointer?: boolean;
  motion?: ResolvedMotionPreference;
}): ThemeConfig {
  const token: ThemeConfig['token'] = {
    ...(options.isDark ? {} : LIGHT_ANTD_COLOR_TOKENS),
    ...buildAntdMotionTokens(options.motion),
    ...(options.reducedMotion ? { motion: false } : {}),
    // 32 px with a mouse, 44 px for fingers.
    ...(options.coarsePointer ? { controlHeight: 44 } : {})
  };

  const components: ThemeConfig['components'] = {};
  if (!options.isDark) {
    components.Button = LIGHT_ANTD_BUTTON_TOKENS;
    components.Badge = LIGHT_ANTD_BADGE_TOKENS;
  }
  components.Menu = { itemHeight: options.coarsePointer ? 44 : 32 };

  return {
    algorithm: options.isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token,
    components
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
  const { isDark, reducedMotion: systemReduced } = useSystemAppearance(appearance);
  const { resolved: motion } = useMotionPreference();
  const reducedMotion = motion.reducedMotion || (motion.effectiveMode !== 'enhanced' && systemReduced);
  const coarsePointer = useCoarsePointer();
  const themeConfig = useMemo(
    () => buildThemeConfig({ isDark, reducedMotion, coarsePointer, motion }),
    [isDark, reducedMotion, coarsePointer, motion]
  );
  const cssVariables = useMemo(
    () => ({
      ...buildAntdCssVariables(theme.getDesignToken(themeConfig), isDark),
      ...buildMotionCssVariables(reducedMotion, motion),
    }),
    [themeConfig, isDark, reducedMotion, motion]
  );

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
