import type { ResolvedMotionPreference } from './motionPreferences';

/**
 * Creative Work OS — Permanent Universal Motion Design System Tokens
 *
 * Centralised 9-tier semantic duration scale, action-specific durations,
 * easing curves, Ant Design 6.7.4 motion bridge, and CSS custom property
 * generator for Web, Desktop (Electron), and Mobile runtimes.
 *
 * All values honour OS `prefers-reduced-motion: reduce`, user motion modes
 * (Follow System / Standard / Enhanced / Reduced / Off), animation speed
 * multipliers (0.8x / 1.0x / 1.25x), and category toggles.
 */

/** Canonical 9-tier semantic duration scale (ms). */
export const MOTION_SCALE = {
  /** Disabled / immediate state transition. */
  instant: 0,
  /** Immediate tactile micro-interaction feedback. */
  micro: 80,
  /** Hover, press, selection. */
  fast: 100,
  /** Menus, tooltips, inline changes. */
  quick: 150,
  /** Creation, removal, expansion. */
  standard: 200,
  /** Reordering, movement, restoration. */
  spatial: 250,
  /** Drawers and complex layout changes. */
  slow: 300,
  /** Selected larger transitions. */
  extended: 400,
  /** Temporary visual emphasis for newly created/restored items. */
  highlight: 750,
} as const;

export type MotionScaleKey = keyof typeof MOTION_SCALE;

export const MOTION_DURATIONS = {
  /** Tactile press feedback on buttons, pills, and interactive rows. */
  press: 100,
  /** Hover transitions for surfaces, borders, and controls. */
  hover: 140,
  /** Checkboxes, switches, and toggle states. */
  toggle: 150,
  /** Tooltips and lightweight hint surfaces. */
  tooltip: 135,
  /** Dropdown menus and context menus. */
  dropdown: 170,
  /** Popovers, pickers, and anchored panels. */
  popover: 195,
  /** Tab indicators and segmented view transitions. */
  tab: 200,
  /** Page and destination content transitions. */
  page: 210,
  /** Sidebar expand/collapse and Pin section transitions. */
  sidebar: 220,
  /** Modals, drawers, and confirmation dialogs. */
  modal: 230,
  /** Record deletion (fade and collapse after server confirmation). */
  delete: 210,
  /** Record creation (subtle fade and expansion). */
  create: 250,
  /** Record archiving (directional exit and collapse). */
  archive: 260,
  /** Record restoration (smooth reveal into destination). */
  restore: 290,
  /** Success feedback (saved indicator, completion checkmark). */
  success: 280,
} as const;

export type MotionDurationKey = keyof typeof MOTION_DURATIONS;

export const MOTION_EASINGS = {
  /** Balanced ease-in-out for layout changes, tabs, and hover transitions. */
  standard: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  /** Ease-out deceleration curve for entering elements (modals, pages, new items). */
  decelerate: 'cubic-bezier(0.16, 1, 0.3, 1)',
  /** Ease-in acceleration curve for exiting elements (delete, archive, close). */
  accelerate: 'cubic-bezier(0.4, 0, 1, 1)',
  /** Emphasised curve for deliberate spatial moves (sidebar, drawers, reorder). */
  emphasized: 'cubic-bezier(0.22, 1, 0.36, 1)',
  /** Controlled non-bouncy settle for checkmarks, pins, and toggles. */
  settle: 'cubic-bezier(0.34, 1.35, 0.64, 1)',
  /** Linear curve for continuous determinate/indeterminate progress. */
  linear: 'linear',
} as const;

export type MotionEasingKey = keyof typeof MOTION_EASINGS;

/** Ant Design 6.7.4 motion token bridge derived from the universal motion system. */
export const ANTD_MOTION_TOKENS = {
  motionDurationFast: `${MOTION_DURATIONS.hover}ms`,
  motionDurationMid: `${MOTION_DURATIONS.popover}ms`,
  motionDurationSlow: `${MOTION_DURATIONS.modal}ms`,
  motionEaseOut: MOTION_EASINGS.decelerate,
  motionEaseInOut: MOTION_EASINGS.standard,
  motionEaseOutCirc: MOTION_EASINGS.emphasized,
} as const;

function scaleDuration(baseMs: number, multiplier: number, enabled = true): number {
  if (!enabled || multiplier <= 0 || baseMs <= 0) return 0;
  return Math.max(0, Math.round(baseMs * multiplier));
}

