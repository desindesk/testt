import { App as AntApp, ConfigProvider } from 'antd';
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { useSystemAppearance, type AppearanceMode } from './appearance.js';
import { buildAntTheme } from './theme.js';
import {
  BALANCED_SECTION_TREATMENTS,
  OFFICIAL_DESIGN_SYSTEM_VARIANT,
  buildEquilibriumEnhancedCssVars,
  type DesignSystemVariant,
  type SectionTreatmentConfig,
} from './tokens.js';

const DEV_THEME_STORAGE_KEY = 'cwos.dev.themeVariant';

const ALL_THEME_CLASSES = [
  'cw-theme-minimal',
  'cw-theme-balanced',
  'cw-theme-equilibrium',
  'cw-theme-equilibrium-enhanced',
  'cw-theme-light',
  'cw-theme-dark',
] as const;

export interface DesignSystemContextValue {
  variant: DesignSystemVariant;
  pageDefault: DesignSystemVariant;
  rootDefault: DesignSystemVariant;
  isDark: boolean;
  reducedMotion: boolean;
  isLocked: boolean;
  sectionTreatments: SectionTreatmentConfig | false;
  setDevVariant: (next: DesignSystemVariant) => void;
  setPageDefault: (next: DesignSystemVariant) => void;
}

const DesignSystemContext = createContext<DesignSystemContextValue | null>(null);

function normalizeVariantParam(value: string | null): DesignSystemVariant | null {
  if (value === 'enhanced') return 'equilibrium-enhanced';
  if (value === 'minimal' || value === 'balanced' || value === 'equilibrium' || value === 'equilibrium-enhanced') {
    return value;
  }
  return null;
}

function readInitialDevVariant(): DesignSystemVariant | null {
  if (typeof window === 'undefined') return null;
  try {
    const parsed = normalizeVariantParam(new URLSearchParams(window.location.search).get('theme'));
    if (parsed) return parsed;
  } catch {
    /* ignore malformed search */
  }
  try {
    const parsed = normalizeVariantParam(window.localStorage.getItem(DEV_THEME_STORAGE_KEY));
    if (parsed) return parsed;
  } catch {
    /* ignore storage unavailability */
  }
  return null;
}

export interface DesignSystemProviderProps {
  children: ReactNode;
  appearance?: AppearanceMode;
  variant?: DesignSystemVariant;
  defaultVariant?: DesignSystemVariant;
  /**
   * Enables archived development theme overrides via `?theme=`, `localStorage`, props, and `usePageThemeDefault`.
   * Set to `false` in production builds to lock strictly to `OFFICIAL_DESIGN_SYSTEM_VARIANT` (`'equilibrium-enhanced'`).
   */
  allowDevOverrides?: boolean;
  sectionTreatments?: SectionTreatmentConfig | false;
}

/**
 * Centralized Ant Design v6 provider with light/dark/system appearance sync,
 * reduced-motion support, locked official Light Spectrum — Equilibrium Enhanced v1.0 baseline,
 * root/portal CSS-variable & class propagation, and AntD App context.
 */
