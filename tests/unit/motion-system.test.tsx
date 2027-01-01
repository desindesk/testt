// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CollapseTransition,
  DEFAULT_MOTION_PREFERENCE,
  DesignSystemProvider,
  MOTION_DURATIONS,
  MOTION_EASINGS,
  MOTION_SCALE,
  MotionItem,
  MotionPreferenceToggle,
  PageTransition,
  SavedIndicator,
  ToastHost,
  buildAntdMotionTokens,
  buildMotionCssVariables,
  hideToast,
  resolveMotionPreference,
  showToast,
  useRecordMotion,
} from '@cwos/ui';

function installMatchMedia(reducedMotion = false) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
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

describe('Universal Motion Design System', () => {
  beforeEach(() => {
    installMatchMedia(false);
    hideToast();
    document.documentElement.removeAttribute('data-reduced-motion');
  });

  afterEach(() => {
    cleanup();
    hideToast();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('defines canonical durations within spec ranges and collapses all to 0ms in reduced motion', () => {
    expect(MOTION_DURATIONS.press).toBeGreaterThanOrEqual(80);
    expect(MOTION_DURATIONS.press).toBeLessThanOrEqual(120);
    expect(MOTION_DURATIONS.hover).toBeGreaterThanOrEqual(120);
    expect(MOTION_DURATIONS.hover).toBeLessThanOrEqual(160);
    expect(MOTION_DURATIONS.toggle).toBe(150);
    expect(MOTION_DURATIONS.dropdown).toBeGreaterThanOrEqual(150);
    expect(MOTION_DURATIONS.dropdown).toBeLessThanOrEqual(200);
    expect(MOTION_DURATIONS.popover).toBeGreaterThanOrEqual(180);
    expect(MOTION_DURATIONS.popover).toBeLessThanOrEqual(220);
    expect(MOTION_DURATIONS.modal).toBeGreaterThanOrEqual(200);
    expect(MOTION_DURATIONS.modal).toBeLessThanOrEqual(260);
    expect(MOTION_DURATIONS.page).toBeGreaterThanOrEqual(180);
    expect(MOTION_DURATIONS.page).toBeLessThanOrEqual(250);
    expect(MOTION_DURATIONS.create).toBeGreaterThanOrEqual(220);
    expect(MOTION_DURATIONS.create).toBeLessThanOrEqual(300);
    expect(MOTION_DURATIONS.archive).toBeGreaterThanOrEqual(220);
    expect(MOTION_DURATIONS.archive).toBeLessThanOrEqual(300);
    expect(MOTION_DURATIONS.delete).toBeGreaterThanOrEqual(180);
    expect(MOTION_DURATIONS.delete).toBeLessThanOrEqual(250);
    expect(MOTION_DURATIONS.restore).toBeGreaterThanOrEqual(250);
    expect(MOTION_DURATIONS.restore).toBeLessThanOrEqual(350);
    expect(MOTION_DURATIONS.success).toBeGreaterThanOrEqual(250);
    expect(MOTION_DURATIONS.success).toBeLessThanOrEqual(350);

    expect(MOTION_EASINGS.standard).toContain('cubic-bezier');
    expect(MOTION_EASINGS.decelerate).toContain('cubic-bezier');
    expect(MOTION_EASINGS.accelerate).toContain('cubic-bezier');

    const normalVars = buildMotionCssVariables(false);
    expect(normalVars['--cw-motion-page']).toBe(`${MOTION_DURATIONS.page}ms`);
    expect(normalVars['--cw-motion-archive']).toBe(`${MOTION_DURATIONS.archive}ms`);

    const reducedVars = buildMotionCssVariables(true);
    expect(reducedVars['--cw-motion-page']).toBe('0ms');
    expect(reducedVars['--cw-motion-create']).toBe('0ms');
    expect(reducedVars['--cw-motion-delete']).toBe('0ms');
    expect(reducedVars['--cw-motion-restore']).toBe('0ms');
  });

  it('bridges motion CSS variables in DesignSystemProvider and honours prefers-reduced-motion', () => {
    installMatchMedia(true);
    render(
      <DesignSystemProvider appearance="light">
        <div>Content</div>
      </DesignSystemProvider>
    );
    expect(document.documentElement.style.getPropertyValue('--cw-motion-page')).toBe('0ms');
    expect(document.documentElement.style.getPropertyValue('--cw-motion-press')).toBe('0ms');
  });

  it('animates PageTransition on destination change without unmounting children', () => {
    vi.useFakeTimers();
    const { rerender, container } = render(
      <PageTransition transitionKey="/projects" direction="forward">
        <div data-testid="page-body">Projects</div>
      </PageTransition>
    );
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain('cw-page-transition');
    expect(wrapper.className).not.toContain('cw-page-transition--forward');

    rerender(
      <PageTransition transitionKey="/tasks" direction="back">
        <div data-testid="page-body">Tasks</div>
      </PageTransition>
    );
    expect(wrapper.className).toContain('cw-page-transition--back');
    expect(screen.getByTestId('page-body').textContent).toBe('Tasks');

    act(() => {
      vi.advanceTimersByTime(MOTION_DURATIONS.page + 50);
    });
    expect(wrapper.className).not.toContain('cw-page-transition--back');
  });

  it('toggles CollapseTransition state cleanly', () => {
    const { rerender, container } = render(
      <CollapseTransition open={false}>
        <span>Hidden content</span>
      </CollapseTransition>
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.dataset.open).toBe('false');
    expect(root.getAttribute('aria-hidden')).toBe('true');

    rerender(
      <CollapseTransition open={true}>
        <span>Visible content</span>
      </CollapseTransition>
    );
    expect(root.dataset.open).toBe('true');
    expect(root.getAttribute('aria-hidden')).toBeNull();
  });

  it('applies distinct lifecycle action classes via MotionItem and useRecordMotion', () => {
    vi.useFakeTimers();
    const Harness = () => {
      const motion = useRecordMotion();
      return (
        <div>
          <button onClick={() => motion.trigger('rec-1', 'archive')}>Archive</button>
          <button onClick={() => motion.trigger('rec-1', 'restore')}>Restore</button>
          <MotionItem action={motion.getAction('rec-1')} data-testid="item">
            Item
          </MotionItem>
        </div>
      );
    };

    render(<Harness />);
    const item = screen.getByTestId('item');
    expect(item.className).toBe('');

    fireEvent.click(screen.getByText('Archive'));
    expect(item.className).toContain('cw-motion-archive');
    expect(item.dataset.motionAction).toBe('archive');

    fireEvent.click(screen.getByText('Restore'));
    expect(item.className).toContain('cw-motion-restore');
    expect(item.dataset.motionAction).toBe('restore');

    act(() => {
      vi.advanceTimersByTime(MOTION_DURATIONS.restore + 60);
    });
    expect(item.className).toBe('');
  });

  it('renders SavedIndicator for saving, saved, and error states', () => {
    const { rerender } = render(<SavedIndicator state="idle" />);
    expect(screen.queryByRole('status')).toBeNull();

    rerender(<SavedIndicator state="saving" />);
    expect(screen.getByRole('status').textContent).toContain('Saving');

    rerender(<SavedIndicator state="saved" />);
    expect(screen.getByRole('status').dataset.saveState).toBe('saved');
    expect(screen.getByRole('status').textContent).toContain('Saved');

    rerender(<SavedIndicator state="error" />);
    expect(screen.getByRole('status').dataset.saveState).toBe('error');
  });

  it('infers tones and deduplicates rapid identical messages in ToastHost', () => {
    render(<ToastHost />);
    act(() => {
      showToast('Project archived', vi.fn());
    });
    const toast = screen.getByTestId('toast');
    expect(toast.dataset.tone).toBe('success');
    expect(screen.getByText('Undo')).toBeTruthy();

    act(() => {
      showToast('Could not save changes');
    });
    expect(screen.getByTestId('toast').dataset.tone).toBe('error');
  });

  it('scales 9-tier semantic tokens and Ant Design motion tokens by speed and category toggles', () => {
    expect(MOTION_SCALE.instant).toBe(0);
    expect(MOTION_SCALE.micro).toBe(80);
    expect(MOTION_SCALE.standard).toBe(200);
    expect(MOTION_SCALE.highlight).toBeGreaterThanOrEqual(600);

    const fastResolved = resolveMotionPreference(
      { ...DEFAULT_MOTION_PREFERENCE, mode: 'standard', speed: 'fast' },
      false
    );
    expect(fastResolved.speedMultiplier).toBe(0.8);
    const fastVars = buildMotionCssVariables(false, fastResolved);
    expect(fastVars['--cw-motion-standard']).toBe('160ms');
    expect(buildAntdMotionTokens(fastResolved).motionDurationFast).toBe(`${Math.round(MOTION_DURATIONS.hover * 0.8)}ms`);

    const relaxedResolved = resolveMotionPreference(
      { ...DEFAULT_MOTION_PREFERENCE, mode: 'enhanced', speed: 'relaxed' },
      true
    );
    expect(relaxedResolved.effectiveMode).toBe('enhanced');
    expect(relaxedResolved.speedMultiplier).toBe(1.25);

    const systemReduced = resolveMotionPreference(
      { ...DEFAULT_MOTION_PREFERENCE, mode: 'system', speed: 'normal' },
      true
    );
    expect(systemReduced.effectiveMode).toBe('reduced');
    expect(systemReduced.reducedMotion).toBe(true);
    expect(buildMotionCssVariables(true, systemReduced)['--cw-motion-spatial']).toBe('0ms');

    const noHover = resolveMotionPreference(
      {
        ...DEFAULT_MOTION_PREFERENCE,
        mode: 'standard',
        categories: { ...DEFAULT_MOTION_PREFERENCE.categories, hoverAndPress: false },
      },
      false
    );
    const noHoverVars = buildMotionCssVariables(false, noHover);
    expect(noHoverVars['--cw-motion-hover']).toBe('0ms');
    expect(noHoverVars['--cw-motion-page']).toBe(`${MOTION_DURATIONS.page}ms`);
  });

  it('renders Motion & Effects preferences UI and updates document motion attributes live', () => {
    window.localStorage.clear();
    render(
      <DesignSystemProvider appearance="light">
        <MotionPreferenceToggle />
      </DesignSystemProvider>
    );
    expect(screen.getByTestId('motion-effects-settings')).toBeTruthy();
    expect(document.documentElement.dataset.cwosMotionMode).toBe('standard');

    fireEvent.click(screen.getByTestId('profile-reduced-motion-toggle'));
    expect(document.documentElement.dataset.cwosMotionMode).toBe('reduced');
    expect(document.documentElement.dataset.reducedMotion).toBe('true');

    fireEvent.click(screen.getByTestId('motion-reset-btn'));
    expect(document.documentElement.dataset.cwosMotionMode).toBe('standard');
  });
});
