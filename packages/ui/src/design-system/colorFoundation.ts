import type { ThemeConfig } from 'antd';

/**
 * Centralised Light-mode Color Foundation for Creative Work OS:
 * - 78% Neutral (backgrounds, surfaces, structure)
 * - 8% Carbon (primary text, default icons, primary action buttons)
 * - 14% Semantic Spectrum (Violet collaboration, Indigo AI, Blue brand/selection,
 *   Green success, Yellow advisory, Orange warning, Red error/destructive)
 *
 * Strictly colour-only tokens: no typography, spacing, border-radius or layout changes.
 */
export const COLOR_FOUNDATION = {
  neutral: {
    white: '#FFFFFF',
    daylight: '#FAFAFC',
    sectionHover: '#F7F8FA',
    disabledFill: '#F0F1F4',
    divider: '#E5E7EC',
    separation: '#D5D8DF',
    disabledText: '#A2A9B8',
    controlBorder: '#858D9B'
  },
  carbon: {
    base: '#182137',
    strongSecondary: '#424956',
    secondaryText: '#646B78',
    deep: '#101827',
    foreground: '#FFFFFF',
    actionTint: '#F0F1F4'
  },
  violet: {
    tint: '#F3EDFF',
    light: '#E7D5FF',
    soft: '#C8A9F4',
    spectrum: '#A184E3',
    functional: '#7650A8',
    deep: '#4D307D'
  },
  indigo: {
    tint: '#F3F2FC',
    light: '#DCD8FF',
    soft: '#ABA5F5',
    spectrum: '#7971E4',
    functional: '#5046C8',
    deep: '#302A80'
  },
  blue: {
    tint: '#EDF5FF',
    light: '#CCE4FF',
    soft: '#8ABEFF',
    spectrum: '#4385DE',
    functional: '#2458AE',
    deep: '#193B75'
  },
  green: {
    tint: '#EDF8F2',
    light: '#BCEBD5',
    soft: '#76D5AC',
    spectrum: '#39A982',
    functional: '#226C53',
    deep: '#164D3D'
  },
  yellow: {
    tint: '#FFF5D9',
    light: '#FFF0B5',
    soft: '#FFE48A',
    spectrum: '#FFD66E',
    functional: '#795300',
    deep: '#543900'
  },
  orange: {
    tint: '#FFF1E7',
    light: '#FFDEC0',
    soft: '#FFB477',
    spectrum: '#EF965A',
    functional: '#9B4C19',
    deep: '#713216'
  },
  red: {
    tint: '#FDECF0',
    light: '#FFC9D0',
    soft: '#F77B89',
    spectrum: '#D95567',
    functional: '#A92E43',
    deep: '#651D30'
  }
} as const;

export const SEMANTIC_COLOR_TOKENS = {
  collaboration: {
    bg: COLOR_FOUNDATION.violet.tint,
    bgHover: COLOR_FOUNDATION.violet.light,
    border: COLOR_FOUNDATION.violet.soft,
    accent: COLOR_FOUNDATION.violet.spectrum,
    fg: COLOR_FOUNDATION.violet.functional,
    deep: COLOR_FOUNDATION.violet.deep
  },
  innovation: {
    bg: COLOR_FOUNDATION.indigo.tint,
    bgHover: COLOR_FOUNDATION.indigo.light,
    border: COLOR_FOUNDATION.indigo.soft,
    accent: COLOR_FOUNDATION.indigo.spectrum,
    fg: COLOR_FOUNDATION.indigo.functional,
    deep: COLOR_FOUNDATION.indigo.deep
  },
  advisory: {
    bg: COLOR_FOUNDATION.yellow.tint,
    bgHover: COLOR_FOUNDATION.yellow.light,
    border: COLOR_FOUNDATION.yellow.soft,
    accent: COLOR_FOUNDATION.yellow.spectrum,
    fg: COLOR_FOUNDATION.yellow.functional,
    deep: COLOR_FOUNDATION.yellow.deep
  }
} as const;

