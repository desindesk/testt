import { theme } from 'antd';

export type DesignSystemVariant = 'minimal' | 'balanced' | 'equilibrium' | 'equilibrium-enhanced';

/**
 * Official approved production design system baseline (Light Spectrum — Equilibrium Enhanced v1.0).
 * All existing and future pages, features, and components must inherit this baseline universally.
 */
export const OFFICIAL_DESIGN_SYSTEM_VARIANT = 'equilibrium-enhanced' as const satisfies DesignSystemVariant;

/**
 * Archived earlier Light Spectrum theme explorations retained strictly for development reference.
 */
export const ARCHIVED_REFERENCE_VARIANTS = Object.freeze([
  'minimal',
  'balanced',
  'equilibrium',
] as const);

function deepFreeze<T>(value: T): Readonly<T> {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const prop of Object.values(value as Record<string, unknown>)) {
      deepFreeze(prop);
    }
  }
  return value;
}

/**
 * Centralized Light Spectrum colour foundation shared across Light Spectrum themes.
 * Balanced applies these values directly through Ant Design v6 global and component tokens.
 */
export const LIGHT_SPECTRUM_FOUNDATION = {
  primary: '#5046C8',
  primaryHover: '#4036AD',
  primaryActive: '#342B91',
  selectedBg: '#F1F0FC',
  selectedHover: '#ECEAFB',
  mainCanvas: '#FFFFFF',
  secondarySurface: '#FAFAFC',
  neutralHover: '#F7F8FA',
  primaryText: '#182137',
  secondaryText: '#646B78',
  decorativeBorder: '#E5E7EC',
  functionalBorder: '#858D9B',
  success: '#226C53',
  warning: '#9B4C19',
  error: '#A92E43',
  info: '#2458AE',
  innovation: '#7650A8',
} as const;

/**
 * Centralized Light Spectrum Equilibrium colour foundation.
 * Removes Indigo's primary-brand dominance by assigning equal, consistent contextual roles
 * across all seven spectrum colours plus Carbon (#182137) for structure and standard primary buttons.
 */
export const LIGHT_SPECTRUM_EQUILIBRIUM = {
  // Carbon: typography, structure & all standard primary buttons
  primaryButton: '#182137',
  primaryButtonHover: '#273452',
  primaryButtonActive: '#0F1524',
  primaryButtonBg: '#EBEEF3',
  primaryButtonBgHover: '#E1E5ED',
  // Indigo: selection & focus
  selection: '#5046C8',
  selectionHover: '#4036AD',
  selectionActive: '#342B91',
  selectedBg: '#F1F0FC',
  selectedHover: '#ECEAFB',
  selectionBorder: '#C6C2F0',
  // Blue: information & links
  info: '#2458AE',
  infoHover: '#1D478E',
  infoActive: '#173972',
  infoBg: '#EFF4FC',
  infoBorder: '#C0D2F2',
  // Green: success
  success: '#226C53',
  successHover: '#1B5742',
  successActive: '#154534',
  successBg: '#EEF7F3',
  successBorder: '#B9DDD0',
  // Orange: warnings
  warning: '#9B4C19',
  warningHover: '#803E13',
  warningActive: '#66310E',
  warningBg: '#FDF5EE',
  warningBorder: '#ECCAB3',
  // Yellow: advisory banners
  advisory: '#704E00',
  advisoryIcon: '#8A6100',
  advisoryBg: '#FEF9E6',
  advisoryBorder: '#EAD288',
  // Red: destructive actions & errors
  destructive: '#A92E43',
  destructiveHover: '#8F2336',
  destructiveActive: '#721B2B',
  destructiveBg: '#FDF0F2',
  destructiveBgHover: '#F9E1E5',
  destructiveBgActive: '#F4CDD4',
  destructiveBorder: '#EBBDC5',
  // Violet: AI & automation
  ai: '#7650A8',
  aiHover: '#613F8E',
  aiActive: '#4E3175',
  aiBg: '#F6F2FC',
  aiBorder: '#D7C8EC',
  // White & neutral surfaces + Carbon typography
  mainCanvas: '#FFFFFF',
  secondarySurface: '#FAFAFC',
  neutralHover: '#F7F8FA',
  fillSecondary: '#F1F2F6',
  fill: '#E9ECF1',
  primaryText: '#182137',
  secondaryText: '#646B78',
  decorativeBorder: '#E5E7EC',
  functionalBorder: '#858D9B',
} as const;

/**
 * Static Micro Spectrum palette reserved strictly for small brand or AI identity details.
 */
export const MICRO_SPECTRUM_COLORS = Object.freeze([
  '#D95567',
  '#EF965A',
  '#FFD66E',
  '#39A982',
  '#4385DE',
  '#7971E4',
  '#A184E3',
] as const);

