import { theme, type ThemeConfig } from 'antd';
import {
  EQUILIBRIUM_ENHANCED_COMPONENT_TOKENS,
  EQUILIBRIUM_ENHANCED_FOUNDATION,
  EQUILIBRIUM_ENHANCED_SEMANTIC,
  LIGHT_SPECTRUM_EQUILIBRIUM,
  LIGHT_SPECTRUM_FOUNDATION,
  OFFICIAL_DESIGN_SYSTEM_VARIANT,
  type DesignSystemVariant,
} from './tokens.js';

export const CWOS_FONT_FAMILY =
  "'Inter Variable', Inter, 'Segoe UI', system-ui, -apple-system, sans-serif";

const BASE_COMPONENT_TOKENS = {
  Menu: {
    itemHeight: 38,
    itemMarginBlock: 2,
    itemMarginInline: 0,
    itemBorderRadius: 8,
    iconSize: 16,
  },
  Tree: {
    titleHeight: 32,
    indentSize: 16,
  },
} as const;

function buildDarkSpectrumTheme(options: {
  variant: 'balanced' | 'equilibrium' | 'equilibrium-enhanced';
  motion: boolean;
}): ThemeConfig {
  const isNeutralPrimary = options.variant !== 'balanced';
  return {
    algorithm: theme.darkAlgorithm,
    cssVar: { prefix: 'cwos-ant' },
    token: {
      fontFamily: CWOS_FONT_FAMILY,
      motion: options.motion,
      zIndexPopupBase: 1050,
      colorPrimary: '#7971E4',
      colorPrimaryHover: '#8E87EB',
      colorPrimaryActive: '#5046C8',
      colorPrimaryBg: 'rgba(121, 113, 228, 0.16)',
      colorPrimaryBgHover: 'rgba(121, 113, 228, 0.24)',
      colorPrimaryBorder: isNeutralPrimary ? '#7971E4' : undefined,
      colorLink: isNeutralPrimary ? '#4385DE' : '#968FF0',
      colorLinkHover: isNeutralPrimary ? '#6AA4F0' : '#B0AAFA',
      colorLinkActive: isNeutralPrimary ? '#3574CA' : '#7971E4',
      colorBgLayout: '#111521',
      colorBgContainer: '#161B2A',
      colorBgElevated: '#1C2233',
      colorBorder: '#475069',
      colorBorderSecondary: '#272E40',
      colorSuccess: '#39A982',
      colorWarning: '#EF965A',
      colorError: '#D95567',
      colorInfo: '#4385DE',
    },
    components: {
      ...BASE_COMPONENT_TOKENS,
      Layout: {
        bodyBg: '#111521',
        headerBg: '#161B2A',
        siderBg: '#161B2A',
      },
      Menu: {
        ...BASE_COMPONENT_TOKENS.Menu,
        itemBg: 'transparent',
        itemSelectedBg: 'rgba(121, 113, 228, 0.16)',
        itemSelectedColor: '#B5B0F7',
        horizontalItemSelectedColor: '#B5B0F7',
        horizontalItemHoverColor: isNeutralPrimary ? '#F4F6FB' : '#D2CFFA',
        activeBarHeight: 2,
      },
      Tree: {
        ...BASE_COMPONENT_TOKENS.Tree,
        nodeSelectedBg: 'rgba(121, 113, 228, 0.16)',
        nodeSelectedColor: '#B5B0F7',
      },
      ...(isNeutralPrimary
        ? {
            Button: {
              primaryShadow: 'none',
              defaultShadow: 'none',
              dangerShadow: 'none',
              colorPrimary: '#E6E9F2',
              colorPrimaryHover: '#FFFFFF',
              colorPrimaryActive: '#CFD5E4',
              primaryColor: '#111521',
              colorPrimaryBorder: '#7971E4',
              colorLink: '#4385DE',
              colorLinkHover: '#6AA4F0',
              colorLinkActive: '#3574CA',
            },
          }
        : {}),
    },
  };
}

