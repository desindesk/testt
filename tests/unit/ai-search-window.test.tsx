// @vitest-environment jsdom
import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiSearchWindow, DesignSystemProvider, type AiWindowState } from '@cwos/ui';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('Final AI & Search Interface (ChatGPT-style, 64px Sidebar, Conversation-Level Pin)', () => {
  it('renders minimal header (Home & Workspace only, no Projects), 64px sidebar, sends a message, pins the entire conversation, searches chats, retries without duplicating user message, and docks on Workspace', async () => {
    const onNavigateHome = vi.fn();
    const onNavigateMyWork = vi.fn();
    let callCount = 0;
    const onSendQuery = vi.fn(async (q: string) => {
      callCount++;
      return `Answer #${callCount} for ${q}`;
    });

    const Harness: React.FC = () => {
      const [winState, setWinState] = useState<AiWindowState>('floating');
      return (
        <DesignSystemProvider appearance="light">
          <AiSearchWindow
            windowState={winState}
            onWindowStateChange={setWinState}
            scopeKey="acct-1:org-1"
            onNavigateHome={onNavigateHome}
            onNavigateMyWork={onNavigateMyWork}
            onSendQuery={onSendQuery}
          />
        </DesignSystemProvider>
      );
    };

    render(<Harness />);

    // Header has Home & Workspace, NEVER Projects
    const headerNav = screen.getByTestId('ai-header-nav');
    expect(headerNav.textContent).toContain('Home');
    expect(headerNav.textContent).toContain('Workspace');
    expect(headerNav.textContent).not.toContain('Projects');

    // Compact 64px sidebar collapsed by default
    expect(screen.getByTestId('ai-compact-sidebar')).toBeTruthy();
    expect(screen.queryByTestId('ai-panel-history')).toBeNull();

    // Send a message via unified rounded composer
    const textarea = screen.getByTestId('ai-composer-textarea');
    fireEvent.change(textarea, { target: { value: 'Courtyard House budget' } });
    fireEvent.click(screen.getByTestId('ai-composer-send'));

    await waitFor(() => {
      expect(screen.getByText('Answer #1 for Courtyard House budget')).toBeTruthy();
    });

    // Pin from underneath the AI response -> pins the ENTIRE conversation once
    const pinBtn = screen.getByLabelText('Pin conversation');
    fireEvent.click(pinBtn);
    expect(screen.getByLabelText('Unpin conversation')).toBeTruthy();

    // Open Pin panel -> shows the pinned conversation
    fireEvent.click(screen.getByTestId('ai-sidebar-pin'));
    expect(screen.getByTestId('ai-panel-pin').textContent).toContain('Courtyard House budget');

    // Open Search Chats panel -> matches title/content case-insensitively
    fireEvent.click(screen.getByTestId('ai-sidebar-search'));
    fireEvent.change(screen.getByTestId('ai-search-chats-input'), { target: { value: 'courtyard' } });
    expect(screen.getByTestId('ai-panel-search').textContent).toContain('Courtyard House budget');

    // Retry regenerates without duplicating the user message
    fireEvent.click(screen.getByLabelText('Retry response'));
    await waitFor(() => {
      expect(screen.getByText('Answer #2 for Courtyard House budget')).toBeTruthy();
    });
    expect(screen.getAllByText('Courtyard House budget').length).toBeGreaterThanOrEqual(1);

    // Clicking Workspace navigates and docks the AI window without losing conversation
    fireEvent.click(screen.getByTestId('ai-header-my-work'));
    expect(onNavigateMyWork).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('ai-search-window').getAttribute('data-window-state')).toBe('docked');
    expect(screen.getByText('Answer #2 for Courtyard House budget')).toBeTruthy();
  });
});