export const MICRO_SPECTRUM_GRADIENT = `linear-gradient(90deg, ${MICRO_SPECTRUM_COLORS[0]} 0%, ${MICRO_SPECTRUM_COLORS[1]} 16.66%, ${MICRO_SPECTRUM_COLORS[2]} 33.33%, ${MICRO_SPECTRUM_COLORS[3]} 50%, ${MICRO_SPECTRUM_COLORS[4]} 66.66%, ${MICRO_SPECTRUM_COLORS[5]} 83.33%, ${MICRO_SPECTRUM_COLORS[6]} 100%)`;

export const SPECTRAL_LOOP_GRADIENT = `linear-gradient(90deg, ${MICRO_SPECTRUM_COLORS[0]} 0%, ${MICRO_SPECTRUM_COLORS[1]} 8.33%, ${MICRO_SPECTRUM_COLORS[2]} 16.66%, ${MICRO_SPECTRUM_COLORS[3]} 25%, ${MICRO_SPECTRUM_COLORS[4]} 33.33%, ${MICRO_SPECTRUM_COLORS[5]} 41.66%, ${MICRO_SPECTRUM_COLORS[6]} 50%, ${MICRO_SPECTRUM_COLORS[5]} 58.33%, ${MICRO_SPECTRUM_COLORS[4]} 66.66%, ${MICRO_SPECTRUM_COLORS[3]} 75%, ${MICRO_SPECTRUM_COLORS[2]} 83.33%, ${MICRO_SPECTRUM_COLORS[1]} 91.66%, ${MICRO_SPECTRUM_COLORS[0]} 100%)`;

/* ───────────────────────────────────────────────────────────────────────────
 * Light Spectrum — Equilibrium Enhanced v1.0
 * Centralized 3-layer design token architecture:
 *   1. Foundation Tokens -> complete VIBGYOR 6-level scales, neutral foundation & interaction palette
 *   2. Semantic Tokens   -> contextual roles, states & optional module identity mapping
 *   3. Component Tokens  -> consistent per-component consumption across AntD and CWOS UI
 * ─────────────────────────────────────────────────────────────────────────── */

export type SpectrumFamilyKey = 'violet' | 'indigo' | 'blue' | 'green' | 'yellow' | 'orange' | 'red';
export type TonalScaleLevel = 'tint' | 'light' | 'soft' | 'expressive' | 'functional' | 'deep';

export interface SpectrumTonalScale {
  tint: string;
  light: string;
  soft: string;
  expressive: string;
  functional: string;
  deep: string;
}

/**
 * OFFICIAL LOCKED BASELINE — Light Spectrum — Equilibrium Enhanced v1.0.
 * Single source of truth for foundation colour tokens (VIBGYOR 6-level tonal scales,
 * neutral light structure, Carbon/Indigo interaction states, and Spectral Edge).
 * Do not introduce new colours or modify approved HEX values without explicit approval.
 */
export const EQUILIBRIUM_ENHANCED_FOUNDATION = deepFreeze({
  meta: {
    name: 'Light Spectrum Equilibrium Enhanced',
    version: '1.0',
    status: 'official-locked',
    visualTreatment: 'Formal Luminous',
    distributionGuideline: {
      whiteAndNeutrals: 78,
      carbon: 8,
      spectrum: 14,
    },
  },
  spectrum: {
    violet: {
      tint: '#F3EDFF',
      light: '#E7D5FF',
      soft: '#C8A9F4',
      expressive: '#A184E3',
      functional: '#7650A8',
      deep: '#4D307D',
    },
    indigo: {
      tint: '#F3F2FC',
      light: '#DCD8FF',
      soft: '#ABA5F5',
      expressive: '#7971E4',
      functional: '#5046C8',
      deep: '#302A80',
    },
    blue: {
      tint: '#EDF5FF',
      light: '#CCE4FF',
      soft: '#8ABEFF',
      expressive: '#4385DE',
      functional: '#2458AE',
      deep: '#193B75',
    },
    green: {
      tint: '#EDF8F2',
      light: '#BCEBD5',
      soft: '#76D5AC',
      expressive: '#39A982',
      functional: '#226C53',
      deep: '#164D3D',
    },
    yellow: {
      tint: '#FFF5D9',
      light: '#FFF0B5',
      soft: '#FFE48A',
      expressive: '#FFD66E',
      functional: '#795300',
      deep: '#543900',
    },
    orange: {
      tint: '#FFF1E7',
      light: '#FFDEC0',
      soft: '#FFB477',
      expressive: '#EF965A',
      functional: '#9B4C19',
      deep: '#713216',
    },
    red: {
      tint: '#FDECF0',
      light: '#FFC9D0',
      soft: '#F77B89',
      expressive: '#D95567',
      functional: '#A92E43',
      deep: '#651D30',
    },
  } satisfies Record<SpectrumFamilyKey, SpectrumTonalScale>,
  neutral: {
    white: '#FFFFFF',
    daylight: '#FAFAFC',
    sectionHover: '#F7F8FA',
    disabledFill: '#F0F1F4',
    divider: '#E5E7EC',
    separation: '#D5D8DF',
    disabledText: '#A2A9B8',
    controlBorder: '#858D9B',
    secondaryText: '#646B78',
    strongSecondary: '#424956',
    carbon: '#182137',
  },
  interaction: {
    primaryAction: '#182137',
    actionHover: '#424956',
    actionPressed: '#101827',
    actionTint: '#F0F1F4',
    selection: '#5046C8',
    selectedFill: '#F3F2FC',
    selectionHover: '#ECEAFB',
    focusRing: '#5046C8',
  },
  spectralEdge: {
    gradient: `linear-gradient(90deg, ${MICRO_SPECTRUM_COLORS[0]}, ${MICRO_SPECTRUM_COLORS[1]}, ${MICRO_SPECTRUM_COLORS[2]}, ${MICRO_SPECTRUM_COLORS[3]}, ${MICRO_SPECTRUM_COLORS[4]}, ${MICRO_SPECTRUM_COLORS[5]}, ${MICRO_SPECTRUM_COLORS[6]})`,
    widthPx: 1.5,
    motion: 'static by default',
  },
} as const);

