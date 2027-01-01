import { useCallback, useEffect, useState } from 'react';

export type MotionMode = 'system' | 'standard' | 'enhanced' | 'reduced' | 'off';
export type MotionSpeed = 'fast' | 'normal' | 'relaxed';

export interface MotionCategories {
  pageAndLayout: boolean;
  createAndRemove: boolean;
  hoverAndPress: boolean;
  notifications: boolean;
  boardsAndCanvas: boolean;
  decorativeLoading: boolean;
}

export interface MotionPreference {
  mode: MotionMode;
  speed: MotionSpeed;
  categories: MotionCategories;
}

export interface ResolvedMotionPreference {
  effectiveMode: Exclude<MotionMode, 'system'>;
  speedMultiplier: number;
  reducedMotion: boolean;
  animationsDisabled: boolean;
  categories: MotionCategories;
}

export const MOTION_PREFERENCE_STORAGE_KEY = 'cwos:motion-preferences:v1';
const LEGACY_REDUCED_MOTION_KEY = 'cwos-reduced-motion';
const MOTION_CHANGE_EVENT = 'cwos-motion-preference-change';

export const MOTION_SPEED_MULTIPLIERS: Record<MotionSpeed, number> = {
  fast: 0.8,
  normal: 1.0,
  relaxed: 1.25,
};

export const DEFAULT_MOTION_CATEGORIES: MotionCategories = {
  pageAndLayout: true,
  createAndRemove: true,
  hoverAndPress: true,
  notifications: true,
  boardsAndCanvas: true,
  decorativeLoading: true,
};

export const DEFAULT_MOTION_PREFERENCE: MotionPreference = {
  mode: 'standard',
  speed: 'normal',
  categories: { ...DEFAULT_MOTION_CATEGORIES },
};

export function readSystemReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function readMotionPreference(): MotionPreference {
  if (typeof window === 'undefined') return DEFAULT_MOTION_PREFERENCE;
  try {
    const raw = window.localStorage.getItem(MOTION_PREFERENCE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MotionPreference>;
      const mode: MotionMode =
        parsed.mode === 'system' ||
        parsed.mode === 'standard' ||
        parsed.mode === 'enhanced' ||
        parsed.mode === 'reduced' ||
        parsed.mode === 'off'
          ? parsed.mode
          : DEFAULT_MOTION_PREFERENCE.mode;
      const speed: MotionSpeed =
        parsed.speed === 'fast' || parsed.speed === 'normal' || parsed.speed === 'relaxed'
          ? parsed.speed
          : DEFAULT_MOTION_PREFERENCE.speed;
      return {
        mode,
        speed,
        categories: {
          ...DEFAULT_MOTION_CATEGORIES,
          ...(parsed.categories ?? {}),
        },
      };
    }
    if (window.localStorage.getItem(LEGACY_REDUCED_MOTION_KEY) === 'true') {
      return {
        ...DEFAULT_MOTION_PREFERENCE,
        mode: 'reduced',
      };
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return DEFAULT_MOTION_PREFERENCE;
}

export function resolveMotionPreference(
  preference: MotionPreference,
  systemReducedMotion: boolean
): ResolvedMotionPreference {
  let effectiveMode: Exclude<MotionMode, 'system'>;
  if (preference.mode === 'system') {
    effectiveMode = systemReducedMotion ? 'reduced' : 'standard';
  } else if (preference.mode === 'standard' && systemReducedMotion) {
    // Honour OS reduced-motion accessibility preference unless the user explicitly opted into Enhanced.
    effectiveMode = 'reduced';
  } else {
    effectiveMode = preference.mode;
  }

  const animationsDisabled = effectiveMode === 'off';
  const reducedMotion = effectiveMode === 'reduced' || animationsDisabled;
  const speedMultiplier = animationsDisabled
    ? 0
    : reducedMotion
      ? 0
      : MOTION_SPEED_MULTIPLIERS[preference.speed] ?? 1.0;

  return {
    effectiveMode,
    speedMultiplier,
    reducedMotion,
    animationsDisabled,
    categories: animationsDisabled
      ? {
          pageAndLayout: false,
          createAndRemove: false,
          hoverAndPress: false,
          notifications: false,
          boardsAndCanvas: false,
          decorativeLoading: false,
        }
      : preference.categories,
  };
}

export function applyMotionPreferenceToDom(
  preference: MotionPreference,
  systemReducedMotion: boolean
): ResolvedMotionPreference {
  const resolved = resolveMotionPreference(preference, systemReducedMotion);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.cwosMotionMode = resolved.effectiveMode;
    root.dataset.cwosMotionSpeed = preference.speed;
    if (resolved.reducedMotion) {
      root.dataset.reducedMotion = 'true';
    } else {
      delete root.dataset.reducedMotion;
    }
    root.dataset.cwosMotionPage = resolved.categories.pageAndLayout ? 'on' : 'off';
    root.dataset.cwosMotionCrud = resolved.categories.createAndRemove ? 'on' : 'off';
    root.dataset.cwosMotionHover = resolved.categories.hoverAndPress ? 'on' : 'off';
    root.dataset.cwosMotionNotify = resolved.categories.notifications ? 'on' : 'off';
    root.dataset.cwosMotionBoard = resolved.categories.boardsAndCanvas ? 'on' : 'off';
    root.dataset.cwosMotionLoading = resolved.categories.decorativeLoading ? 'on' : 'off';
  }
  return resolved;
}

export function saveMotionPreference(preference: MotionPreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MOTION_PREFERENCE_STORAGE_KEY, JSON.stringify(preference));
    if (preference.mode === 'reduced' || preference.mode === 'off') {
      window.localStorage.setItem(LEGACY_REDUCED_MOTION_KEY, 'true');
    } else {
      window.localStorage.removeItem(LEGACY_REDUCED_MOTION_KEY);
    }
  } catch {
    // Ignore storage access errors.
  }
  applyMotionPreferenceToDom(preference, readSystemReducedMotion());
  window.dispatchEvent(new CustomEvent(MOTION_CHANGE_EVENT, { detail: preference }));
}

