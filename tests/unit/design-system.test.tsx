// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ARCHIVED_REFERENCE_VARIANTS,
  BALANCED_SECTION_TREATMENTS,
  Bell,
  BoardsIcon,
  ChevronDown,
  ContextMenu,
  CWOS_FONT_FAMILY,
  DeleteIcon,
  DesignSystemProvider,
  DevThemeSwitcher,
  EQUILIBRIUM_ENHANCED_COMPONENT_TOKENS,
  EQUILIBRIUM_ENHANCED_FOUNDATION,
  EQUILIBRIUM_ENHANCED_SEMANTIC,
  FolderIcon,
  LIGHT_SPECTRUM_EQUILIBRIUM,
  LIGHT_SPECTRUM_FOUNDATION,
  MeetingsIcon,
  MICRO_SPECTRUM_COLORS,
  MonitorIcon,
  MoonIcon,
  NorthlightLogoMark,
  OFFICIAL_DESIGN_SYSTEM_VARIANT,
  OverflowMenu,
  PinIcon,
  PinnedIcon,
  PinToggle,
  ScheduleIcon,
  SearchIcon,
  SemanticBanner,
  SendIcon,
  Sparkle,
  StatusTag,
  SunIcon,
  TasksIcon,
  buildAntTheme,
  buildEquilibriumEnhancedCssVars,
  resolveDark,
  resolveSectionTreatment,
  useDesignSystem,
} from '@cwos/ui';

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function collectSourceFiles(dir: string, exts = new Set(['.ts', '.tsx', '.css'])): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
      results.push(...collectSourceFiles(full, exts));
    } else if (exts.has(path.extname(entry.name))) {
      results.push(full);
    }
  }
  return results;
}