const eeF = EQUILIBRIUM_ENHANCED_FOUNDATION;

/**
 * OFFICIAL LOCKED BASELINE — Semantic token layer derived strictly from EQUILIBRIUM_ENHANCED_FOUNDATION.
 */
export const EQUILIBRIUM_ENHANCED_SEMANTIC = deepFreeze({
  surface: {
    pageCanvas: eeF.neutral.white,
    container: eeF.neutral.white,
    elevated: eeF.neutral.white,
    secondary: eeF.neutral.daylight,
    sectionFill: eeF.neutral.sectionHover,
    hover: eeF.neutral.sectionHover,
    disabledBg: eeF.neutral.disabledFill,
  },
  text: {
    primary: eeF.neutral.carbon,
    secondary: eeF.neutral.secondaryText,
    strongSecondary: eeF.neutral.strongSecondary,
    disabled: eeF.neutral.disabledText,
    onSolid: eeF.neutral.white,
  },
  border: {
    divider: eeF.neutral.divider,
    separation: eeF.neutral.separation,
    functional: eeF.neutral.controlBorder,
    focus: eeF.interaction.focusRing,
  },
  action: {
    primary: eeF.interaction.primaryAction,
    primaryHover: eeF.interaction.actionHover,
    primaryActive: eeF.interaction.actionPressed,
    primaryFill: eeF.interaction.actionTint,
    selection: eeF.interaction.selection,
    selectedBg: eeF.interaction.selectedFill,
    selectedHover: eeF.interaction.selectionHover,
    focusIndicator: eeF.interaction.focusRing,
  },
  contextual: {
    innovation: {
      family: 'violet' as const,
      purpose: 'AI, intelligence and automation',
      foreground: eeF.spectrum.violet.functional,
      hover: eeF.spectrum.violet.deep,
      accent: eeF.spectrum.violet.expressive,
      border: eeF.spectrum.violet.light,
      borderStrong: eeF.spectrum.violet.soft,
      background: eeF.spectrum.violet.tint,
    },
    selection: {
      family: 'indigo' as const,
      purpose: 'Selection and focus',
      foreground: eeF.spectrum.indigo.functional,
      hover: eeF.spectrum.indigo.deep,
      accent: eeF.spectrum.indigo.expressive,
      border: eeF.spectrum.indigo.light,
      borderStrong: eeF.spectrum.indigo.soft,
      background: eeF.spectrum.indigo.tint,
    },
    information: {
      family: 'blue' as const,
      purpose: 'Information and communication',
      foreground: eeF.spectrum.blue.functional,
      hover: eeF.spectrum.blue.deep,
      accent: eeF.spectrum.blue.expressive,
      border: eeF.spectrum.blue.light,
      borderStrong: eeF.spectrum.blue.soft,
      background: eeF.spectrum.blue.tint,
    },
    success: {
      family: 'green' as const,
      purpose: 'Success, approval and completion',
      foreground: eeF.spectrum.green.functional,
      hover: eeF.spectrum.green.deep,
      accent: eeF.spectrum.green.expressive,
      border: eeF.spectrum.green.light,
      borderStrong: eeF.spectrum.green.soft,
      background: eeF.spectrum.green.tint,
    },
    advisory: {
      family: 'yellow' as const,
      purpose: 'Advisory notices',
      foreground: eeF.spectrum.yellow.functional,
      hover: eeF.spectrum.yellow.deep,
      accent: eeF.spectrum.yellow.expressive,
      border: eeF.spectrum.yellow.light,
      borderStrong: eeF.spectrum.yellow.soft,
      background: eeF.spectrum.yellow.tint,
    },
    warning: {
      family: 'orange' as const,
      purpose: 'Warning and attention',
      foreground: eeF.spectrum.orange.functional,
      hover: eeF.spectrum.orange.deep,
      accent: eeF.spectrum.orange.expressive,
      border: eeF.spectrum.orange.light,
      borderStrong: eeF.spectrum.orange.soft,
      background: eeF.spectrum.orange.tint,
    },
    error: {
      family: 'red' as const,
      purpose: 'Errors and destructive actions',
      foreground: eeF.spectrum.red.functional,
      hover: eeF.spectrum.red.deep,
      accent: eeF.spectrum.red.expressive,
      border: eeF.spectrum.red.light,
      borderStrong: eeF.spectrum.red.soft,
      background: eeF.spectrum.red.tint,
    },
  },
  moduleShortcutsOptional: {
    'My Work': {
      family: 'indigo' as const,
      background: eeF.spectrum.indigo.tint,
      hoverBackground: eeF.spectrum.indigo.light,
      border: eeF.spectrum.indigo.light,
      hoverBorder: eeF.spectrum.indigo.soft,
      foreground: eeF.spectrum.indigo.functional,
    },
    Projects: {
      family: 'blue' as const,
      background: eeF.spectrum.blue.tint,
      hoverBackground: eeF.spectrum.blue.light,
      border: eeF.spectrum.blue.light,
      hoverBorder: eeF.spectrum.blue.soft,
      foreground: eeF.spectrum.blue.functional,
    },
    Library: {
      family: 'green' as const,
      background: eeF.spectrum.green.tint,
      hoverBackground: eeF.spectrum.green.light,
      border: eeF.spectrum.green.light,
      hoverBorder: eeF.spectrum.green.soft,
      foreground: eeF.spectrum.green.functional,
    },
    People: {
      family: 'yellow' as const,
      background: eeF.spectrum.yellow.tint,
      hoverBackground: eeF.spectrum.yellow.light,
      border: eeF.spectrum.yellow.light,
      hoverBorder: eeF.spectrum.yellow.soft,
      foreground: eeF.spectrum.yellow.functional,
    },
    Contacts: {
      family: 'orange' as const,
      background: eeF.spectrum.orange.tint,
      hoverBackground: eeF.spectrum.orange.light,
      border: eeF.spectrum.orange.light,
      hoverBorder: eeF.spectrum.orange.soft,
      foreground: eeF.spectrum.orange.functional,
    },
    Settings: {
      family: 'neutral' as const,
      background: eeF.neutral.disabledFill,
      hoverBackground: eeF.neutral.divider,
      border: eeF.neutral.divider,
      hoverBorder: eeF.neutral.controlBorder,
      foreground: eeF.neutral.strongSecondary,
    },
  },
} as const);

