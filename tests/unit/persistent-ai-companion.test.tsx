// @vitest-environment jsdom
import './setup-dom';
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  AI_COMPANION_MOTION,
  type AICompanionMode,
  DesignSystemProvider,
  PersistentAICompanionFloating,
  PersistentAICompanionPanel
} from '@cwos/ui';

afterEach(cleanup);

function CompanionHarness({
  initialMode = 'docked',
  onSubmit = vi.fn()
}: {
  initialMode?: AICompanionMode;
  onSubmit?: (q: string) => void;
}) {
  const [mode, setMode] = useState<AICompanionMode>(initialMode);
  const [lastWidth, setLastWidth] = useState<'docked' | 'expanded'>('docked');

  return (
    <DesignSystemProvider appearance="light">
      <PersistentAICompanionPanel
        mode={mode}
        threadTitle="Q4 Deliverables"
        conversationContent={<div data-testid="companion-history">Preserved conversation history</div>}
        onExpandToggle={() => {
          const next = mode === 'expanded' ? 'docked' : 'expanded';
          setLastWidth(next);
          setMode(next);
        }}
        onMinimize={() => setMode('minimized')}
        onClose={() => setMode('closed')}
        onReopen={() => setMode(lastWidth)}
        onSubmitAskSearch={(q) => onSubmit(q)}
      />
      <PersistentAICompanionFloating mode={mode} onReopen={() => setMode(lastWidth)} />
    </DesignSystemProvider>
  );
}

describe('Persistent Adaptive AI Companion', () => {
  it('exposes the exact approved companion motion timings', () => {
    expect(AI_COMPANION_MOTION.homeToCompanionMs).toBe(320);
    expect(AI_COMPANION_MOTION.destinationAppearMs).toBe(200);
    expect(AI_COMPANION_MOTION.minimizeToPillMs).toBe(240);
    expect(AI_COMPANION_MOTION.closeToIconMs).toBe(240);
    expect(AI_COMPANION_MOTION.reopenFromFloatingMs).toBe(280);
    expect(AI_COMPANION_MOTION.expandRestoreMs).toBe(250);
    expect(AI_COMPANION_MOTION.returnToHomeMs).toBe(420);
    expect(AI_COMPANION_MOTION.primaryEasing).toBe('cubic-bezier(0.22, 1, 0.36, 1)');
  });

  it('toggles between docked and expanded widths while preserving conversation history', () => {
    render(<CompanionHarness initialMode="docked" />);
    const panel = screen.getByTestId('ai-companion-panel');
    expect(panel.getAttribute('data-companion-mode')).toBe('docked');
    expect(screen.getByTestId('companion-history')).toBeTruthy();

    fireEvent.click(screen.getByTestId('ai-companion-expand-btn'));
    expect(screen.getByTestId('ai-companion-panel').getAttribute('data-companion-mode')).toBe('expanded');
    expect(screen.getByTestId('companion-history')).toBeTruthy();

    fireEvent.click(screen.getByTestId('ai-companion-expand-btn'));
    expect(screen.getByTestId('ai-companion-panel').getAttribute('data-companion-mode')).toBe('docked');
  });

  it('minimizes to labelled floating AI pill and reopens the exact same conversation', () => {
    render(<CompanionHarness initialMode="docked" />);
    fireEvent.click(screen.getByTestId('ai-companion-minimize-btn'));

    expect(screen.queryByTestId('ai-companion-panel')).toBeNull();
    const pill = screen.getByTestId('ai-companion-floating-pill');
    expect(pill.textContent).toContain('AI & Search');

    fireEvent.click(pill);
    expect(screen.getByTestId('ai-companion-panel').getAttribute('data-companion-mode')).toBe('docked');
    expect(screen.getByTestId('companion-history')).toBeTruthy();
  });

  it('closes to compact floating AI icon without deleting history and reopens on click', () => {
    render(<CompanionHarness initialMode="expanded" />);
    fireEvent.click(screen.getByTestId('ai-companion-close-btn'));

    expect(screen.queryByTestId('ai-companion-panel')).toBeNull();
    const icon = screen.getByTestId('ai-companion-floating-icon');
    expect(icon).toBeTruthy();

    fireEvent.click(icon);
    expect(screen.getByTestId('ai-companion-panel')).toBeTruthy();
    expect(screen.getByTestId('companion-history')).toBeTruthy();
  });

  it('submits follow-up queries via Send button click exactly once', () => {
    const onSubmit = vi.fn();
    render(<CompanionHarness initialMode="docked" onSubmit={onSubmit} />);

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Follow up question' } });
    fireEvent.click(screen.getByTestId('ask-search-send-btn'));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith('Follow up question');
  });
});
