/**
 * Creative Work OS — Universal Motion Design System Tokens
 *
 * Centralised durations, easing curves, and CSS variable bridge for every
 * interaction across Web, Desktop (Electron), and Mobile runtimes.
 *
 * All values honour `prefers-reduced-motion: reduce` (collapsing durations to 0ms)
 * and keep Ant Design 6.7.4 motion tokens synchronised.
 */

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
  /** Balanced ease for most UI transitions (hover, tabs, layout). */
  standard: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  /** Deceleration curve for entering elements (modals, pages, new items). */
  decelerate: 'cubic-bezier(0.16, 1, 0.3, 1)',
  /** Acceleration curve for exiting elements (delete, archive, close). */
  accelerate: 'cubic-bezier(0.4, 0, 1, 1)',
  /** Emphasised curve for deliberate spatial moves (sidebar, drawers, reorder). */
  emphasized: 'cubic-bezier(0.22, 1, 0.36, 1)',
  /** Subtle spring-like settle for checkmarks, pins, and toggles (no excessive bounce). */
  settle: 'cubic-bezier(0.34, 1.35, 0.64, 1)',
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

/**
 * Builds `:root` CSS custom properties for the universal motion system.
 * When `reducedMotion` is true, every duration resolves to `0ms` while keeping
 * state transitions immediate and accessible.
 */
export function buildMotionCssVariables(reducedMotion: boolean): Record<string, string> {
  const ms = (value: number) => (reducedMotion ? '0ms' : `${value}ms`);
  return {
    '--cw-motion-press': ms(MOTION_DURATIONS.press),
    '--cw-motion-hover': ms(MOTION_DURATIONS.hover),
    '--cw-motion-toggle': ms(MOTION_DURATIONS.toggle),
    '--cw-motion-tooltip': ms(MOTION_DURATIONS.tooltip),
    '--cw-motion-dropdown': ms(MOTION_DURATIONS.dropdown),
    '--cw-motion-popover': ms(MOTION_DURATIONS.popover),
    '--cw-motion-tab': ms(MOTION_DURATIONS.tab),
    '--cw-motion-page': ms(MOTION_DURATIONS.page),
    '--cw-motion-sidebar': ms(MOTION_DURATIONS.sidebar),
    '--cw-motion-modal': ms(MOTION_DURATIONS.modal),
    '--cw-motion-delete': ms(MOTION_DURATIONS.delete),
    '--cw-motion-create': ms(MOTION_DURATIONS.create),
    '--cw-motion-archive': ms(MOTION_DURATIONS.archive),
    '--cw-motion-restore': ms(MOTION_DURATIONS.restore),
    '--cw-motion-success': ms(MOTION_DURATIONS.success),
    /* Legacy 3-tier aliases kept in sync so existing CSS rules upgrade automatically. */
    '--cw-motion-fast': ms(MOTION_DURATIONS.hover),
    '--cw-motion-base': ms(MOTION_DURATIONS.popover),
    '--cw-motion-panel': ms(MOTION_DURATIONS.modal),
    /* Easing curves */
    '--cw-ease': MOTION_EASINGS.standard,
    '--cw-ease-standard': MOTION_EASINGS.standard,
    '--cw-ease-decelerate': MOTION_EASINGS.decelerate,
    '--cw-ease-accelerate': MOTION_EASINGS.accelerate,
    '--cw-ease-emphasized': MOTION_EASINGS.emphasized,
    '--cw-ease-settle': MOTION_EASINGS.settle,
  };
}