const eeS = EQUILIBRIUM_ENHANCED_SEMANTIC;

/**
 * OFFICIAL LOCKED BASELINE — Component token layer derived strictly from EQUILIBRIUM_ENHANCED_SEMANTIC.
 */
export const EQUILIBRIUM_ENHANCED_COMPONENT_TOKENS = deepFreeze({
  button: {
    primaryBg: eeS.action.primary,
    primaryHoverBg: eeS.action.primaryHover,
    primaryActiveBg: eeS.action.primaryActive,
    primaryText: eeS.text.onSolid,
    primaryTint: eeS.action.primaryFill,
    secondaryBg: eeS.surface.container,
    secondaryText: eeS.text.primary,
    secondaryBorder: eeS.border.functional,
    secondaryHoverBg: eeS.surface.hover,
    secondaryHoverBorder: eeS.text.strongSecondary,
    dangerBg: eeS.contextual.error.foreground,
    dangerHoverBg: eeS.contextual.error.hover,
    dangerTintBg: eeS.contextual.error.background,
    dangerBorder: eeS.contextual.error.border,
    linkColor: eeS.contextual.information.foreground,
    linkHoverColor: eeS.contextual.information.hover,
    disabledBg: eeS.surface.disabledBg,
    disabledText: eeS.text.disabled,
    disabledBorder: eeS.border.divider,
  },
  banner: {
    advisoryBg: eeS.contextual.advisory.background,
    advisoryBorder: eeS.contextual.advisory.borderStrong,
    advisoryAccent: eeS.contextual.advisory.accent,
    advisoryText: eeS.contextual.advisory.foreground,
    advisoryIcon: eeS.contextual.advisory.foreground,
    advisoryLink: eeS.contextual.information.foreground,
  },
  alert: {
    infoBg: eeS.contextual.information.background,
    infoBorder: eeS.contextual.information.border,
    infoAccent: eeS.contextual.information.accent,
    infoIcon: eeS.contextual.information.foreground,
    successBg: eeS.contextual.success.background,
    successBorder: eeS.contextual.success.border,
    successAccent: eeS.contextual.success.accent,
    successIcon: eeS.contextual.success.foreground,
    warningBg: eeS.contextual.warning.background,
    warningBorder: eeS.contextual.warning.border,
    warningAccent: eeS.contextual.warning.accent,
    warningIcon: eeS.contextual.warning.foreground,
    errorBg: eeS.contextual.error.background,
    errorBorder: eeS.contextual.error.border,
    errorAccent: eeS.contextual.error.accent,
    errorIcon: eeS.contextual.error.foreground,
  },
  card: {
    bg: eeS.surface.container,
    headerBg: eeS.surface.secondary,
    border: eeS.border.divider,
    hoverBorder: eeS.border.separation,
    emptyBg: eeS.surface.secondary,
  },
  calendar: {
    eventBg: eeS.contextual.information.background,
    eventBorder: eeS.contextual.information.border,
    eventAccent: eeS.contextual.information.accent,
    eventText: eeF.spectrum.blue.deep,
    todayBg: eeS.action.selectedBg,
    todayBorder: eeS.contextual.selection.border,
    todayText: eeS.action.selection,
  },
  progress: {
    activeBar: eeS.contextual.success.accent,
    infoBar: eeS.contextual.information.accent,
    exceptionBar: eeS.contextual.error.accent,
    trackBg: eeS.surface.disabledBg,
  },
  notification: {
    badgeBg: eeS.contextual.information.accent,
    unreadBg: eeS.contextual.information.background,
    unreadBorder: eeS.contextual.information.border,
  },
  navigation: {
    railBg: eeS.surface.container,
    itemText: eeS.text.primary,
    itemHoverBg: eeS.surface.hover,
    itemSelectedBg: eeS.action.selectedBg,
    itemSelectedHoverBg: eeS.action.selectedHover,
    itemSelectedText: eeS.action.selection,
    itemSelectedIndicator: eeS.action.selection,
    tabInkBar: eeS.action.selection,
    segmentedSelectedBg: eeS.action.selectedBg,
    segmentedSelectedBorder: eeS.contextual.selection.border,
    segmentedSelectedText: eeS.action.selection,
    sidebarItemText: eeS.text.primary,
    sidebarItemIcon: eeS.text.secondary,
    sidebarItemHoverBg: eeF.neutral.disabledFill,
    sidebarItemSelectedBg: '#F2F0F9',
    sidebarItemSelectedText: eeS.action.selection,
    sidebarItemSelectedIcon: eeS.action.selection,
  },
  table: {
    headerBg: eeS.surface.secondary,
    headerText: eeS.text.strongSecondary,
    rowBg: eeS.surface.container,
    rowHoverBg: eeS.surface.hover,
    rowSelectedBg: eeS.action.selectedBg,
    rowSelectedHoverBg: eeS.action.selectedHover,
    borderColor: eeS.border.divider,
  },
  input: {
    bg: eeS.surface.container,
    border: eeS.border.functional,
    hoverBorder: eeS.text.strongSecondary,
    focusBorder: eeS.action.focusIndicator,
    focusOutline: eeS.action.selectedBg,
    placeholder: eeS.text.secondary,
    disabledBg: eeS.surface.disabledBg,
    disabledText: eeS.text.disabled,
  },
  badgeAndTag: {
    neutralBg: eeS.surface.secondary,
    neutralBorder: eeS.border.divider,
    neutralText: eeS.text.primary,
    infoBg: eeS.contextual.information.background,
    infoBorder: eeS.contextual.information.border,
    infoText: eeS.contextual.information.foreground,
    successBg: eeS.contextual.success.background,
    successBorder: eeS.contextual.success.border,
    successText: eeS.contextual.success.foreground,
    warningBg: eeS.contextual.warning.background,
    warningBorder: eeS.contextual.warning.border,
    warningText: eeS.contextual.warning.foreground,
    advisoryBg: eeS.contextual.advisory.background,
    advisoryBorder: eeS.contextual.advisory.borderStrong,
    advisoryText: eeS.contextual.advisory.foreground,
    errorBg: eeS.contextual.error.background,
    errorBorder: eeS.contextual.error.border,
    errorText: eeS.contextual.error.foreground,
    aiBg: eeS.contextual.innovation.background,
    aiBorder: eeS.contextual.innovation.border,
    aiText: eeS.contextual.innovation.foreground,
  },
  ai: {
    spark: eeS.contextual.innovation.foreground,
    sparkExpressive: eeS.contextual.innovation.accent,
    badgeBg: eeS.contextual.innovation.foreground,
    badgeText: eeS.text.onSolid,
    sendBg: eeS.contextual.innovation.foreground,
    sendHoverBg: eeS.contextual.innovation.hover,
    sendDisabledBg: eeS.contextual.innovation.background,
    composerSend: {
      disabledBg: eeS.surface.disabledBg,
      disabledIcon: eeS.text.disabled,
      readyBg: '#F0EAF8',
      readyIcon: eeS.contextual.innovation.foreground,
      hoverBg: '#E5D9F4',
      hoverIcon: eeS.contextual.innovation.foreground,
      pressedBg: eeS.contextual.innovation.foreground,
      pressedIcon: eeS.text.onSolid,
    },
    chipBg: eeS.surface.container,
    chipBorder: eeS.contextual.innovation.border,
    chipHoverBg: eeS.contextual.innovation.background,
    chipHoverBorder: eeS.contextual.innovation.borderStrong,
    chipHoverText: eeS.contextual.innovation.hover,
    userBubbleBg: eeS.action.primaryFill,
  },
  chart: {
    series: [
      eeS.contextual.information.accent,
      eeS.contextual.success.accent,
      eeS.contextual.warning.accent,
      eeS.contextual.selection.accent,
      eeS.contextual.error.accent,
      eeS.contextual.innovation.accent,
    ] as const,
    unset: eeF.neutral.separation,
  },
  brand: {
    markBg: eeF.neutral.carbon,
    markFg: eeF.neutral.white,
    avatarBg: eeF.neutral.carbon,
  },
} as const);

