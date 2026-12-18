import type { GlobalToken } from 'antd';

/**
 * Ant Design 6.7.2 is the only visual foundation. Application layout CSS (shell, panels, composer, chat) still
 * names a few CSS variables; every one of them is filled here from the official resolved design token, so no
 * colour, radius, font, shadow or spacing value is defined anywhere else.
 *
 * Former custom colour families map onto Ant Design's own semantic families: primary, info (link), success,
 * warning, error and neutral fills.
 */
export function buildAntdCssVariables(token: GlobalToken): Record<string, string> {
  const px = (value: number) => `${value}px`;
  const primary = {
    base: token.colorPrimary,
    hover: token.colorPrimaryHover,
    active: token.colorPrimaryActive,
    bg: token.colorPrimaryBg,
    bgHover: token.colorPrimaryBgHover,
    border: token.colorPrimaryBorder,
    borderHover: token.colorPrimaryBorderHover,
    text: token.colorPrimaryText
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
    '--cw-bg-subtle': token.colorFillQuaternary,
    '--cw-bg-daylight': token.colorFillQuaternary,
    '--cw-surface-daylight': token.colorFillQuaternary,
    '--cw-surface-section': token.colorFillQuaternary,
    '--cw-bg-hover': token.colorFillTertiary,
    '--cw-bg-active-soft': token.colorFillSecondary,
    '--cw-surface-disabled': token.colorBgContainerDisabled,
    '--cw-progress-track': token.colorFillSecondary,
    // Borders
    '--cw-border-subtle': token.colorBorderSecondary,
    '--cw-border-divider': token.colorSplit,
    '--cw-border-hairline': token.colorBorderSecondary,
    '--cw-border-separation': token.colorSplit,
    '--cw-border-strong': token.colorBorder,
    '--cw-border-control': token.colorBorder,
    '--cw-profile-outline': token.colorText,
    // Primary (actions, selection, focus)
    '--cw-primary-action': primary.base,
    '--cw-primary-hover': primary.hover,
    '--cw-primary-active': primary.active,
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
    '--cw-sidebar-item-hover-bg': token.colorFillTertiary,
    '--cw-sidebar-item-selected-bg': primary.bg,
    '--cw-sidebar-item-selected-text': primary.text,
    '--cw-sidebar-item-selected-icon': primary.text,
    '--cw-brand-mark-bg': primary.base,
    '--cw-brand-mark-fg': token.colorTextLightSolid,
    '--cw-user-bubble': primary.bg,
    '--cw-avatar-bg': token.colorFill,
    // AI surfaces now use the primary family, as in Ant Design's own components.
    '--cw-ai': primary.base,
    '--cw-ai-expressive': primary.base,
    '--cw-ai-bg': primary.bg,
    '--cw-ai-border': primary.border,
    '--cw-ai-border-strong': primary.borderHover,
    '--cw-ai-chip-hover-text': primary.text,
    '--cw-ai-send-bg': primary.base,
    '--cw-ai-send-icon': token.colorTextLightSolid,
    '--cw-ai-send-hover-bg': primary.hover,
    '--cw-ai-send-hover-icon': token.colorTextLightSolid,
    '--cw-ai-send-pressed-bg': primary.active,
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
    // Links and information
    '--cw-link': token.colorLink,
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
    '--cw-danger-text': token.colorErrorText,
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
    '--cw-advisory-accent': token.colorWarning,
    '--cw-advisory-bg': token.colorWarningBg,
    '--cw-advisory-border': token.colorWarningBorder,
    '--cw-advisory-fg': token.colorWarningText,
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
    // Charts: Ant Design preset colours, step 6.
    '--cw-chart-1': token.blue6,
    '--cw-chart-2': token.green6,
    '--cw-chart-3': token.gold6,
    '--cw-chart-4': token.purple6,
    '--cw-chart-5': token.cyan6,
    '--cw-chart-6': token.magenta6,
    '--cw-chart-unset': token.colorFill,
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