function buildEquilibriumEnhancedAntTheme(motion: boolean): ThemeConfig {
  const f = EQUILIBRIUM_ENHANCED_FOUNDATION;
  const s = EQUILIBRIUM_ENHANCED_SEMANTIC;
  const c = EQUILIBRIUM_ENHANCED_COMPONENT_TOKENS;

  return {
    algorithm: theme.defaultAlgorithm,
    cssVar: { prefix: 'cwos-ant' },
    token: {
      fontFamily: CWOS_FONT_FAMILY,
      motion,
      zIndexPopupBase: 1050,
      // Selection & focus -> Indigo
      colorPrimary: s.action.selection,
      colorPrimaryHover: f.spectrum.indigo.deep,
      colorPrimaryActive: f.spectrum.indigo.deep,
      colorPrimaryBg: s.action.selectedBg,
      colorPrimaryBgHover: s.action.selectedHover,
      colorPrimaryBorder: s.action.focusIndicator,
      colorPrimaryBorderHover: f.spectrum.indigo.deep,
      colorPrimaryText: s.action.selection,
      colorPrimaryTextHover: f.spectrum.indigo.deep,
      colorPrimaryTextActive: f.spectrum.indigo.deep,
      // Information & links -> Blue
      colorLink: s.contextual.information.foreground,
      colorLinkHover: s.contextual.information.hover,
      colorLinkActive: s.contextual.information.hover,
      colorInfo: s.contextual.information.foreground,
      colorInfoText: s.contextual.information.foreground,
      colorInfoBg: s.contextual.information.background,
      colorInfoBorder: s.contextual.information.border,
      // Neutral foundation (~78% white & daylight neutrals)
      colorBgBase: s.surface.pageCanvas,
      colorBgLayout: s.surface.pageCanvas,
      colorBgContainer: s.surface.container,
      colorBgElevated: s.surface.elevated,
      colorBgContainerDisabled: s.surface.disabledBg,
      colorBgSpotlight: f.neutral.carbon,
      colorFillAlter: s.surface.secondary,
      colorFillQuaternary: s.surface.secondary,
      colorFillTertiary: s.surface.sectionFill,
      colorFillSecondary: s.surface.disabledBg,
      colorFill: s.border.divider,
      colorBgTextHover: s.surface.hover,
      colorBgTextActive: s.action.selectedBg,
      controlItemBgHover: s.surface.hover,
      controlItemBgActive: s.action.selectedBg,
      controlItemBgActiveHover: s.action.selectedHover,
      controlOutline: 'rgba(80, 70, 200, 0.22)',
      // Carbon typography & structural borders (~8%)
      colorTextBase: s.text.primary,
      colorText: s.text.primary,
      colorTextHeading: s.text.primary,
      colorTextLabel: s.text.primary,
      colorTextSecondary: s.text.secondary,
      colorTextDescription: s.text.secondary,
      colorTextTertiary: s.text.secondary,
      colorTextPlaceholder: s.text.secondary,
      colorTextDisabled: s.text.disabled,
      colorTextLightSolid: s.text.onSolid,
      colorIcon: s.text.secondary,
      colorIconHover: s.text.primary,
      colorBorder: s.border.functional,
      colorBorderSecondary: s.border.divider,
      colorSplit: s.border.divider,
      // Semantic VIBGYOR roles
      colorSuccess: s.contextual.success.foreground,
      colorSuccessHover: s.contextual.success.hover,
      colorSuccessActive: s.contextual.success.hover,
      colorSuccessText: s.contextual.success.foreground,
      colorSuccessBg: s.contextual.success.background,
      colorSuccessBorder: s.contextual.success.border,
      colorWarning: s.contextual.warning.foreground,
      colorWarningHover: s.contextual.warning.hover,
      colorWarningActive: s.contextual.warning.hover,
      colorWarningText: s.contextual.warning.foreground,
      colorWarningBg: s.contextual.warning.background,
      colorWarningBorder: s.contextual.warning.border,
      colorError: s.contextual.error.foreground,
      colorErrorHover: s.contextual.error.hover,
      colorErrorActive: s.contextual.error.hover,
      colorErrorText: s.contextual.error.foreground,
      colorErrorBg: s.contextual.error.background,
      colorErrorBgFilledHover: s.contextual.error.border,
      colorErrorBgActive: s.contextual.error.borderStrong,
      colorErrorBorder: s.contextual.error.border,
      // Preserved Formal Luminous geometry
      borderRadiusXS: 4,
      borderRadiusSM: 6,
      borderRadius: 8,
      borderRadiusLG: 12,
      boxShadow: '0 1px 2px rgba(24, 33, 55, 0.04)',
      boxShadowSecondary: '0 6px 16px rgba(24, 33, 55, 0.06), 0 2px 6px rgba(24, 33, 55, 0.04)',
      boxShadowTertiary: '0 1px 3px rgba(24, 33, 55, 0.04)',
    },
    components: {
      Layout: {
        bodyBg: s.surface.pageCanvas,
        headerBg: c.navigation.railBg,
        headerColor: s.text.primary,
        siderBg: c.navigation.railBg,
        lightSiderBg: c.navigation.railBg,
      },
      Menu: {
        ...BASE_COMPONENT_TOKENS.Menu,
        itemBg: 'transparent',
        itemColor: c.navigation.sidebarItemText,
        itemHoverBg: c.navigation.sidebarItemHoverBg,
        itemHoverColor: s.text.primary,
        itemSelectedBg: c.navigation.sidebarItemSelectedBg,
        itemSelectedColor: c.navigation.sidebarItemSelectedText,
        itemActiveBg: c.navigation.sidebarItemSelectedBg,
        horizontalItemHoverColor: s.text.primary,
        horizontalItemSelectedColor: c.navigation.itemSelectedText,
        activeBarHeight: 2,
      },
      Tree: {
        ...BASE_COMPONENT_TOKENS.Tree,
        nodeHoverBg: c.navigation.sidebarItemHoverBg,
        nodeHoverColor: s.text.primary,
        nodeSelectedBg: c.navigation.sidebarItemSelectedBg,
        nodeSelectedColor: c.navigation.sidebarItemSelectedText,
        directoryNodeSelectedBg: c.navigation.sidebarItemSelectedBg,
        directoryNodeSelectedColor: c.navigation.sidebarItemSelectedText,
      },
      Button: {
        primaryShadow: 'none',
        defaultShadow: 'none',
        dangerShadow: 'none',
        colorPrimary: c.button.primaryBg,
        colorPrimaryHover: c.button.primaryHoverBg,
        colorPrimaryActive: c.button.primaryActiveBg,
        primaryColor: c.button.primaryText,
        colorPrimaryBg: c.button.primaryTint,
        colorPrimaryBgHover: s.border.divider,
        colorPrimaryBorder: s.action.focusIndicator,
        colorLink: c.button.linkColor,
        colorLinkHover: c.button.linkHoverColor,
        colorLinkActive: c.button.linkHoverColor,
        defaultBg: c.button.secondaryBg,
        defaultColor: c.button.secondaryText,
        defaultBorderColor: c.button.secondaryBorder,
        defaultHoverBg: c.button.secondaryHoverBg,
        defaultHoverColor: c.button.secondaryText,
        defaultHoverBorderColor: c.button.secondaryHoverBorder,
        defaultActiveBg: s.action.selectedBg,
        defaultActiveColor: s.action.selection,
        defaultActiveBorderColor: s.action.selection,
        dangerColor: s.text.onSolid,
        borderColorDisabled: c.button.disabledBorder,
        colorTextDisabled: c.button.disabledText,
        colorBgContainerDisabled: c.button.disabledBg,
        textHoverBg: s.surface.hover,
      },
      Input: {
        hoverBg: c.input.bg,
        activeBg: c.input.bg,
        hoverBorderColor: c.input.hoverBorder,
        activeBorderColor: c.input.focusBorder,
        activeShadow: `0 0 0 2px ${c.input.focusOutline}`,
        colorBgContainerDisabled: c.input.disabledBg,
        colorTextDisabled: c.input.disabledText,
      },
      Select: {
        optionSelectedBg: c.navigation.itemSelectedBg,
        optionSelectedColor: c.navigation.itemSelectedText,
        optionActiveBg: s.surface.hover,
        hoverBorderColor: c.input.hoverBorder,
        activeBorderColor: c.input.focusBorder,
        activeOutlineColor: c.input.focusOutline,
      },
      DatePicker: {
        hoverBorderColor: c.input.hoverBorder,
        activeBorderColor: c.input.focusBorder,
        activeShadow: `0 0 0 2px ${c.input.focusOutline}`,
        cellActiveWithRangeBg: s.action.selectedBg,
        cellHoverBg: s.surface.hover,
      },
      Checkbox: {
        colorPrimary: s.action.selection,
        colorPrimaryHover: f.spectrum.indigo.deep,
        colorBorder: s.border.functional,
      },
      Radio: {
        colorPrimary: s.action.selection,
        colorBorder: s.border.functional,
        buttonSolidCheckedBg: s.action.selection,
        buttonSolidCheckedHoverBg: f.spectrum.indigo.deep,
      },
      Switch: {
        colorPrimary: s.action.selection,
        colorPrimaryHover: f.spectrum.indigo.deep,
      },
      Card: {
        headerBg: c.card.headerBg,
        colorBorderSecondary: c.card.border,
      },
      Alert: {
        colorInfoBg: c.alert.infoBg,
        colorInfoBorder: c.alert.infoBorder,
        colorSuccessBg: c.alert.successBg,
        colorSuccessBorder: c.alert.successBorder,
        colorWarningBg: c.alert.warningBg,
        colorWarningBorder: c.alert.warningBorder,
        colorErrorBg: c.alert.errorBg,
        colorErrorBorder: c.alert.errorBorder,
      },
      Progress: {
        defaultColor: c.progress.activeBar,
        remainingColor: c.progress.trackBg,
      },
      Badge: {
        colorError: c.notification.badgeBg,
      },
      Table: {
        headerBg: c.table.headerBg,
        headerColor: c.table.headerText,
        headerSortActiveBg: s.surface.hover,
        headerSortHoverBg: s.surface.hover,
        rowHoverBg: c.table.rowHoverBg,
        rowSelectedBg: c.table.rowSelectedBg,
        rowSelectedHoverBg: c.table.rowSelectedHoverBg,
        borderColor: c.table.borderColor,
        headerBorderRadius: 8,
      },
      Tabs: {
        inkBarColor: c.navigation.tabInkBar,
        itemSelectedColor: c.navigation.itemSelectedText,
        itemHoverColor: s.text.primary,
        itemColor: s.text.secondary,
      },
      Modal: {
        contentBg: s.surface.container,
        headerBg: s.surface.container,
        footerBg: s.surface.container,
        titleColor: s.text.primary,
      },
      Drawer: {
        colorBgElevated: s.surface.elevated,
      },
      Dropdown: {
        controlItemBgHover: s.surface.hover,
        controlItemBgActive: s.action.selectedBg,
        controlItemBgActiveHover: s.action.selectedHover,
      },
      Segmented: {
        trackBg: s.surface.secondary,
        itemColor: s.text.secondary,
        itemHoverColor: s.text.primary,
        itemHoverBg: s.surface.hover,
        itemSelectedBg: c.navigation.segmentedSelectedBg,
        itemSelectedColor: c.navigation.segmentedSelectedText,
        itemActiveBg: c.navigation.itemSelectedHoverBg,
      },
      Tag: {
        defaultBg: c.badgeAndTag.neutralBg,
        defaultColor: c.badgeAndTag.neutralText,
      },
      Tooltip: {
        colorBgSpotlight: f.neutral.carbon,
        colorTextLightSolid: f.neutral.white,
      },
    },
  };
}

