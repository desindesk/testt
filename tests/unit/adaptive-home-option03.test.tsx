// @vitest-environment jsdom
import './setup-dom';
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);
import {
  ADAPTIVE_HOME_MOTION,
  AdaptiveHome,
  DesignSystemProvider,
  SplitLauncherHome
} from '@cwos/ui';

function AdaptiveHomeHarness({
  role = 'owner',
  recentThreadTitle = null,
  onSubmit = vi.fn(),
  onResume = vi.fn(),
  onNavigate = vi.fn()
}: {
  role?: 'owner' | 'admin' | 'member';
  recentThreadTitle?: string | null;
  onSubmit?: (q: string) => void;
  onResume?: () => void;
  onNavigate?: (d: string) => void;
}) {
  const [active, setActive] = useState(false);
  return (
    <DesignSystemProvider appearance="light">
      <AdaptiveHome
        role={role}
        orgName="Studio Meridian"
        orgLogoUrl={null}
        orgLifecycle="active"
        userDisplayName="Uk"
        conversationActive={active}
        onActivateConversation={() => setActive(true)}
        onCloseConversation={() => setActive(false)}
        onNavigate={(d) => onNavigate(d)}
        onSubmitAskSearch={(q) => onSubmit(q)}
        recentThreadTitle={recentThreadTitle}
        onResumeRecent={
          recentThreadTitle
            ? () => {
                onResume();
                setActive(true);
              }
            : undefined
        }
        conversationContent={<div data-testid="mock-conversation-body">Actual conversation content</div>}
      />
    </DesignSystemProvider>
  );
}

describe('Adaptive Home — Option 03 (420ms Hybrid Fluid)', () => {
  it('exposes the exact approved 420ms Hybrid Fluid motion configuration', () => {
    expect(ADAPTIVE_HOME_MOTION.openingMs).toBe(420);
    expect(ADAPTIVE_HOME_MOTION.closingMs).toBe(420);
    expect(ADAPTIVE_HOME_MOTION.navMs).toBe(420);
    expect(ADAPTIVE_HOME_MOTION.composerMs).toBe(420);
    expect(ADAPTIVE_HOME_MOTION.brandingFadeMs).toBe(180);
    expect(ADAPTIVE_HOME_MOTION.conversationRevealMs).toBe(220);
    expect(ADAPTIVE_HOME_MOTION.dividerMs).toBe(200);
    expect(ADAPTIVE_HOME_MOTION.navHoverMs).toBe(150);
    expect(ADAPTIVE_HOME_MOTION.composerFocusMs).toBe(150);
    expect(ADAPTIVE_HOME_MOTION.sendPressMs).toBe(120);
    expect(ADAPTIVE_HOME_MOTION.searchCardHoverMs).toBe(150);
    expect(ADAPTIVE_HOME_MOTION.themeTransitionMs).toBe(200);
    expect(ADAPTIVE_HOME_MOTION.primaryEasing).toBe('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(ADAPTIVE_HOME_MOTION.entranceEasing).toBe('cubic-bezier(0.2, 0.8, 0.2, 1)');
  });

  it('renders resting Home with user greeting (org name only in header) and the 5 approved Home shortcuts', () => {
    render(<AdaptiveHomeHarness role="owner" />);
    expect(screen.getByTestId('home-greeting').textContent).toContain('Uk.');
    expect(screen.queryByTestId('adaptive-home-org-name')).toBeNull();
    expect(screen.getByTestId('home-dest-my_work')).toBeTruthy();
    expect(screen.getByTestId('home-dest-projects')).toBeTruthy();
    expect(screen.getByTestId('home-dest-library')).toBeTruthy();
    expect(screen.getByTestId('home-dest-people')).toBeTruthy();
    expect(screen.getByTestId('home-dest-contacts')).toBeTruthy();
    expect(screen.queryByTestId('adaptive-home-layout18')).toBeNull();
  });

  it('never activates Layout 18 on click, focus, typing, pasting, or whitespace-only submission', () => {
    const onSubmit = vi.fn();
    render(<AdaptiveHomeHarness onSubmit={onSubmit} />);

    const input = screen.getByRole('textbox');
    fireEvent.click(input);
    fireEvent.focus(input);
    expect(screen.queryByTestId('adaptive-home-layout18')).toBeNull();

    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.queryByTestId('adaptive-home-layout18')).toBeNull();

    fireEvent.change(input, { target: { value: 'Find project floorplans' } });
    expect(screen.queryByTestId('adaptive-home-layout18')).toBeNull();
    expect(screen.getByTestId('home-greeting')).toBeTruthy();
  });

  it('activates Layout 18 on valid submission, dispatches exactly one request, and restores on close', () => {
    const onSubmit = vi.fn();
    render(<AdaptiveHomeHarness onSubmit={onSubmit} />);

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Summarize Q4 deliverables' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith('Summarize Q4 deliverables');
    expect(screen.getByTestId('adaptive-home-layout18')).toBeTruthy();
    expect(screen.getByTestId('mock-conversation-body')).toBeTruthy();

    // Close via Close button
    fireEvent.click(screen.getByTestId('adaptive-home-close'));
    expect(screen.queryByTestId('adaptive-home-layout18')).toBeNull();
    expect(screen.getByTestId('home-greeting')).toBeTruthy();
  });

  it('supports explicit conversation resume without resending queries and closes on Escape', () => {
    const onSubmit = vi.fn();
    const onResume = vi.fn();
    render(<AdaptiveHomeHarness recentThreadTitle="Previous studio notes" onSubmit={onSubmit} onResume={onResume} />);

    const resumeBtn = screen.getByRole('button', { name: /Previous studio notes/i });
    fireEvent.click(resumeBtn);

    expect(onResume).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId('adaptive-home-layout18')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('adaptive-home-layout18')).toBeNull();
  });

  it('renders Option 02 Split Launcher with permanent navigation and inline workspace', () => {
    render(
      <DesignSystemProvider appearance="light">
        <SplitLauncherHome
          role="admin"
          orgLifecycle="active"
          onNavigate={vi.fn()}
          onSubmitAskSearch={vi.fn()}
          conversationContent={<div data-testid="split-conv">Split workspace</div>}
        />
      </DesignSystemProvider>
    );
    expect(screen.getByTestId('home-workspace').getAttribute('data-home-layout')).toBe('split_launcher');
    expect(screen.getByTestId('split-conv')).toBeTruthy();
    expect(screen.getByTestId('home-dest-contacts')).toBeTruthy();
  });
});