function installMatchMedia(systemDark = false, reducedMotion = false) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-color-scheme: dark')
        ? systemDark
        : query.includes('prefers-reduced-motion')
          ? reducedMotion
          : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('Light Spectrum — Equilibrium Enhanced v1.0 Design System', () => {
  beforeEach(() => {
    installMatchMedia(false, false);
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('resolves light, dark, and system appearance modes accurately', () => {
    expect(resolveDark('light', true)).toBe(false);
    expect(resolveDark('dark', false)).toBe(true);
    expect(resolveDark('system', false)).toBe(false);
    expect(resolveDark('system', true)).toBe(true);
  });

  it('builds AntD v6 theme with Inter Variable, popup zIndex, Carbon button primary, and reduced-motion flag', () => {
    const lightTheme = buildAntTheme({ isDark: false, reducedMotion: false });
    expect(lightTheme.token?.fontFamily).toBe(CWOS_FONT_FAMILY);
    expect(lightTheme.token?.fontFamily).toContain('Inter Variable');
    expect(lightTheme.token?.colorPrimary).toBe('#5046C8');
    expect(lightTheme.components?.Button?.colorPrimary).toBe('#182137');
    expect(lightTheme.token?.zIndexPopupBase).toBeGreaterThanOrEqual(1050);

    const reducedTheme = buildAntTheme({ isDark: true, reducedMotion: true });
    expect(reducedTheme.token?.motion).toBe(false);
  });

  it('locks Equilibrium Enhanced v1.0 in production mode across all override vectors', () => {
    expect(OFFICIAL_DESIGN_SYSTEM_VARIANT).toBe('equilibrium-enhanced');
    expect(ARCHIVED_REFERENCE_VARIANTS).toEqual(['minimal', 'balanced', 'equilibrium']);

    // Simulate hostile URL query param and localStorage dev override
    window.history.replaceState({}, '', '/?theme=minimal');
    window.localStorage.setItem('cwos.dev.themeVariant', 'balanced');

    function LockedProbe() {
      const ds = useDesignSystem();
      return (
        <div>
          <span data-testid="probe-variant">{ds?.variant}</span>
          <span data-testid="probe-locked">{String(ds?.isLocked)}</span>
          <span data-testid="probe-page-default">{ds?.pageDefault}</span>
          <span data-testid="probe-root-default">{ds?.rootDefault}</span>
          <button
            type="button"
            data-testid="attempt-switch"
            onClick={() => {
              ds?.setPageDefault('minimal');
              ds?.setDevVariant('equilibrium');
            }}
          >
            Attempt switch
          </button>
          <DevThemeSwitcher enabled />
        </div>
      );
    }

    render(
      <DesignSystemProvider
        allowDevOverrides={false}
        variant="minimal"
        defaultVariant="balanced"
      >
        <LockedProbe />
      </DesignSystemProvider>
    );

    expect(screen.getByTestId('probe-variant').textContent).toBe('equilibrium-enhanced');
    expect(screen.getByTestId('probe-page-default').textContent).toBe('equilibrium-enhanced');
    expect(screen.getByTestId('probe-root-default').textContent).toBe('equilibrium-enhanced');
    expect(screen.getByTestId('probe-locked').textContent).toBe('true');

    fireEvent.click(screen.getByTestId('attempt-switch'));
    expect(screen.getByTestId('probe-variant').textContent).toBe('equilibrium-enhanced');
    expect(screen.getByTestId('probe-page-default').textContent).toBe('equilibrium-enhanced');

    // DevThemeSwitcher must render nothing when production lock is active
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByText(/Theme:/i)).toBeNull();
  });

  it('propagates theme attributes, classes, and CSS variables to documentElement for portals in Light mode only', () => {
    const { rerender } = render(
      <DesignSystemProvider allowDevOverrides={false} appearance="light">
        <div data-testid="child">Content</div>
      </DesignSystemProvider>
    );

    expect(document.documentElement.dataset.cwosTheme).toBe('equilibrium-enhanced');
    expect(document.documentElement.dataset.cwosMode).toBe('light');
    expect(document.documentElement.classList.contains('cw-theme-equilibrium-enhanced')).toBe(true);
    expect(document.documentElement.classList.contains('cw-theme-light')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--cw-primary-action')).toBe('#182137');
    expect(document.documentElement.style.getPropertyValue('--cw-selection')).toBe('#5046C8');

    // Switching user appearance to dark must remove Light-only inline vars so dark tokens apply
    rerender(
      <DesignSystemProvider allowDevOverrides={false} appearance="dark">
        <div data-testid="child">Content</div>
      </DesignSystemProvider>
    );

    expect(document.documentElement.dataset.cwosTheme).toBe('equilibrium-enhanced');
    expect(document.documentElement.dataset.cwosMode).toBe('dark');
    expect(document.documentElement.classList.contains('cw-theme-dark')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--cw-primary-action')).toBe('');
  });

  it('preserves frozen 3-layer Equilibrium Enhanced tokens with all 7 VIBGYOR families and WCAG AA contrast', () => {
    expect(Object.isFrozen(EQUILIBRIUM_ENHANCED_FOUNDATION)).toBe(true);
    expect(Object.isFrozen(EQUILIBRIUM_ENHANCED_SEMANTIC)).toBe(true);
    expect(Object.isFrozen(EQUILIBRIUM_ENHANCED_COMPONENT_TOKENS)).toBe(true);

    expect(EQUILIBRIUM_ENHANCED_FOUNDATION.neutral.carbon).toBe('#182137');
    expect(EQUILIBRIUM_ENHANCED_FOUNDATION.neutral.white).toBe('#FFFFFF');
    expect(EQUILIBRIUM_ENHANCED_FOUNDATION.neutral.daylight).toBe('#FAFAFC');
    expect(EQUILIBRIUM_ENHANCED_FOUNDATION.neutral.divider).toBe('#E5E7EC');
    expect(EQUILIBRIUM_ENHANCED_FOUNDATION.neutral.controlBorder).toBe('#858D9B');
    expect(EQUILIBRIUM_ENHANCED_FOUNDATION.neutral.secondaryText).toBe('#646B78');

    // Verify all 7 VIBGYOR families x 6 levels exist
    const families = ['violet', 'indigo', 'blue', 'green', 'yellow', 'orange', 'red'] as const;
    const levels = ['tint', 'light', 'soft', 'expressive', 'functional', 'deep'] as const;
    for (const fam of families) {
      const scale = EQUILIBRIUM_ENHANCED_FOUNDATION.spectrum[fam];
      expect(scale).toBeDefined();
      for (const lvl of levels) {
        expect(scale[lvl]).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
    }

    // Verify approved Home module shortcut assignments
    expect(EQUILIBRIUM_ENHANCED_SEMANTIC.moduleShortcutsOptional['My Work'].family).toBe('indigo');
    expect(EQUILIBRIUM_ENHANCED_SEMANTIC.moduleShortcutsOptional['My Work'].foreground).toBe('#5046C8');
    expect(EQUILIBRIUM_ENHANCED_SEMANTIC.moduleShortcutsOptional.Projects.family).toBe('blue');
    expect(EQUILIBRIUM_ENHANCED_SEMANTIC.moduleShortcutsOptional.Projects.foreground).toBe('#2458AE');
    expect(EQUILIBRIUM_ENHANCED_SEMANTIC.moduleShortcutsOptional.Library.family).toBe('green');
    expect(EQUILIBRIUM_ENHANCED_SEMANTIC.moduleShortcutsOptional.Library.foreground).toBe('#226C53');
    expect(EQUILIBRIUM_ENHANCED_SEMANTIC.moduleShortcutsOptional.People.family).toBe('yellow');
    expect(EQUILIBRIUM_ENHANCED_SEMANTIC.moduleShortcutsOptional.People.foreground).toBe('#795300');
    expect(EQUILIBRIUM_ENHANCED_SEMANTIC.moduleShortcutsOptional.Contacts.family).toBe('orange');
    expect(EQUILIBRIUM_ENHANCED_SEMANTIC.moduleShortcutsOptional.Contacts.foreground).toBe('#9B4C19');
    expect(EQUILIBRIUM_ENHANCED_SEMANTIC.moduleShortcutsOptional.Settings.family).toBe('neutral');
    expect(EQUILIBRIUM_ENHANCED_SEMANTIC.moduleShortcutsOptional.Settings.foreground).toBe('#424956');

    // WCAG 2.2 AA contrast verification on approved functional pairs
    expect(contrastRatio('#182137', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#646B78', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#5046C8', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#2458AE', '#EDF5FF')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#226C53', '#EDF8F2')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#795300', '#FFF5D9')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#9B4C19', '#FFF1E7')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#A92E43', '#FDECF0')).toBeGreaterThanOrEqual(4.5);

    // Verify approved circular AI Send button tokens
    expect(EQUILIBRIUM_ENHANCED_COMPONENT_TOKENS.ai.composerSend).toEqual({
      disabledBg: '#F0F1F4',
      disabledIcon: '#A2A9B8',
      readyBg: '#F0EAF8',
      readyIcon: '#7650A8',
      hoverBg: '#E5D9F4',
      hoverIcon: '#7650A8',
      pressedBg: '#7650A8',
      pressedIcon: '#FFFFFF',
    });

    const vars = buildEquilibriumEnhancedCssVars();
    expect(vars['--cw-surface-canvas']).toBe('#FFFFFF');
    expect(vars['--cw-selection']).toBe('#5046C8');
    expect(vars['--cw-ai']).toBe('#7650A8');
    expect(vars['--cw-ai-send-disabled-bg']).toBe('#F0F1F4');
    expect(vars['--cw-ai-send-disabled-icon']).toBe('#A2A9B8');
    expect(vars['--cw-ai-send-bg']).toBe('#F0EAF8');
    expect(vars['--cw-ai-send-icon']).toBe('#7650A8');
    expect(vars['--cw-ai-send-hover-bg']).toBe('#E5D9F4');
    expect(vars['--cw-ai-send-pressed-bg']).toBe('#7650A8');
    expect(vars['--cw-ai-send-pressed-icon']).toBe('#FFFFFF');
    expect(LIGHT_SPECTRUM_FOUNDATION.primaryText).toBe('#182137');
    expect(LIGHT_SPECTRUM_EQUILIBRIUM.selection).toBe('#5046C8');
  });

  it('preserves archived dev comparison variants only when allowDevOverrides is enabled', () => {
    expect(resolveSectionTreatment(BALANCED_SECTION_TREATMENTS, 'home-projects')).toBeDefined();

    function SwitchProbe() {
      const ds = useDesignSystem();
      return (
        <div>
          <span data-testid="dev-variant">{ds?.variant}</span>
          <DevThemeSwitcher enabled />
        </div>
      );
    }

    render(
      <DesignSystemProvider allowDevOverrides defaultVariant="equilibrium-enhanced">
        <SwitchProbe />
      </DesignSystemProvider>
    );
    expect(screen.getByTestId('dev-variant').textContent).toBe('equilibrium-enhanced');
  });

  it('renders shared icons, OverflowMenu, SemanticBanner, StatusTag, and static NorthlightLogoMark without SpectralEdge', () => {
    expect(MICRO_SPECTRUM_COLORS).toEqual([
      '#D95567',
      '#EF965A',
      '#FFD66E',
      '#39A982',
      '#4385DE',
      '#7971E4',
      '#A184E3',
    ]);

    const onAction = vi.fn();
    render(
      <DesignSystemProvider allowDevOverrides={false}>
        <SemanticBanner tone="advisory" title="Notice" description="Subscription check" />
        <StatusTag tone="success">Active</StatusTag>
        <OverflowMenu
          label="Item options"
          actions={[{ id: 'rename', label: 'Rename', onSelect: onAction }]}
        />
        <Bell />
        <FolderIcon />
        <BoardsIcon />
        <TasksIcon />
        <ScheduleIcon />
        <MeetingsIcon />
        <PinIcon />
        <PinnedIcon />
        <DeleteIcon />
        <SearchIcon />
        <SendIcon />
        <ChevronDown />
        <SunIcon />
        <MoonIcon />
        <MonitorIcon />
        <Sparkle />
        <NorthlightLogoMark />
      </DesignSystemProvider>
    );

    expect(screen.getByText('Notice')).toBeTruthy();
    expect(screen.getByText('Active')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Item options' })).toBeTruthy();
    // NorthlightLogoMark must remain static without animate/feDropShadow tags
    const svgs = document.querySelectorAll('svg');
    expect(svgs.length).toBeGreaterThan(0);
    for (const svg of svgs) {
      expect(svg.querySelector('animate, animateTransform, feDropShadow')).toBeNull();
    }
  });

  it('enforces codebase governance: no @desindesk/ui, no --dd- variables, no competing icon libs, single root provider', () => {
    const uiFiles = collectSourceFiles(path.join(REPO_ROOT, 'packages/ui/src'));
    const webFiles = collectSourceFiles(path.join(REPO_ROOT, 'apps/web/src'));
    const mobileFiles = collectSourceFiles(path.join(REPO_ROOT, 'apps/mobile/src'));
    const desktopFiles = collectSourceFiles(path.join(REPO_ROOT, 'apps/desktop'));
    const allUiSource = [...uiFiles, ...webFiles, ...mobileFiles, ...desktopFiles];

    for (const file of allUiSource) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, `Unexpected @desindesk/ui in ${file}`).not.toMatch(/@desindesk\/ui/);
      expect(content, `Unexpected @equilibrium/ui in ${file}`).not.toMatch(/@equilibrium\/ui/);
      expect(content, `Legacy --dd- token in ${file}`).not.toMatch(/--dd-[a-z0-9-]+/);
      expect(content, `Prohibited SpectralEdge reference in ${file}`).not.toMatch(/\bcw-spectral-edge\b/);
      expect(content, `Unapproved icon library in ${file}`).not.toMatch(
        /from ['"](?:lucide-react|@mui\/icons-material|react-icons|@fortawesome\/[^'"]+)['"]/
      );
    }

    // Legacy Tailwind fallback colors must not remain in migrated production components
    for (const file of [...uiFiles, ...webFiles, ...mobileFiles]) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, `Legacy Tailwind fallback hex in ${file}`).not.toMatch(
        /#(?:fecaca|991b1b|1d4ed8|0b1120|6366f1|fef2f2)\b/i
      );
    }

    // Verify package.json has no @desindesk/ui
    const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
    expect(rootPkg.dependencies?.['@desindesk/ui']).toBeUndefined();
    expect(rootPkg.dependencies?.['@ant-design/icons']).toBe('6.3.4');
    expect(rootPkg.dependencies?.antd).toBe('6.7.2');

    // Verify web & mobile entry points mount DesignSystemProvider locked to Equilibrium Enhanced
    const webMain = fs.readFileSync(path.join(REPO_ROOT, 'apps/web/src/main.tsx'), 'utf8');
    expect(webMain).toContain('<DesignSystemProvider allowDevOverrides={false}>');

    const mobileApp = fs.readFileSync(path.join(REPO_ROOT, 'apps/mobile/src/App.tsx'), 'utf8');
    const mobileProviders = mobileApp.match(/<DesignSystemProvider\b[^>]*>/g) ?? [];
    expect(mobileProviders).toHaveLength(2);
    for (const provider of mobileProviders) {
      expect(provider).toContain('allowDevOverrides={false}');
      expect(provider).toContain('appearance={appearance}');
    }

    // Verify no unicode pushpin emoji remains in UI components
    for (const file of uiFiles) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, `Unexpected pushpin emoji in ${file}`).not.toContain('\u{1F4CC}');
    }
  });

  it('renders shared PinToggle states and ContextMenu destructive Delete Task item cleanly', () => {
    const onParentClick = vi.fn();
    const onToggle = vi.fn();
    const onDelete = vi.fn();

    render(
      <DesignSystemProvider allowDevOverrides={false}>
        <div onClick={onParentClick}>
          <PinToggle
            pinned={false}
            itemLabel="Plan-A01.dwg"
            testId="pin-toggle-unpinned"
            onToggle={onToggle}
          />
          <PinToggle
            pinned
            itemLabel="Working Drawings"
            testId="pin-toggle-pinned"
            onToggle={onToggle}
          />
        </div>
        <ContextMenu
          open
          x={120}
          y={140}
          ariaLabel="Task context actions for Sample"
          onClose={vi.fn()}
          items={[
            {
              id: 'delete',
              label: 'Delete Task',
              icon: <DeleteIcon size={16} />,
              danger: true,
              onSelect: onDelete,
            },
          ]}
        />
      </DesignSystemProvider>
    );

    const unpinnedBtn = screen.getByTestId('pin-toggle-unpinned');
    expect(unpinnedBtn.getAttribute('aria-pressed')).toBe('false');
    expect(unpinnedBtn.getAttribute('title')).toBe('Pin');
    expect(unpinnedBtn.querySelector('.anticon-pushpin')).not.toBeNull();

    const pinnedBtn = screen.getByTestId('pin-toggle-pinned');
    expect(pinnedBtn.getAttribute('aria-pressed')).toBe('true');
    expect(pinnedBtn.getAttribute('title')).toBe('Unpin');
    expect(pinnedBtn.querySelector('.anticon-pushpin')).not.toBeNull();

    fireEvent.click(unpinnedBtn);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onParentClick).not.toHaveBeenCalled();

    const deleteItem = screen.getByRole('menuitem', { name: 'Delete Task' });
    expect(deleteItem.className).toContain('cw-menu-item--danger');
    expect(deleteItem.querySelector('.anticon-delete')).not.toBeNull();
    fireEvent.click(deleteItem);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