function buildFormalLuminousTheme(options: {
  variant: 'balanced' | 'equilibrium';
  motion: boolean;
}): ThemeConfig {
  const isEq = options.variant === 'equilibrium';
  const f = LIGHT_SPECTRUM_FOUNDATION;
  const e = LIGHT_SPECTRUM_EQUILIBRIUM;

  const sel = isEq ? e.selection : f.primary;
  const selHover = isEq ? e.selectionHover : f.primaryHover;
  const selActive = isEq ? e.selectionActive : f.primaryActive;
  const selBg = isEq ? e.selectedBg : f.selectedBg;
  const selBgHover = isEq ? e.selectedHover : f.selectedHover;

  const link = isEq ? e.info : f.primary;
  const linkHover = isEq ? e.infoHover : f.primaryHover;
  const linkActive = isEq ? e.infoActive : f.primaryActive;

  return {
    algorithm: theme.defaultAlgorithm,
    cssVar: { prefix: 'cwos-ant' },
    token: {
      fontFamily: CWOS_FONT_FAMILY,
      motion: options.motion,
      zIndexPopupBase: 1050,
      colorPrimary: sel,
      colorPrimaryHover: selHover,
      colorPrimaryActive: selActive,
      colorPrimaryBg: selBg,
      colorPrimaryBgHover: selBgHover,
      colorPrimaryBorder: isEq ? sel : '#C6C2F0',
      colorPrimaryBorderHover: isEq ? selHover : '#9D96E3',
      colorPrimaryText: sel,
      colorPrimaryTextHover: selHover,
      colorPrimaryTextActive: selActive,
      colorLink: link,
      colorLinkHover: linkHover,
      colorLinkActive: linkActive,
      colorBgBase: f.mainCanvas,
      colorBgLayout: f.mainCanvas,
      colorBgContainer: f.mainCanvas,
      colorBgElevated: f.mainCanvas,
      colorFillAlter: f.secondarySurface,
      colorFillQuaternary: f.secondarySurface,
      colorFillTertiary: f.neutralHover,
      colorFillSecondary: e.fillSecondary,
      colorFill: e.fill,
      colorBgTextHover: f.neutralHover,
      colorBgTextActive: selBg,
      controlItemBgHover: f.neutralHover,
      controlItemBgActive: selBg,
      controlItemBgActiveHover: selBgHover,
      controlOutline: isEq ? 'rgba(80, 70, 200, 0.2)' : 'rgba(80, 70, 200, 0.16)',
      colorTextBase: f.primaryText,
      colorText: f.primaryText,
      colorTextHeading: f.primaryText,
      colorTextLabel: f.primaryText,
      colorTextSecondary: f.secondaryText,
      colorTextDescription: f.secondaryText,
      colorTextTertiary: f.secondaryText,
      colorTextPlaceholder: f.secondaryText,
      colorIcon: f.secondaryText,
      colorIconHover: f.primaryText,
      colorBorder: f.functionalBorder,
      colorBorderSecondary: f.decorativeBorder,
      colorSplit: f.decorativeBorder,
      colorSuccess: f.success,
      colorSuccessText: f.success,
      colorSuccessBg: e.successBg,
      colorSuccessBorder: e.successBorder,
      colorWarning: f.warning,
      colorWarningText: f.warning,
      colorWarningBg: e.warningBg,
      colorWarningBorder: e.warningBorder,
      colorError: f.error,
      colorErrorText: f.error,
      colorErrorBg: e.destructiveBg,
      colorErrorBorder: e.destructiveBorder,
      ...(isEq
        ? {
            colorErrorHover: e.destructiveHover,
            colorErrorActive: e.destructiveActive,
            colorErrorBgFilledHover: e.destructiveBgHover,
            colorErrorBgActive: e.destructiveBgActive,
          }
        : {}),
      colorInfo: f.info,
      colorInfoText: f.info,
      colorInfoBg: e.infoBg,
      colorInfoBorder: e.infoBorder,
      borderRadiusXS: 4,
      borderRadiusSM: 6,
      borderRadius: 8,
      borderRadiusLG: 12,
      boxShadow: '0 1px 2px rgba(24, 33, 55, 0.04)',
      boxShadowSecondary: '0 6px 16px rgba(24, 33, 55, 0.06), 0 2px 6px rgba(24, 33, 55, 0.04)',
      boxShadowTertiary: '0 1px 3px rgba(24, 33, 55, 0.04)',
    },
    components: {
      Layout: {
        bodyBg: f.mainCanvas,
        headerBg: f.mainCanvas,
        headerColor: f.primaryText,
        siderBg: f.mainCanvas,
        lightSiderBg: f.mainCanvas,
      },
      Menu: {
        ...BASE_COMPONENT_TOKENS.Menu,
        itemBg: 'transparent',
        itemColor: f.primaryText,
        itemHoverBg: f.neutralHover,
        itemHoverColor: f.primaryText,
        itemSelectedBg: selBg,
        itemSelectedColor: sel,
        itemActiveBg: selBgHover,
        horizontalItemHoverColor: isEq ? f.primaryText : selHover,
        horizontalItemSelectedColor: sel,
        activeBarHeight: 2,
      },
      Tree: {
        ...BASE_COMPONENT_TOKENS.Tree,
        nodeHoverBg: f.neutralHover,
        nodeHoverColor: f.primaryText,
        nodeSelectedBg: selBg,
        nodeSelectedColor: sel,
        directoryNodeSelectedBg: selBg,
        directoryNodeSelectedColor: sel,
      },
      Button: {
        primaryShadow: 'none',
        defaultShadow: 'none',
        dangerShadow: 'none',
        ...(isEq
          ? {
              colorPrimary: e.primaryButton,
              colorPrimaryHover: e.primaryButtonHover,
              colorPrimaryActive: e.primaryButtonActive,
              primaryColor: f.mainCanvas,
              colorPrimaryBg: e.primaryButtonBg,
              colorPrimaryBgHover: e.primaryButtonBgHover,
              colorPrimaryBorder: sel,
              colorLink: e.info,
              colorLinkHover: e.infoHover,
              colorLinkActive: e.infoActive,
            }
          : {}),
        defaultBg: f.mainCanvas,
        defaultColor: f.primaryText,
        defaultBorderColor: f.functionalBorder,
        defaultHoverBg: f.neutralHover,
        defaultHoverColor: isEq ? f.primaryText : sel,
        defaultHoverBorderColor: isEq ? f.primaryText : sel,
        defaultActiveBg: selBg,
        defaultActiveColor: selActive,
        defaultActiveBorderColor: selActive,
        textHoverBg: f.neutralHover,
      },
      Input: {
        hoverBg: f.mainCanvas,
        activeBg: f.mainCanvas,
        hoverBorderColor: isEq ? f.primaryText : sel,
        activeBorderColor: sel,
        activeShadow: '0 0 0 2px #F1F0FC',
      },
      Select: {
        optionSelectedBg: selBg,
        optionSelectedColor: sel,
        optionActiveBg: f.neutralHover,
        hoverBorderColor: isEq ? f.primaryText : sel,
        activeBorderColor: sel,
        activeOutlineColor: selBg,
      },
      Table: {
        headerBg: f.secondarySurface,
        headerColor: f.secondaryText,
        headerSortActiveBg: f.neutralHover,
        headerSortHoverBg: f.neutralHover,
        rowHoverBg: f.neutralHover,
        rowSelectedBg: selBg,
        rowSelectedHoverBg: selBgHover,
        borderColor: f.decorativeBorder,
        headerBorderRadius: 8,
      },
      Tabs: {
        inkBarColor: sel,
        itemSelectedColor: sel,
        itemHoverColor: isEq ? f.primaryText : selHover,
        itemColor: f.secondaryText,
      },
      Modal: {
        contentBg: f.mainCanvas,
        headerBg: f.mainCanvas,
        footerBg: f.mainCanvas,
        titleColor: f.primaryText,
      },
      Segmented: {
        trackBg: f.secondarySurface,
        itemColor: f.secondaryText,
        itemHoverColor: f.primaryText,
        itemHoverBg: f.neutralHover,
        itemSelectedBg: f.mainCanvas,
        itemSelectedColor: sel,
        itemActiveBg: selBg,
      },
      Tag: {
        defaultBg: f.secondarySurface,
        defaultColor: f.primaryText,
      },
    },
  };
}

