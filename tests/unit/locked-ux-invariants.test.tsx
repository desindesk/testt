// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AiSearchWindow,
  GlobalHeader,
  HomeHub,
  PopoverMenu,
  aiSessionReducer
} from '@cwos/ui';
import { PageNav } from '../../packages/ui/src/shell/PageNav';

afterEach(cleanup);

describe('Locked UX & Component Invariants (2026-12-29)', () => {
  it('locks GlobalHeader Refresh button between Forward and Search and Notification bell on right', () => {
    render(
      <GlobalHeader
        sidebarOpen
        onToggleSidebar={vi.fn()}
        onBack={vi.fn()}
        onForward={vi.fn()}
        onRefresh={vi.fn()}
        onSearch={vi.fn()}
        isOffline={false}
        unreadNotificationsCount={3}
        onOpenNotifications={vi.fn()}
      />
    );
    const forward = screen.getByTestId('page-forward');
    const refresh = screen.getByTestId('page-refresh');
    const search = screen.getByTestId('header-search');
    expect(forward.compareDocumentPosition(refresh) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(refresh.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId('global-notifications-button')).toBeTruthy();
  });

  it('locks universal breadcrumb removal (PageNav always renders null)', () => {
    const { container } = render(
      <PageNav trail={[{ label: 'Projects' }, { label: 'Architecture' }]} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('locks Home branding defaults, notification bell near profile, ArrowUp send, and Resume icon', () => {
    const onResume = vi.fn();
    render(
      <HomeHub
        role="owner"
        orgName="Studio North"
        orgLogoUrl="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
        orgLifecycle="active"
        userDisplayName="Asha Rao"
        unreadNotifications={4}
        onNavigate={vi.fn()}
        onSubmit={vi.fn()}
        onResume={onResume}
      />
    );
    // Logo shown, org name hidden by default
    expect(screen.getByTestId('home-org-logo')).toBeTruthy();
    expect(screen.queryByTestId('global-org-name')).toBeNull();
    // Notification bell present near profile; no unread badge on My Work tile
    expect(screen.getByTestId('home-notifications-button')).toBeTruthy();
    expect(screen.getByTestId('home-dest-my_work').querySelector('.ant-badge-count')).toBeNull();
    // ArrowUp send icon
    expect(screen.getByTestId('ask-search-send-btn').querySelector('.anticon-arrow-up')).not.toBeNull();
    // Resume conversation button includes icon
    const resumeBtn = screen.getByTestId('home-resume-conversation-btn');
    expect(resumeBtn.querySelector('.anticon')).not.toBeNull();
    fireEvent.click(resumeBtn);
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it('locks AI & Search native Windows controls (Minimize, Maximize/Restore, Close), no duplicate options menu, and outside click dismiss', () => {
    const onMinimize = vi.fn();
    const onClose = vi.fn();
    const onMaximize = vi.fn();
    const onDock = vi.fn();

    render(
      <div>
        <button type="button" data-testid="outside-page-target">Outside</button>
        <AiSearchWindow
          mode="docked"
          conversations={[{ id: 'c1', title: 'Hello', pinned: false, text: 'Hello' }]}
          activeId="c1"
          onOpen={vi.fn()}
          onNew={vi.fn()}
          onRename={vi.fn()}
          onPin={vi.fn()}
          onDelete={vi.fn()}
          onMinimize={onMinimize}
          onClose={onClose}
          onMaximize={onMaximize}
          onDock={onDock}
          composer={<textarea aria-label="Ask" />}
        >
          <div>Answer</div>
        </AiSearchWindow>
      </div>
    );

    // No duplicate three-dot options menu in AI header
    expect(screen.queryByTestId('ai-more')).toBeNull();
    // Direct search + native Windows trio
    expect(screen.getByTestId('ai-search-conversations')).toBeTruthy();
    expect(screen.getByTestId('ai-minimize')).toBeTruthy();
    expect(screen.getByTestId('ai-maximize')).toBeTruthy();
    expect(screen.getByTestId('ai-close')).toBeTruthy();

    fireEvent.click(screen.getByTestId('ai-close'));
    expect(onClose).toHaveBeenCalledTimes(1);

    // Clicking outside the AI window dismisses it without requiring Close button
    fireEvent.pointerDown(screen.getByTestId('outside-page-target'));
    expect(onMinimize).toHaveBeenCalledTimes(1);

    // aiSessionReducer close event transitions to closed
    expect(aiSessionReducer({ mode: 'docked', back: 'docked', conversationId: 'c1' }, { type: 'close' }).mode).toBe('closed');
  });

  it('locks Universal Single-Action Overflow Menu Rule (0 -> null, 1 -> direct icon button, 2+ -> overflow menu)', () => {
    const onSingle = vi.fn();
    const { rerender, container } = render(
      <PopoverMenu triggerLabel="⋯" ariaLabel="Actions" items={[]} />
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <PopoverMenu
        triggerLabel="⋯"
        ariaLabel="Actions"
        items={[{ id: 'manage-sources', label: 'Manage Sources', onSelect: onSingle }]}
      />
    );
    const singleBtn = screen.getByRole('button', { name: 'Manage Sources' });
    expect(singleBtn.getAttribute('aria-haspopup')).toBeNull();
    fireEvent.click(singleBtn);
    expect(onSingle).toHaveBeenCalledTimes(1);

    rerender(
      <PopoverMenu
        triggerLabel="⋯"
        ariaLabel="Actions"
        items={[
          { id: 'manage-sections', label: 'Manage Sections', onSelect: vi.fn() },
          { id: 'manage-sources', label: 'Manage Sources', onSelect: vi.fn() }
        ]}
      />
    );
    expect(screen.getByRole('button', { name: 'Actions' }).getAttribute('aria-haspopup')).toBe('menu');
  });
});