export function buildEquilibriumEnhancedCssVars(): Record<string, string> {
  const c = EQUILIBRIUM_ENHANCED_COMPONENT_TOKENS;
  return {
    '--cw-brand-mark-bg': c.brand.markBg,
    '--cw-brand-mark-fg': c.brand.markFg,
    '--cw-avatar-bg': c.brand.avatarBg,
    '--cw-primary-action': eeS.action.primary,
    '--cw-primary-hover': eeS.action.primaryHover,
    '--cw-primary-active': eeS.action.primaryActive,
    '--cw-primary-tint': eeS.action.primaryFill,
    '--cw-surface-canvas': eeS.surface.pageCanvas,
    '--cw-surface-daylight': eeS.surface.secondary,
    '--cw-surface-section': eeS.surface.sectionFill,
    '--cw-surface-disabled': eeS.surface.disabledBg,
    '--cw-border-divider': eeS.border.divider,
    '--cw-border-separation': eeS.border.separation,
    '--cw-border-control': eeS.border.functional,
    '--cw-text-primary': eeS.text.primary,
    '--cw-text-secondary': eeS.text.secondary,
    '--cw-text-strong': eeS.text.strongSecondary,
    '--cw-text-disabled': eeS.text.disabled,
    '--cw-selection': eeS.action.selection,
    '--cw-selection-hover': eeF.spectrum.indigo.deep,
    '--cw-selection-accent': eeS.contextual.selection.accent,
    '--cw-selection-bg': eeS.action.selectedBg,
    '--cw-selection-bg-hover': eeS.action.selectedHover,
    '--cw-selection-border': eeS.contextual.selection.border,
    '--cw-selection-soft': eeS.contextual.selection.borderStrong,
    '--cw-sidebar-item-text': c.navigation.sidebarItemText,
    '--cw-sidebar-item-icon': c.navigation.sidebarItemIcon,
    '--cw-sidebar-item-hover-bg': c.navigation.sidebarItemHoverBg,
    '--cw-sidebar-item-selected-bg': c.navigation.sidebarItemSelectedBg,
    '--cw-sidebar-item-selected-text': c.navigation.sidebarItemSelectedText,
    '--cw-sidebar-item-selected-icon': c.navigation.sidebarItemSelectedIcon,
    '--cw-link': eeS.contextual.information.foreground,
    '--cw-link-hover': eeS.contextual.information.hover,
    '--cw-link-accent': eeS.contextual.information.accent,
    '--cw-link-bg': eeS.contextual.information.background,
    '--cw-link-border': eeS.contextual.information.border,
    '--cw-link-soft': eeS.contextual.information.borderStrong,
    '--cw-success': eeS.contextual.success.foreground,
    '--cw-success-hover': eeS.contextual.success.hover,
    '--cw-success-accent': eeS.contextual.success.accent,
    '--cw-success-bg': eeS.contextual.success.background,
    '--cw-success-border': eeS.contextual.success.border,
    '--cw-success-soft': eeS.contextual.success.borderStrong,
    '--cw-warning': eeS.contextual.warning.foreground,
    '--cw-warning-hover': eeS.contextual.warning.hover,
    '--cw-warning-accent': eeS.contextual.warning.accent,
    '--cw-warning-bg': eeS.contextual.warning.background,
    '--cw-warning-border-light': eeS.contextual.warning.border,
    '--cw-warning-border': eeS.contextual.warning.borderStrong,
    '--cw-advisory-fg': c.banner.advisoryText,
    '--cw-advisory-deep': eeS.contextual.advisory.hover,
    '--cw-advisory-icon': c.banner.advisoryIcon,
    '--cw-advisory-accent': c.banner.advisoryAccent,
    '--cw-advisory-bg': c.banner.advisoryBg,
    '--cw-advisory-border-light': eeS.contextual.advisory.border,
    '--cw-advisory-border': c.banner.advisoryBorder,
    '--cw-danger': c.button.dangerBg,
    '--cw-danger-hover': c.button.dangerHoverBg,
    '--cw-danger-accent': eeS.contextual.error.accent,
    '--cw-danger-bg': c.button.dangerTintBg,
    '--cw-danger-border': c.button.dangerBorder,
    '--cw-danger-soft': eeS.contextual.error.borderStrong,
    '--cw-ai': c.ai.spark,
    '--cw-ai-expressive': c.ai.sparkExpressive,
    '--cw-ai-hover': c.ai.sendHoverBg,
    '--cw-ai-active': c.ai.sendHoverBg,
    '--cw-ai-send-disabled-bg': c.ai.composerSend.disabledBg,
    '--cw-ai-send-disabled-icon': c.ai.composerSend.disabledIcon,
    '--cw-ai-send-bg': c.ai.composerSend.readyBg,
    '--cw-ai-send-icon': c.ai.composerSend.readyIcon,
    '--cw-ai-send-hover-bg': c.ai.composerSend.hoverBg,
    '--cw-ai-send-hover-icon': c.ai.composerSend.hoverIcon,
    '--cw-ai-send-pressed-bg': c.ai.composerSend.pressedBg,
    '--cw-ai-send-pressed-icon': c.ai.composerSend.pressedIcon,
    '--cw-ai-bg': eeS.contextual.innovation.background,
    '--cw-ai-border': c.ai.chipBorder,
    '--cw-ai-border-strong': c.ai.chipHoverBorder,
    '--cw-ai-chip-hover-text': c.ai.chipHoverText,
    '--cw-user-bubble': c.ai.userBubbleBg,
    '--cw-cal-event-bg': c.calendar.eventBg,
    '--cw-cal-event-border': c.calendar.eventBorder,
    '--cw-cal-event-accent': c.calendar.eventAccent,
    '--cw-cal-event-text': c.calendar.eventText,
    '--cw-notify-badge': c.notification.badgeBg,
    '--cw-progress-bar': c.progress.activeBar,
    '--cw-progress-track': c.progress.trackBg,
    '--cw-chart-1': c.chart.series[0],
    '--cw-chart-2': c.chart.series[1],
    '--cw-chart-3': c.chart.series[2],
    '--cw-chart-4': c.chart.series[3],
    '--cw-chart-5': c.chart.series[4],
    '--cw-chart-6': c.chart.series[5],
    '--cw-chart-unset': c.chart.unset,
    '--cw-tile-my-work-bg': eeS.moduleShortcutsOptional['My Work'].background,
    '--cw-tile-my-work-hover-bg': eeS.moduleShortcutsOptional['My Work'].hoverBackground,
    '--cw-tile-my-work-border': eeS.moduleShortcutsOptional['My Work'].border,
    '--cw-tile-my-work-hover-border': eeS.moduleShortcutsOptional['My Work'].hoverBorder,
    '--cw-tile-my-work-fg': eeS.moduleShortcutsOptional['My Work'].foreground,
    '--cw-tile-projects-bg': eeS.moduleShortcutsOptional.Projects.background,
    '--cw-tile-projects-hover-bg': eeS.moduleShortcutsOptional.Projects.hoverBackground,
    '--cw-tile-projects-border': eeS.moduleShortcutsOptional.Projects.border,
    '--cw-tile-projects-hover-border': eeS.moduleShortcutsOptional.Projects.hoverBorder,
    '--cw-tile-projects-fg': eeS.moduleShortcutsOptional.Projects.foreground,
    '--cw-tile-library-bg': eeS.moduleShortcutsOptional.Library.background,
    '--cw-tile-library-hover-bg': eeS.moduleShortcutsOptional.Library.hoverBackground,
    '--cw-tile-library-border': eeS.moduleShortcutsOptional.Library.border,
    '--cw-tile-library-hover-border': eeS.moduleShortcutsOptional.Library.hoverBorder,
    '--cw-tile-library-fg': eeS.moduleShortcutsOptional.Library.foreground,
    '--cw-tile-people-bg': eeS.moduleShortcutsOptional.People.background,
    '--cw-tile-people-hover-bg': eeS.moduleShortcutsOptional.People.hoverBackground,
    '--cw-tile-people-border': eeS.moduleShortcutsOptional.People.border,
    '--cw-tile-people-hover-border': eeS.moduleShortcutsOptional.People.hoverBorder,
    '--cw-tile-people-fg': eeS.moduleShortcutsOptional.People.foreground,
    '--cw-tile-contacts-bg': eeS.moduleShortcutsOptional.Contacts.background,
    '--cw-tile-contacts-hover-bg': eeS.moduleShortcutsOptional.Contacts.hoverBackground,
    '--cw-tile-contacts-border': eeS.moduleShortcutsOptional.Contacts.border,
    '--cw-tile-contacts-hover-border': eeS.moduleShortcutsOptional.Contacts.hoverBorder,
    '--cw-tile-contacts-fg': eeS.moduleShortcutsOptional.Contacts.foreground,
    '--cw-tile-settings-bg': eeS.moduleShortcutsOptional.Settings.background,
    '--cw-tile-settings-hover-bg': eeS.moduleShortcutsOptional.Settings.hoverBackground,
    '--cw-tile-settings-border': eeS.moduleShortcutsOptional.Settings.border,
    '--cw-tile-settings-hover-border': eeS.moduleShortcutsOptional.Settings.hoverBorder,
    '--cw-tile-settings-fg': eeS.moduleShortcutsOptional.Settings.foreground,
    '--cw-micro-spectrum': eeF.spectralEdge.gradient,
    '--cw-innovation': eeS.contextual.innovation.foreground,
    '--cw-innovation-bg': eeS.contextual.innovation.background,
    '--focus-ring': `0 0 0 2px ${eeS.action.focusIndicator}`,
    '--thumb-placeholder-a': eeS.surface.secondary,
    '--thumb-placeholder-b': eeS.border.divider,
    '--shadow-composer': '0 1px 3px rgba(24, 33, 55, 0.05)',
  };
}