/**
 * Native Ant Design v6 theme configuration.
 * - `equilibrium-enhanced` (OFFICIAL DEFAULT): Light Spectrum — Equilibrium Enhanced v1.0.
 *   Formal Luminous visual language with equal contextual VIBGYOR hierarchy and Carbon primary actions.
 * - `minimal` (archived dev reference): Light Spectrum Minimal AntD baseline.
 * - `balanced` (archived dev reference): Light Spectrum Balanced (Indigo primary + experimental category treatments).
 * - `equilibrium` (archived dev reference): Light Spectrum Equilibrium v0 exploratory theme.
 */
export function buildAntTheme(options: {
  isDark: boolean;
  reducedMotion: boolean;
  variant?: DesignSystemVariant;
}): ThemeConfig {
  const variant = options.variant ?? OFFICIAL_DESIGN_SYSTEM_VARIANT;
  const motion = !options.reducedMotion;

  if (variant === 'minimal') {
    return {
      algorithm: options.isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
      cssVar: { prefix: 'cwos-ant' },
      token: {
        fontFamily: CWOS_FONT_FAMILY,
        motion,
        zIndexPopupBase: 1050,
      },
      components: BASE_COMPONENT_TOKENS,
    };
  }

  if (options.isDark) {
    return buildDarkSpectrumTheme({ variant, motion });
  }

  if (variant === 'equilibrium-enhanced') {
    return buildEquilibriumEnhancedAntTheme(motion);
  }

  return buildFormalLuminousTheme({ variant, motion });
}
