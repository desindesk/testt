import type { GlobalToken } from 'antd';
import { COLOR_FOUNDATION, SEMANTIC_COLOR_TOKENS } from './colorFoundation.js';

/**
 * Ant Design 6.7.2 is the only visual foundation. Application layout CSS (shell, panels, composer, chat) still
 * names a few CSS variables; every one of them is filled here from the official resolved design token, so no
 * colour, radius, font, shadow or spacing value is defined anywhere else.
 *
 * Former custom colour families map onto Ant Design's own semantic families: primary, info (link), success,
 * warning, error and neutral fills.
 */
export function buildAntdCssVariables(token: GlobalToken, isDark = false): Record<string, string> {
  const px = (value: number) => `${value}px`;
  const primary = {
    base: token.colorPrimary,
    hover: token.colorPrimaryHover,
    active: token.colorPrimaryActive,
    bg: token.colorPrimaryBg,
    bgHover: token.colorPrimaryBgHover,
    border: token.colorPrimaryBorder,
    borderHover: token.colorPrimaryBorderHover,
    // In Dark, the official text blue is 2.5:1 on its own tint; blue-8 of the same official palette meets WCAG AA.
    text: isDark ? token.blue8 : token.colorPrimaryText
  };
  const vars: Record<string, string> = {
    // Text
    '--cw-text-primary': token.colorText,
    '--cw-text-strong': token.colorTextHeading,
    '--cw-text-secondary': token.colorTextSecondary,
    '--cw-text-muted': token.colorTextTertiary,
    '--cw-text-disabled': token.colorTextDisabled,
    '--cw-text-on-accent': token.colorTextLightSolid,
    '--cw-text-on-solid': token.colorTextLightSolid,
    // Surfaces
    '--cw-bg-canvas': token.colorBgLayout,
    '--cw-surface-canvas': token.colorBgLayout,
    '--cw-bg-surface': token.colorBgContainer,
    '--cw-bg-elevated': token.colorBgElevated,
    '--cw-bg-mask': token.colorBgMask,
    // Lighter than behind a dialog: Home stays recognisable behind the AI & Search window.
    '--cw-ai-dim': isDark ? token.colorBgMask : `color-mix(in srgb, ${COLOR_FOUNDATION.carbon.base} 14%, transparent)`,
    '--cw-bg-subtle': isDark ? token.colorFillQuaternary : COLOR_FOUNDATION.neutral.sectionHover,
    // The page scrolls behind the header, so in Dark it may not be a see-through colour.
    '--cw-bg-header': isDark ? token.colorBgContainer : COLOR_FOUNDATION.neutral.daylight,
    '--cw-bg-daylight': isDark ? token.colorFillQuaternary : COLOR_FOUNDATION.neutral.daylight,
    '--cw-surface-daylight': isDark ? token.colorFillQuaternary : COLOR_FOUNDATION.neutral.daylight,
    '--cw-surface-section': isDark ? token.colorFillQuaternary : COLOR_FOUNDATION.neutral.sectionHover,
    '--cw-bg-hover': isDark ? token.colorFillTertiary : COLOR_FOUNDATION.neutral.sectionHover,
    '--cw-bg-active-soft': isDark ? token.colorFillSecondary : COLOR_FOUNDATION.neutral.disabledFill,
    '--cw-surface-disabled': token.colorBgContainerDisabled,
    '--cw-progress-track': isDark ? token.colorFillSecondary : COLOR_FOUNDATION.neutral.disabledFill,
    // Borders
    '--cw-border-subtle': token.colorBorderSecondary,
    '--cw-border-divider': token.colorSplit,
    '--cw-border-hairline': token.colorBorderSecondary,
    '--cw-border-separation': token.colorBorder,
    '--cw-border-strong': token.colorBorder,
    '--cw-border-control': isDark ? token.colorBorder : COLOR_FOUNDATION.neutral.controlBorder,
    '--cw-profile-outline': token.colorText,
    // The dark message bar: Ant Design's own spotlight colour
    '--cw-toast-bg': isDark ? token.colorBgSpotlight : COLOR_FOUNDATION.carbon.base,
    '--cw-toast-text': token.colorTextLightSolid,
    '--cw-toast-hover': COLOR_FOUNDATION.carbon.strongSecondary,
    // Primary actions (Carbon in Light mode; official AntD primary in Dark mode)
    '--cw-primary-action': isDark ? primary.base : COLOR_FOUNDATION.carbon.base,
    '--cw-primary-hover': isDark ? primary.hover : COLOR_FOUNDATION.carbon.strongSecondary,
    '--cw-primary-active': isDark ? primary.active : COLOR_FOUNDATION.carbon.deep,
    '--cw-accent-primary': primary.base,
    '--cw-accent-text': primary.text,
    '--cw-carbon': token.colorText,
    '--cw-selection': primary.base,
    '--cw-selection-accent': primary.base,
    '--cw-selection-hover': primary.hover,
    '--cw-selection-bg': primary.bg,
    '--cw-selection-bg-hover': primary.bgHover,
    '--cw-selection-border': primary.border,
    '--cw-selection-fg': primary.text,
    '--cw-selection-text': primary.text,
    '--cw-sidebar-item-text': token.colorText,
    '--cw-sidebar-item-icon': token.colorTextSecondary,
    '--cw-sidebar-item-hover-bg': isDark ? token.colorFillTertiary : COLOR_FOUNDATION.neutral.sectionHover,
    '--cw-sidebar-item-selected-bg': primary.bg,
    '--cw-sidebar-item-selected-text': primary.text,
    '--cw-sidebar-item-selected-icon': primary.text,
    '--cw-brand-mark-bg': primary.base,
    '--cw-brand-mark-fg': token.colorTextLightSolid,
    '--cw-user-bubble': isDark ? primary.bg : SEMANTIC_COLOR_TOKENS.innovation.bg,
    // Human Collaboration (Violet in Light mode)
    '--cw-collab-bg': isDark ? token.colorFillQuaternary : SEMANTIC_COLOR_TOKENS.collaboration.bg,
    '--cw-collab-bg-hover': isDark ? token.colorFillTertiary : SEMANTIC_COLOR_TOKENS.collaboration.bgHover,
    '--cw-collab-border': isDark ? token.colorBorder : SEMANTIC_COLOR_TOKENS.collaboration.border,
    '--cw-collab-accent': isDark ? primary.base : SEMANTIC_COLOR_TOKENS.collaboration.accent,
    '--cw-collab-fg': isDark ? primary.text : SEMANTIC_COLOR_TOKENS.collaboration.fg,
    '--cw-collab-deep': isDark ? primary.active : SEMANTIC_COLOR_TOKENS.collaboration.deep,
    '--cw-avatar-bg': isDark ? token.colorFill : SEMANTIC_COLOR_TOKENS.collaboration.fg,
    // Innovation & AI (Indigo in Light mode)
    '--cw-innovation-bg': isDark ? primary.bg : SEMANTIC_COLOR_TOKENS.innovation.bg,
    '--cw-innovation-bg-hover': isDark ? primary.bgHover : SEMANTIC_COLOR_TOKENS.innovation.bgHover,
    '--cw-innovation-border': isDark ? primary.border : SEMANTIC_COLOR_TOKENS.innovation.border,
    '--cw-innovation-accent': isDark ? primary.base : SEMANTIC_COLOR_TOKENS.innovation.accent,
    '--cw-innovation-fg': isDark ? primary.text : SEMANTIC_COLOR_TOKENS.innovation.fg,
    '--cw-innovation-deep': isDark ? primary.active : SEMANTIC_COLOR_TOKENS.innovation.deep,
    '--cw-ai': isDark ? primary.base : SEMANTIC_COLOR_TOKENS.innovation.accent,
    '--cw-ai-expressive': isDark ? primary.base : SEMANTIC_COLOR_TOKENS.innovation.fg,
    '--cw-ai-bg': isDark ? primary.bg : SEMANTIC_COLOR_TOKENS.innovation.bg,
    '--cw-ai-border': isDark ? primary.border : SEMANTIC_COLOR_TOKENS.innovation.border,
    '--cw-ai-border-strong': isDark ? primary.borderHover : SEMANTIC_COLOR_TOKENS.innovation.accent,
    '--cw-ai-chip-hover-text': isDark ? primary.text : SEMANTIC_COLOR_TOKENS.innovation.fg,
    '--cw-ai-send-bg': isDark ? primary.base : SEMANTIC_COLOR_TOKENS.innovation.fg,
    '--cw-ai-send-icon': token.colorTextLightSolid,
    '--cw-ai-send-hover-bg': isDark ? primary.hover : SEMANTIC_COLOR_TOKENS.innovation.deep,
    '--cw-ai-send-hover-icon': token.colorTextLightSolid,
    '--cw-ai-send-pressed-bg': isDark ? primary.active : SEMANTIC_COLOR_TOKENS.innovation.deep,
    '--cw-ai-send-pressed-icon': token.colorTextLightSolid,
    '--cw-ai-send-disabled-bg': token.colorBgContainerDisabled,
    '--cw-ai-send-disabled-icon': token.colorTextDisabled,
    // Calendar events and tiles
    '--cw-cal-event-bg': primary.bg,
    '--cw-cal-event-border': primary.border,
    '--cw-cal-event-text': primary.text,
    '--cw-cal-event-accent': primary.base,
    '--cw-tile-bg': token.colorFillQuaternary,
    '--cw-tile-hover-bg': token.colorFillTertiary,
    '--cw-tile-border': token.colorBorderSecondary,
    '--cw-tile-hover-border': token.colorBorder,
    '--cw-tile-fg': token.colorText,
    '--cw-group-header-bg': isDark ? token.colorFillSecondary : '#E5E7EC',
    '--cw-group-header-hover-bg': isDark ? token.colorFill : token.colorFillSecondary,
    // Ordered Home shortcut tile spectrum (V, I, B, G, Y, O, R) in Light mode
    '--cw-home-tile-1-bg': isDark ? token.colorFillQuaternary : COLOR_FOUNDATION.violet.tint,
    '--cw-home-tile-1-hover-bg': isDark ? token.colorFillTertiary : COLOR_FOUNDATION.violet.light,
    '--cw-home-tile-1-border': isDark ? token.colorBorderSecondary : COLOR_FOUNDATION.violet.soft,
    '--cw-home-tile-1-fg': isDark ? token.colorText : COLOR_FOUNDATION.violet.functional,
    '--cw-home-tile-2-bg': isDark ? token.colorFillQuaternary : COLOR_FOUNDATION.indigo.tint,
    '--cw-home-tile-2-hover-bg': isDark ? token.colorFillTertiary : COLOR_FOUNDATION.indigo.light,
    '--cw-home-tile-2-border': isDark ? token.colorBorderSecondary : COLOR_FOUNDATION.indigo.soft,
    '--cw-home-tile-2-fg': isDark ? token.colorText : COLOR_FOUNDATION.indigo.functional,
    '--cw-home-tile-3-bg': isDark ? token.colorFillQuaternary : COLOR_FOUNDATION.blue.tint,
    '--cw-home-tile-3-hover-bg': isDark ? token.colorFillTertiary : COLOR_FOUNDATION.blue.light,
    '--cw-home-tile-3-border': isDark ? token.colorBorderSecondary : COLOR_FOUNDATION.blue.soft,
    '--cw-home-tile-3-fg': isDark ? token.colorText : COLOR_FOUNDATION.blue.functional,
    '--cw-home-tile-4-bg': isDark ? token.colorFillQuaternary : COLOR_FOUNDATION.green.tint,
    '--cw-home-tile-4-hover-bg': isDark ? token.colorFillTertiary : COLOR_FOUNDATION.green.light,
    '--cw-home-tile-4-border': isDark ? token.colorBorderSecondary : COLOR_FOUNDATION.green.soft,
    '--cw-home-tile-4-fg': isDark ? token.colorText : COLOR_FOUNDATION.green.functional,
    '--cw-home-tile-5-bg': isDark ? token.colorFillQuaternary : COLOR_FOUNDATION.yellow.tint,
    '--cw-home-tile-5-hover-bg': isDark ? token.colorFillTertiary : COLOR_FOUNDATION.yellow.light,
    '--cw-home-tile-5-border': isDark ? token.colorBorderSecondary : COLOR_FOUNDATION.yellow.soft,
    '--cw-home-tile-5-fg': isDark ? token.colorText : COLOR_FOUNDATION.yellow.functional,
    '--cw-home-tile-6-bg': isDark ? token.colorFillQuaternary : COLOR_FOUNDATION.orange.tint,
    '--cw-home-tile-6-hover-bg': isDark ? token.colorFillTertiary : COLOR_FOUNDATION.orange.light,
    '--cw-home-tile-6-border': isDark ? token.colorBorderSecondary : COLOR_FOUNDATION.orange.soft,
    '--cw-home-tile-6-fg': isDark ? token.colorText : COLOR_FOUNDATION.orange.functional,
    '--cw-home-tile-7-bg': isDark ? token.colorFillQuaternary : COLOR_FOUNDATION.red.tint,
    '--cw-home-tile-7-hover-bg': isDark ? token.colorFillTertiary : COLOR_FOUNDATION.red.light,
    '--cw-home-tile-7-border': isDark ? token.colorBorderSecondary : COLOR_FOUNDATION.red.soft,
    '--cw-home-tile-7-fg': isDark ? token.colorText : COLOR_FOUNDATION.red.functional,
    // Links and information
    '--cw-link': isDark ? token.blue8 : token.colorLink,
    '--cw-link-accent': token.colorLinkHover,
    '--cw-link-bg': token.colorInfoBg,
    '--cw-link-soft': token.colorInfoBg,
    '--cw-link-border': token.colorInfoBorder,
    // Error
    '--cw-danger': token.colorError,
    '--cw-danger-hover': token.colorErrorHover,
    '--cw-danger-accent': token.colorError,
    '--cw-danger-bg': token.colorErrorBg,
    '--cw-danger-border': token.colorErrorBorder,
    '--cw-danger-text': isDark ? token.colorErrorTextHover : token.colorErrorText,
    '--cw-status-danger': token.colorError,
    '--cw-status-danger-bg': token.colorErrorBg,
    '--cw-status-danger-border': token.colorErrorBorder,
    '--cw-status-danger-text': token.colorErrorText,
    // Warning (also the former advisory yellow)
    '--cw-warning': token.colorWarning,
    '--cw-warning-accent': token.colorWarning,
    '--cw-warning-bg': token.colorWarningBg,
    '--cw-warning-border': token.colorWarningBorder,
    '--cw-warning-border-light': token.colorWarningBorder,
    '--cw-warning-text': token.colorWarningText,
    '--cw-status-warning': token.colorWarning,
    '--cw-status-warning-bg': token.colorWarningBg,
    '--cw-status-warning-border': token.colorWarningBorder,
    '--cw-status-warning-text': token.colorWarningText,
    // Advisory (Yellow in Light mode)
    '--cw-advisory-accent': isDark ? token.colorWarning : SEMANTIC_COLOR_TOKENS.advisory.accent,
    '--cw-advisory-bg': isDark ? token.colorWarningBg : SEMANTIC_COLOR_TOKENS.advisory.bg,
    '--cw-advisory-bg-hover': isDark ? token.colorWarningBgHover : SEMANTIC_COLOR_TOKENS.advisory.bgHover,
    '--cw-advisory-border': isDark ? token.colorWarningBorder : SEMANTIC_COLOR_TOKENS.advisory.border,
    '--cw-advisory-fg': isDark ? token.colorWarningText : SEMANTIC_COLOR_TOKENS.advisory.fg,
    '--cw-advisory-deep': isDark ? token.colorWarningActive : SEMANTIC_COLOR_TOKENS.advisory.deep,
    // Success
    '--cw-success': token.colorSuccess,
    '--cw-success-accent': token.colorSuccess,
    '--cw-success-bg': token.colorSuccessBg,
    '--cw-success-border': token.colorSuccessBorder,
    '--cw-success-text': token.colorSuccessText,
    '--cw-status-success-bg': token.colorSuccessBg,
    '--cw-status-success-border': token.colorSuccessBorder,
    '--cw-status-success-text': token.colorSuccessText,
    // Neutral status
    '--cw-status-neutral-bg': token.colorFillQuaternary,
    '--cw-status-neutral-border': token.colorBorderSecondary,
    '--cw-status-neutral-text': token.colorTextSecondary,
    // Charts: Color Foundation spectrum. Red stays reserved for errors.
    '--cw-chart-1': COLOR_FOUNDATION.blue.spectrum,
    '--cw-chart-2': COLOR_FOUNDATION.green.spectrum,
    '--cw-chart-3': COLOR_FOUNDATION.yellow.spectrum,
    '--cw-chart-4': COLOR_FOUNDATION.violet.spectrum,
    '--cw-chart-5': COLOR_FOUNDATION.orange.spectrum,
    '--cw-chart-6': COLOR_FOUNDATION.indigo.spectrum,
    '--cw-chart-unset': token.colorFill,
    // The familiar colour of a folder. Always beside its name.
    '--cw-folder': COLOR_FOUNDATION.yellow.spectrum,
    '--cw-folder-text': COLOR_FOUNDATION.carbon.base,
    // Geometry
    '--cw-radius-sm': px(token.borderRadiusSM),
    '--cw-radius-md': px(token.borderRadius),
    '--cw-radius-lg': px(token.borderRadiusLG),
    '--cw-radius-pill': '9999px',
    '--cw-shadow-sm': token.boxShadowTertiary,
    '--cw-shadow-md': token.boxShadowSecondary,
    '--cw-shadow-lg': token.boxShadow,
    '--cw-shadow-popover': token.boxShadowSecondary,
    '--cw-space-1': px(token.sizeXXS),
    '--cw-space-2': px(token.sizeXS),
    '--cw-space-3': px(token.sizeSM),
    '--cw-space-4': px(token.size),
    '--cw-space-5': px(token.sizeMD),
    '--cw-space-6': px(token.sizeLG),
    '--cw-space-8': px(token.sizeXL),
    '--cw-space-10': px(token.sizeXXL),
    '--cw-space-12': px(token.sizeXXL),
    '--cw-font-sans': token.fontFamily,
    '--cw-font-mono': token.fontFamilyCode,
    // Layout (Ant Design Layout defaults: 64px header, 200px sider)
    '--cw-header-height': px(64),
    '--cw-sidebar-width': px(220),
    '--cw-home-search-max-width': px(730),
    '--cw-z-popover': String(token.zIndexPopupBase + 50),
    '--cw-z-drawer': String(token.zIndexPopupBase)
  };
  // Names the shell set before, kept so nothing is undefined while they are retired.
  vars['--cwos-ant-color-text'] = token.colorText;
  vars['--cwos-ant-color-text-secondary'] = token.colorTextSecondary;
  vars['--cwos-ant-color-text-tertiary'] = token.colorTextTertiary;
  vars['--cwos-ant-color-text-light-solid'] = token.colorTextLightSolid;
  vars['--cwos-ant-color-primary'] = primary.base;
  vars['--cwos-ant-color-primary-hover'] = primary.hover;
  vars['--cwos-ant-color-primary-bg'] = primary.bg;
  vars['--cwos-ant-color-bg-layout'] = token.colorBgLayout;
  vars['--cwos-ant-color-bg-container'] = token.colorBgContainer;
  vars['--cwos-ant-color-bg-elevated'] = token.colorBgElevated;
  vars['--cwos-ant-color-border'] = token.colorBorder;
  vars['--cwos-ant-color-border-secondary'] = token.colorBorderSecondary;
  vars['--cwos-ant-color-fill-tertiary'] = token.colorFillTertiary;
  vars['--cwos-ant-color-fill-quaternary'] = token.colorFillQuaternary;
  vars['--cwos-ant-font-family'] = token.fontFamily;
  return vars;
}