export function useMotionPreference(): {
  preference: MotionPreference;
  resolved: ResolvedMotionPreference;
  systemReducedMotion: boolean;
  updatePreference: (patch: Partial<MotionPreference> | ((prev: MotionPreference) => MotionPreference)) => void;
  updateCategory: (category: keyof MotionCategories, enabled: boolean) => void;
  resetPreference: () => void;
} {
  const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(readSystemReducedMotion);
  const [preference, setPreference] = useState<MotionPreference>(readMotionPreference);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const onSystemChange = () => setSystemReducedMotion(readSystemReducedMotion());
    const onPrefChange = (event: Event) => {
      const detail = (event as CustomEvent<MotionPreference>).detail;
      setPreference(detail ?? readMotionPreference());
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === MOTION_PREFERENCE_STORAGE_KEY || event.key === LEGACY_REDUCED_MOTION_KEY) {
        setPreference(readMotionPreference());
      }
    };
    mq?.addEventListener?.('change', onSystemChange);
    window.addEventListener(MOTION_CHANGE_EVENT, onPrefChange);
    window.addEventListener('storage', onStorage);
    return () => {
      mq?.removeEventListener?.('change', onSystemChange);
      window.removeEventListener(MOTION_CHANGE_EVENT, onPrefChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const resolved = resolveMotionPreference(preference, systemReducedMotion);

  useEffect(() => {
    applyMotionPreferenceToDom(preference, systemReducedMotion);
  }, [preference, systemReducedMotion]);

  const updatePreference = useCallback(
    (patch: Partial<MotionPreference> | ((prev: MotionPreference) => MotionPreference)) => {
      setPreference((prev) => {
        const next: MotionPreference =
          typeof patch === 'function'
            ? patch(prev)
            : {
                ...prev,
                ...patch,
                categories: patch.categories
                  ? { ...prev.categories, ...patch.categories }
                  : prev.categories,
              };
        saveMotionPreference(next);
        return next;
      });
    },
    []
  );

  const updateCategory = useCallback(
    (category: keyof MotionCategories, enabled: boolean) => {
      updatePreference((prev) => ({
        ...prev,
        categories: { ...prev.categories, [category]: enabled },
      }));
    },
    [updatePreference]
  );

  const resetPreference = useCallback(() => {
    setPreference(DEFAULT_MOTION_PREFERENCE);
    saveMotionPreference(DEFAULT_MOTION_PREFERENCE);
  }, []);

  return {
    preference,
    resolved,
    systemReducedMotion,
    updatePreference,
    updateCategory,
    resetPreference,
  };
}
