// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { theme } from 'antd';
import { evaluateOwnerExpiryReminder } from '@cwos/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AppearanceSwitcher,
  ContextMenu,
  OwnerExpiryReminderModal,
  DeleteIcon,
  DesignSystemProvider,
  Dialog,
  PinToggle,
  SegmentedControl,
  SemanticBanner,
  Sparkle,
  StatusTag,
  buildAntdCssVariables,
  buildThemeConfig,
  resolveDark
} from '@cwos/ui';

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');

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

describe('Official Ant Design 6.7.4 design system', () => {
  beforeEach(() => {
    installMatchMedia(false, false);
    // jsdom has no ResizeObserver; antd Tabs measures its tab list with one.
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('resolves light, dark, and system appearance modes', () => {
    expect(resolveDark('light', true)).toBe(false);
    expect(resolveDark('dark', false)).toBe(true);
    expect(resolveDark('system', false)).toBe(false);
    expect(resolveDark('system', true)).toBe(true);
  });

  it('applies the Light-mode Color Foundation (Blue primary, Carbon button, Violet collab, Indigo AI, Yellow advisory) and preserves Dark mode', () => {
    const light = buildThemeConfig({ isDark: false, reducedMotion: false });
    expect(light.algorithm).toBe(theme.defaultAlgorithm);
    expect(light.token?.colorPrimary).toBe('#4385DE');
    expect(light.token?.colorSuccess).toBe('#39A982');
    expect(light.token?.colorWarning).toBe('#EF965A');
    expect(light.token?.colorError).toBe('#D95567');
    expect(light.token?.colorText).toBe('#182137');
    expect(light.token?.colorBgLayout).toBe('#FAFAFC');
    expect(light.components?.Button?.colorPrimary).toBe('#182137');
    expect(light.components?.Button?.colorPrimaryHover).toBe('#424956');
    expect(light.components?.Button?.colorPrimaryActive).toBe('#101827');
    expect(light.components?.Button?.primaryColor).toBe('#FFFFFF');
    expect(light.components?.Button?.primaryShadow).toBe('none');

    const lightVars = buildAntdCssVariables(theme.getDesignToken(light), false);
    // White text sits on these fills, so each must reach 4.5:1 (WCAG 1.4.3).
    const luminance = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
    for (const fill of [lightVars['--cw-avatar-bg']!, light.components!.Badge!.colorError!, light.components!.Button!.colorError!, light.components!.Button!.colorErrorHover!]) {
      expect(1.05 / (luminance(fill) + 0.05), fill).toBeGreaterThanOrEqual(4.5);
    }
    expect(lightVars['--cw-primary-action']).toBe('#182137');
    expect(lightVars['--cw-collab-accent']).toBe('#A184E3');
    expect(lightVars['--cw-collab-bg']).toBe('#F3EDFF');
    expect(lightVars['--cw-innovation-accent']).toBe('#7971E4');
    expect(lightVars['--cw-ai']).toBe('#7971E4');
    expect(lightVars['--cw-ai-bg']).toBe('#F3F2FC');
    expect(lightVars['--cw-advisory-accent']).toBe('#FFD66E');
    expect(lightVars['--cw-advisory-bg']).toBe('#FFF5D9');

    const dark = buildThemeConfig({ isDark: true, reducedMotion: true });
    expect(dark.algorithm).toBe(theme.darkAlgorithm);
    // Dark mode takes every colour from Ant Design's own algorithm. Only motion comes from here.
    expect(dark.token).toMatchObject({ motion: false });
    expect(Object.keys(dark.token ?? {}).filter((key) => !key.startsWith('motion'))).toEqual([]);
    expect(dark.components).toEqual({ Menu: { itemHeight: 32 } });
  });

  it('fills layout CSS variables from the official resolved tokens in Light and Dark', () => {
    for (const isDark of [false, true]) {
      const token = theme.getDesignToken(buildThemeConfig({ isDark, reducedMotion: false }));
      const vars = buildAntdCssVariables(token, isDark);
      expect(vars['--cw-text-primary']).toBe(token.colorText);
      expect(vars['--cw-bg-canvas']).toBe(token.colorBgLayout);
      expect(vars['--cw-bg-surface']).toBe(token.colorBgContainer);
      expect(vars['--cw-selection']).toBe(token.colorPrimary);
      expect(vars['--cw-ai']).toBe(isDark ? token.colorPrimary : '#7971E4');
      expect(vars['--cw-danger']).toBe(token.colorError);
      expect(vars['--cw-warning']).toBe(token.colorWarning);
      expect(vars['--cw-success']).toBe(token.colorSuccess);
      expect(vars['--cw-radius-md']).toBe(`${token.borderRadius}px`);
      expect(vars['--cw-font-sans']).toBe(token.fontFamily);
    }
    const lightPrimary = theme.getDesignToken({ algorithm: theme.defaultAlgorithm }).colorPrimary;
    expect(lightPrimary.toLowerCase()).toBe('#1677ff');
  });

  it('applies the chosen appearance to the document so portals inherit it', () => {
    document.documentElement.setAttribute('data-theme', 'dark');
    render(
      <DesignSystemProvider>
        <span>content</span>
      </DesignSystemProvider>
    );
    const darkToken = theme.getDesignToken({ algorithm: theme.darkAlgorithm });
    const root = document.documentElement;
    expect(root.dataset.cwosMode).toBe('dark');
    expect(root.style.colorScheme).toBe('dark');
    expect(root.style.getPropertyValue('--cw-bg-surface')).toBe(darkToken.colorBgContainer);
    expect(root.classList.contains('cw-theme-equilibrium-enhanced')).toBe(false);
  });

  it('renders shared components as genuine Ant Design components', () => {
    const onChange = vi.fn();
    render(
      <DesignSystemProvider>
        <SemanticBanner tone="advisory" title="Notice">Subscription check</SemanticBanner>
        <StatusTag tone="success">Active</StatusTag>
        <SegmentedControl ariaLabel="Views" value="a" onChange={onChange} options={[{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }]} />
        <SegmentedControl mode="group" ariaLabel="Show" value="x" onChange={onChange} options={[{ id: 'x', label: 'All' }, { id: 'y', label: 'Unread' }]} />
        <AppearanceSwitcher value="dark" onChange={onChange} />
        <Dialog open title="Rename" onClose={vi.fn()}>
          <input aria-label="Name" />
        </Dialog>
        <Sparkle />
      </DesignSystemProvider>
    );
    expect(screen.getByText('Notice').closest('.ant-alert')).not.toBeNull();
    expect(screen.getByText('Active').closest('.ant-tag')).not.toBeNull();
    const tab = screen.getByRole('tab', { name: 'Beta' });
    expect(tab.closest('.ant-tabs')).not.toBeNull();
    fireEvent.click(tab);
    expect(onChange).toHaveBeenCalledWith('b');
    expect(screen.getByRole('radiogroup', { name: 'Show' }).classList.contains('ant-segmented')).toBe(true);
    const appearance = screen.getByRole('radiogroup', { name: 'Appearance' });
    expect(appearance.querySelector('.ant-segmented-item-selected [data-testid="appearance-option-dark"]')).not.toBeNull();
    expect(screen.getByRole('dialog', { name: 'Rename' }).closest('.ant-modal')).not.toBeNull();
    expect(document.querySelector('.anticon-robot')).not.toBeNull();
  });

  it('shows the Owner expiry reminder as an antd Modal with Manage Subscription and Dismiss', () => {
    const reminder = evaluateOwnerExpiryReminder({
      role: 'owner',
      orgId: 'org-1',
      accountId: 'acc-owner',
      orgLifecycle: 'active',
      expiresAtIso: '2026-12-21T12:00:00.000Z',
      nowMs: Date.parse('2026-12-18T12:00:00.000Z')
    });
    const onDismiss = vi.fn();
    render(
      <DesignSystemProvider>
        <OwnerExpiryReminderModal reminder={reminder} orgName="Studio Meridian" onManageSubscription={vi.fn()} onDismiss={onDismiss} />
      </DesignSystemProvider>
    );
    const dialog = screen.getByRole('dialog', { name: /Your subscription expires in 3 days/ });
    expect(dialog.closest('.ant-modal')).not.toBeNull();
    expect(screen.getByTestId('owner-expiry-manage-btn').textContent).toBe('Manage Subscription');
    fireEvent.click(screen.getByTestId('owner-expiry-dismiss-btn'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('keeps no legacy design system: no custom theme, variants, palettes, fonts or decorative edges', () => {
    const uiFiles = collectSourceFiles(path.join(REPO_ROOT, 'packages/ui/src'));
    const webFiles = collectSourceFiles(path.join(REPO_ROOT, 'apps/web/src'));
    const mobileFiles = collectSourceFiles(path.join(REPO_ROOT, 'apps/mobile/src'));
    const desktopFiles = ['main', 'preload', 'renderer', 'demo-server'].flatMap((dir) => collectSourceFiles(path.join(REPO_ROOT, 'apps/desktop', dir)));
    const source = [...uiFiles, ...webFiles, ...mobileFiles, ...desktopFiles];
    const banned: Array<[RegExp, string]> = [
      [/@desindesk\/ui|@equilibrium\/ui/, 'legacy package'],
      [/--dd-[a-z0-9-]+/, 'legacy --dd- variable'],
      [/Equilibrium|Formal Luminous|Light Spectrum|VIBGYOR|SpectralEdge|cw-spectral-edge/, 'legacy design-system name'],
      [/cw-theme-(?:equilibrium|minimal|balanced|light|dark)\b/, 'legacy theme class'],
      [/allowDevOverrides|DevThemeSwitcher|themeVariant/, 'variant switching'],
      [/@fontsource|Inter Variable/, 'custom font override'],
      [/from ['"](?:lucide-react|@mui\/icons-material|react-icons|@fortawesome\/[^'"]+|@radix-ui\/[^'"]+)['"]/, 'unapproved library']
    ];
    for (const file of source) {
      const content = fs.readFileSync(file, 'utf8');
      for (const [pattern, what] of banned) expect(content, `${what} in ${file}`).not.toMatch(pattern);
    }
    expect(fs.existsSync(path.join(REPO_ROOT, 'packages/ui/src/design-system/theme.ts'))).toBe(false);
    expect(fs.existsSync(path.join(REPO_ROOT, 'packages/ui/src/design-system/tokens.ts'))).toBe(false);

    const css = fs.readFileSync(path.join(REPO_ROOT, 'packages/ui/src/tokens/tokens.css'), 'utf8');
    expect(css, 'tokens.css defines its own colours').not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    expect(css, 'tokens.css overrides antd component colours').not.toMatch(/\.ant-btn-primary/);

    const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
    expect(rootPkg.dependencies?.antd).toBe('6.7.4');
    expect(rootPkg.dependencies?.['@ant-design/icons']).toBe('6.3.4');
    expect(rootPkg.dependencies?.tailwindcss).toBeUndefined();
    expect(rootPkg.dependencies?.['class-variance-authority']).toBeUndefined();
    const uiPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'packages/ui/package.json'), 'utf8'));
    expect(uiPkg.dependencies?.antd).toBe('6.7.4');
    expect(uiPkg.dependencies?.['@fontsource-variable/inter']).toBeUndefined();
    const resolvedAntdPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'node_modules/antd/package.json'), 'utf8'));
    expect(resolvedAntdPkg.version).toBe('6.7.4');
    expect(fs.existsSync(path.join(REPO_ROOT, 'DESIGN-SYSTEM-RULES.md'))).toBe(true);
    expect(fs.existsSync(path.join(REPO_ROOT, '.agent/rules/design-system-antd-6.7.4.md'))).toBe(true);

    const webMain = fs.readFileSync(path.join(REPO_ROOT, 'apps/web/src/main.tsx'), 'utf8');
    expect(webMain.match(/<DesignSystemProvider\b/g)).toHaveLength(1);
    const provider = fs.readFileSync(path.join(REPO_ROOT, 'packages/ui/src/design-system/DesignSystemProvider.tsx'), 'utf8');
    expect(provider.match(/<ConfigProvider\b/g)).toHaveLength(1);

    const icons = fs.readFileSync(path.join(REPO_ROOT, 'packages/ui/src/components/Icons.tsx'), 'utf8');
    expect(icons, 'Icons.tsx draws its own SVG').not.toContain('<svg');
  });

  it('renders PinToggle states and the ContextMenu destructive item as an official antd danger menu item', () => {
    const onParentClick = vi.fn();
    const onToggle = vi.fn();
    const onDelete = vi.fn();

    render(
      <DesignSystemProvider>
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
    expect(unpinnedBtn.getAttribute('aria-label')).toContain('Pin');
    expect(unpinnedBtn.querySelector('.anticon-pushpin')).not.toBeNull();

    const pinnedBtn = screen.getByTestId('pin-toggle-pinned');
    expect(pinnedBtn.getAttribute('aria-pressed')).toBe('true');
    expect(pinnedBtn.getAttribute('aria-label')).toContain('Unpin');
    expect(pinnedBtn.querySelector('.anticon-pushpin')).not.toBeNull();

    fireEvent.click(unpinnedBtn);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onParentClick).not.toHaveBeenCalled();

    const deleteItem = screen.getByRole('menuitem', { name: 'Delete Task' });
    expect(deleteItem.className).toContain('ant-menu-item-danger');
    expect(deleteItem.querySelector('.anticon-delete')).not.toBeNull();
    fireEvent.click(deleteItem);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