export const LIGHT_ANTD_COLOR_TOKENS: NonNullable<ThemeConfig['token']> = {
  colorPrimary: '#4385DE',
  colorPrimaryBg: '#EDF5FF',
  colorPrimaryBgHover: '#CCE4FF',
  colorPrimaryBorder: '#8ABEFF',
  colorPrimaryHover: '#2458AE',
  colorPrimaryActive: '#193B75',
  colorPrimaryText: '#2458AE',

  colorInfo: '#4385DE',
  colorInfoBg: '#EDF5FF',
  colorInfoBorder: '#8ABEFF',
  colorInfoText: '#2458AE',

  colorSuccess: '#39A982',
  colorSuccessBg: '#EDF8F2',
  colorSuccessBorder: '#76D5AC',
  colorSuccessText: '#226C53',

  colorWarning: '#EF965A',
  colorWarningBg: '#FFF1E7',
  colorWarningBorder: '#FFB477',
  colorWarningText: '#9B4C19',

  colorError: '#D95567',
  colorErrorBg: '#FDECF0',
  colorErrorBorder: '#F77B89',
  colorErrorText: '#A92E43',

  colorTextBase: '#182137',
  colorText: '#182137',
  colorTextSecondary: '#424956',
  colorTextTertiary: '#646B78',
  colorTextDisabled: '#A2A9B8',
  colorTextPlaceholder: '#646B78',

  colorBgBase: '#FFFFFF',
  colorBgContainer: '#FFFFFF',
  colorBgLayout: '#FAFAFC',
  colorBgElevated: '#FFFFFF',
  colorBgContainerDisabled: '#F0F1F4',

  colorBorder: '#D5D8DF',
  colorBorderSecondary: '#E5E7EC',
  colorSplit: '#E5E7EC',

  colorLink: '#2458AE',
  colorLinkHover: '#4385DE',
  colorLinkActive: '#193B75',

  controlItemBgHover: '#F7F8FA',
  controlItemBgActive: '#EDF5FF',
  controlItemBgActiveHover: '#CCE4FF'
};

export const LIGHT_ANTD_BUTTON_TOKENS = {
  colorPrimary: '#182137',
  colorPrimaryHover: '#424956',
  colorPrimaryActive: '#101827',
  primaryColor: '#FFFFFF',
  primaryShadow: 'none',
  colorBgContainerDisabled: '#F0F1F4',
  colorTextDisabled: '#A2A9B8',
  // White text needs the functional Red behind it (WCAG AA); lines and icons elsewhere keep the spectrum Red.
  colorError: COLOR_FOUNDATION.red.functional,
  colorErrorHover: COLOR_FOUNDATION.red.deep,
  colorErrorActive: COLOR_FOUNDATION.red.deep
} as const;

export const LIGHT_ANTD_BADGE_TOKENS = { colorError: COLOR_FOUNDATION.red.functional } as const;

/**
 * The card before the workspace, as the owner drew it on 2026-12-25: one dark look in every appearance. These colours belong
 * to that card only. The workspace keeps the palette above.
 */
export const AUTH_BLUE = '#1677FF';
export const AUTH_THEME: ThemeConfig = {
  token: {
    colorPrimary: AUTH_BLUE, colorLink: AUTH_BLUE, colorBgLayout: '#101010', colorBgContainer: '#151515', colorBgElevated: '#151515', colorBorder: '#383838', colorBorderSecondary: '#383838',
    colorText: '#F5F5F5', colorTextPlaceholder: '#8C8C8C', borderRadius: 4, controlHeight: 38, fontSize: 13
  },
  // The bright blue as given, for the button as well. The dark algorithm would dim it.
  components: { Button: { colorPrimary: AUTH_BLUE, colorPrimaryHover: '#4096FF', colorPrimaryActive: '#0958D9', primaryShadow: 'none', defaultShadow: 'none', defaultBg: '#151515', fontWeight: 600 }, Input: { colorBgContainer: '#151515' } }
};