export function DesignSystemProvider({
  children,
  appearance,
  variant: explicitVariant,
  defaultVariant = OFFICIAL_DESIGN_SYSTEM_VARIANT,
  allowDevOverrides = true,
  sectionTreatments,
}: DesignSystemProviderProps) {
  const { isDark, reducedMotion } = useSystemAppearance(appearance);
  const lockedRootDefault: DesignSystemVariant = allowDevOverrides
    ? defaultVariant
    : OFFICIAL_DESIGN_SYSTEM_VARIANT;

  const [pageDefaultState, setPageDefaultState] = useState<DesignSystemVariant>(lockedRootDefault);
  const [devOverride, setDevOverride] = useState<DesignSystemVariant | null>(() =>
    allowDevOverrides ? readInitialDevVariant() : null,
  );

  // In production (allowDevOverrides === false), ignore all 5 override vectors:
  // URL params, localStorage, usePageThemeDefault, setDevVariant, and explicit/default props.
  const pageDefault: DesignSystemVariant = allowDevOverrides
    ? pageDefaultState
    : OFFICIAL_DESIGN_SYSTEM_VARIANT;

  const effectiveVariant: DesignSystemVariant = allowDevOverrides
    ? (explicitVariant ?? devOverride ?? pageDefaultState)
    : OFFICIAL_DESIGN_SYSTEM_VARIANT;

  const setPageDefault = useCallback(
    (next: DesignSystemVariant) => {
      if (!allowDevOverrides) return;
      setPageDefaultState(next);
    },
    [allowDevOverrides],
  );

  const setDevVariant = useCallback(
    (next: DesignSystemVariant) => {
      if (!allowDevOverrides) return;
      if (next === pageDefault) {
        setDevOverride(null);
        try {
          window.localStorage.removeItem(DEV_THEME_STORAGE_KEY);
        } catch {
          /* ignore */
        }
        return;
      }
      setDevOverride(next);
      try {
        window.localStorage.setItem(DEV_THEME_STORAGE_KEY, next);
      } catch {
        /* ignore */
      }
    },
    [allowDevOverrides, pageDefault],
  );

  const eeCssVars = useMemo(
    () =>
      effectiveVariant === 'equilibrium-enhanced' && !isDark
        ? buildEquilibriumEnhancedCssVars()
        : null,
    [effectiveVariant, isDark],
  );

  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.cwosTheme = effectiveVariant;
    root.dataset.cwosMode = isDark ? 'dark' : 'light';

    root.classList.remove(...ALL_THEME_CLASSES);
    root.classList.add(`cw-theme-${effectiveVariant}`, isDark ? 'cw-theme-dark' : 'cw-theme-light');

    const appliedKeys: string[] = [];
    if (eeCssVars) {
      for (const [key, value] of Object.entries(eeCssVars)) {
        root.style.setProperty(key, value);
        appliedKeys.push(key);
      }
    }

    return () => {
      delete root.dataset.cwosTheme;
      delete root.dataset.cwosMode;
      root.classList.remove(...ALL_THEME_CLASSES);
      for (const key of appliedKeys) {
        root.style.removeProperty(key);
      }
    };
  }, [effectiveVariant, isDark, eeCssVars]);

  const antTheme = useMemo(
    () => buildAntTheme({ isDark, reducedMotion, variant: effectiveVariant }),
    [isDark, reducedMotion, effectiveVariant],
  );

  const resolvedSectionTreatments: SectionTreatmentConfig | false =
    effectiveVariant === 'balanced' && !isDark
      ? sectionTreatments === undefined
        ? BALANCED_SECTION_TREATMENTS
        : sectionTreatments
      : false;

  const contextValue = useMemo<DesignSystemContextValue>(
    () => ({
      variant: effectiveVariant,
      pageDefault,
      rootDefault: lockedRootDefault,
      isDark,
      reducedMotion,
      isLocked: !allowDevOverrides,
      sectionTreatments: resolvedSectionTreatments,
      setDevVariant,
      setPageDefault,
    }),
    [
      effectiveVariant,
      pageDefault,
      lockedRootDefault,
      isDark,
      reducedMotion,
      allowDevOverrides,
      resolvedSectionTreatments,
      setDevVariant,
      setPageDefault,
    ],
  );

  const antAppStyle = useMemo(
    () => (eeCssVars ? (eeCssVars as CSSProperties) : undefined),
    [eeCssVars],
  );

  return (
    <DesignSystemContext.Provider value={contextValue}>
      <ConfigProvider theme={antTheme}>
        <AntApp
          className={`cw-theme-${effectiveVariant} ${isDark ? 'cw-theme-dark' : 'cw-theme-light'}`}
          style={antAppStyle}
        >
          {children}
        </AntApp>
      </ConfigProvider>
    </DesignSystemContext.Provider>
  );
}

/**
 * Registers a route-level default theme variant (development-only; ignored when production-locked).
 */
export function usePageThemeDefault(variant: DesignSystemVariant) {
  const ctx = useContext(DesignSystemContext);
  const setPageDefault = ctx?.setPageDefault;
  const rootDefault = ctx?.rootDefault ?? OFFICIAL_DESIGN_SYSTEM_VARIANT;
  const isLocked = ctx?.isLocked ?? true;
  useLayoutEffect(() => {
    if (!setPageDefault || isLocked) return;
    setPageDefault(variant);
    return () => setPageDefault(rootDefault);
  }, [variant, setPageDefault, rootDefault, isLocked]);
}

export function useDesignSystem(): DesignSystemContextValue {
  const ctx = useContext(DesignSystemContext);
  if (!ctx) throw new Error('useDesignSystem must be used inside DesignSystemProvider.');
  return ctx;
}

export function useDesignSystemOptional(): DesignSystemContextValue | null {
  return useContext(DesignSystemContext);
}

export const useAppFeedback = AntApp.useApp;