export interface SectionTreatment {
  background: string;
  hoverBackground?: string;
  microEdge: string;
}

/**
 * Experimental section header visual treatments for Light Spectrum Balanced.
 * Configurable per section name or ID; not permanent semantic assignments.
 */
export interface SectionTreatmentConfig {
  byName?: Record<string, SectionTreatment>;
  byId?: Record<string, SectionTreatment>;
  ungrouped?: SectionTreatment;
  fallback?: SectionTreatment;
}

export const BALANCED_SECTION_TREATMENTS: SectionTreatmentConfig = {
  byName: {
    architecture: {
      background: '#F4F3FC',
      hoverBackground: '#ECEAFB',
      microEdge: '#5046C8',
    },
    interiors: {
      background: '#F1F8F6',
      hoverBackground: '#E6F3EF',
      microEdge: '#166D68',
    },
    competitions: {
      background: '#F6F2FC',
      hoverBackground: '#EDE6FA',
      microEdge: '#7650A8',
    },
  },
  ungrouped: {
    background: '#F7F8FA',
    hoverBackground: '#EFF1F5',
    microEdge: LIGHT_SPECTRUM_FOUNDATION.functionalBorder,
  },
  fallback: {
    background: LIGHT_SPECTRUM_FOUNDATION.secondarySurface,
    hoverBackground: LIGHT_SPECTRUM_FOUNDATION.neutralHover,
    microEdge: LIGHT_SPECTRUM_FOUNDATION.functionalBorder,
  },
};