/** Builds synchronized Ant Design 6.7.4 motion tokens respecting speed and reduced-motion preferences. */
export function buildAntdMotionTokens(resolved?: ResolvedMotionPreference) {
  const mult = resolved ? resolved.speedMultiplier : 1;
  const hoverOn = resolved ? resolved.categories.hoverAndPress : true;
  const pageOn = resolved ? resolved.categories.pageAndLayout : true;
  return {
    motionDurationFast: `${scaleDuration(MOTION_DURATIONS.hover, mult, hoverOn)}ms`,
    motionDurationMid: `${scaleDuration(MOTION_DURATIONS.popover, mult, pageOn)}ms`,
    motionDurationSlow: `${scaleDuration(MOTION_DURATIONS.modal, mult, pageOn)}ms`,
    motionEaseOut: MOTION_EASINGS.decelerate,
    motionEaseInOut: MOTION_EASINGS.standard,
    motionEaseOutCirc: MOTION_EASINGS.emphasized,
  };
}

/**
 * Builds `:root` CSS custom properties for the universal motion system.
 * When `reducedMotion` is true (or mode is `off`), every duration resolves to `0ms`
 * while keeping state transitions immediate and accessible.
 */
export function buildMotionCssVariables(
  reducedMotion: boolean,
  resolved?: ResolvedMotionPreference
): Record<string, string> {
  const mult = reducedMotion ? 0 : (resolved?.speedMultiplier ?? 1);
  const cats = resolved?.categories;
  const hoverOn = cats ? cats.hoverAndPress : true;
  const pageOn = cats ? cats.pageAndLayout : true;
  const crudOn = cats ? cats.createAndRemove : true;
  const notifyOn = cats ? cats.notifications : true;

  const ms = (value: number, enabled = true) => `${scaleDuration(value, mult, enabled)}ms`;

  return {
    /* 9-tier semantic scale */
    '--cw-motion-instant': '0ms',
    '--cw-motion-micro': ms(MOTION_SCALE.micro, hoverOn),
    '--cw-motion-quick': ms(MOTION_SCALE.quick, hoverOn),
    '--cw-motion-standard': ms(MOTION_SCALE.standard, crudOn),
    '--cw-motion-spatial': ms(MOTION_SCALE.spatial, pageOn),
    '--cw-motion-slow': ms(MOTION_SCALE.slow, pageOn),
    '--cw-motion-extended': ms(MOTION_SCALE.extended, pageOn),
    '--cw-motion-highlight': ms(MOTION_SCALE.highlight, crudOn),
    /* Action-specific durations */
    '--cw-motion-press': ms(MOTION_DURATIONS.press, hoverOn),
    '--cw-motion-hover': ms(MOTION_DURATIONS.hover, hoverOn),
    '--cw-duration-hover': ms(MOTION_DURATIONS.hover, hoverOn),
    '--cw-motion-toggle': ms(MOTION_DURATIONS.toggle, hoverOn),
    '--cw-motion-tooltip': ms(MOTION_DURATIONS.tooltip, hoverOn),
    '--cw-motion-dropdown': ms(MOTION_DURATIONS.dropdown, pageOn),
    '--cw-motion-popover': ms(MOTION_DURATIONS.popover, pageOn),
    '--cw-motion-tab': ms(MOTION_DURATIONS.tab, pageOn),
    '--cw-motion-page': ms(MOTION_DURATIONS.page, pageOn),
    '--cw-motion-sidebar': ms(MOTION_DURATIONS.sidebar, pageOn),
    '--cw-motion-modal': ms(MOTION_DURATIONS.modal, pageOn),
    '--cw-motion-delete': ms(MOTION_DURATIONS.delete, crudOn),
    '--cw-motion-create': ms(MOTION_DURATIONS.create, crudOn),
    '--cw-motion-archive': ms(MOTION_DURATIONS.archive, crudOn),
    '--cw-motion-restore': ms(MOTION_DURATIONS.restore, crudOn),
    '--cw-motion-success': ms(MOTION_DURATIONS.success, notifyOn),
    /* Legacy 3-tier aliases kept in sync so existing CSS rules upgrade automatically. */
    '--cw-motion-fast': ms(MOTION_DURATIONS.hover, hoverOn),
    '--cw-motion-base': ms(MOTION_DURATIONS.popover, pageOn),
    '--cw-motion-panel': ms(MOTION_DURATIONS.modal, pageOn),
    /* Easing curves */
    '--cw-ease': MOTION_EASINGS.standard,
    '--cw-ease-standard': MOTION_EASINGS.standard,
    '--cw-ease-decelerate': MOTION_EASINGS.decelerate,
    '--cw-ease-accelerate': MOTION_EASINGS.accelerate,
    '--cw-ease-emphasized': MOTION_EASINGS.emphasized,
    '--cw-ease-settle': MOTION_EASINGS.settle,
    '--cw-ease-linear': MOTION_EASINGS.linear,
  };
}