export function resolveSectionTreatment(
  target: { id: string; name?: string } | 'ungrouped',
  config: SectionTreatmentConfig | false | undefined,
): SectionTreatment | null {
  if (!config) return null;
  if (target === 'ungrouped') return config.ungrouped ?? config.fallback ?? null;
  const byId = config.byId?.[target.id];
  if (byId) return byId;
  const key = target.name?.trim().toLowerCase();
  if (key && config.byName?.[key]) return config.byName[key];
  return config.fallback ?? null;
}

export function useDesignTokens() {
  return theme.useToken();
}

/**
 * Authoritative mapping from legacy CWOS CSS variables to Ant Design v6 tokens.
 * Used by the compatibility bridge and Phase 4-6 migrations.
 */
export const LEGACY_TO_ANTD_TOKEN_MAP = {
  '--bg': 'colorBgLayout',
  '--surface-subtle': 'colorBgContainer',
  '--surface-muted': 'colorFillSecondary',
  '--surface-active': 'colorPrimaryBg',
  '--text': 'colorText',
  '--text-muted': 'colorTextSecondary',
  '--text-subtle': 'colorTextTertiary',
  '--border': 'colorBorderSecondary',
  '--border-strong': 'colorBorder',
  '--accent': 'colorPrimary',
  '--accent-hover': 'colorPrimaryHover',
  '--accent-ink': 'colorTextLightSolid',
  '--danger': 'colorError',
  '--danger-bg': 'colorErrorBg',
  '--font-sans': 'fontFamily',
  '--radius-sm': 'borderRadiusSM',
  '--radius-md': 'borderRadius',
  '--radius-lg': 'borderRadiusLG',
  '--shadow-pop': 'boxShadowSecondary',
  '--t-fast': 'motionDurationFast',
  '--t-med': 'motionDurationMid',
} as const;
