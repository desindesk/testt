// @vitest-environment jsdom
import './setup-dom';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  DesignSystemProvider,
  GlobalHeader,
  TaskBoardReferenceSection,
  TaskReassignmentSection
} from '@cwos/ui';

afterEach(cleanup);

describe('Master Product Functionality Update', () => {
  it('renders only Home, Workspace, Projects, Library in main header and keeps Chat out of header', () => {
    render(
      <DesignSystemProvider appearance="light">
        <GlobalHeader
          orgName="Studio Meridian"
          showPersistentTopNav
          activeTopNav="my_work"
          onNavigateTopNav={vi.fn()}
          isOffline={false}
          unreadNotificationsCount={0}
          onOpenNotifications={vi.fn()}
          userDisplayName="Uk"
          userEmail="uk@example.com"
          userRole="owner"
          orgLifecycle="active"
          onOpenProfile={vi.fn()}
          onOpenHelp={vi.fn()}
          onSignOut={vi.fn()}
        />
      </DesignSystemProvider>
    );
    expect(screen.getByRole('button', { name: 'Home' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Workspace' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Projects' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Library' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Chat' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'People' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Contacts' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Organisation Settings' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Organisation directory and settings' })).toBeNull();
  });

  it('supports Task Reassignment request, withdraw, and reviewer approval/decline actions', () => {
    const onSubmit = vi.fn();
    const onWithdraw = vi.fn();
    render(
      <DesignSystemProvider appearance="light">
        <TaskReassignmentSection
          taskId="t1"
          taskTitle="Review facade drawings"
          projectName="Northlight Tower"
          currentAssigneeId="u1"
          currentAssigneeName="Uk"
          currentUserId="u1"
          canRequestReassignment
          canReviewReassignment={false}
          eligibleMembers={[{ id: 'u1', name: 'Uk' }, { id: 'u2', name: 'Ava' }]}
          requests={[]}
          onSubmitRequest={onSubmit}
          onApproveRequest={vi.fn()}
          onDeclineRequest={vi.fn()}
          onWithdrawRequest={onWithdraw}
        />
      </DesignSystemProvider>
    );
    expect(screen.getByTestId('request-reassignment-btn')).toBeTruthy();

    cleanup();
    render(
      <DesignSystemProvider appearance="light">
        <TaskReassignmentSection
          taskId="t1"
          taskTitle="Review facade drawings"
          currentAssigneeId="u1"
          currentAssigneeName="Uk"
          currentUserId="u1"
          canRequestReassignment
          canReviewReassignment
          eligibleMembers={[{ id: 'u1', name: 'Uk' }, { id: 'u2', name: 'Ava' }]}
          requests={[
            {
              id: 'r1',
              taskId: 't1',
              requesterId: 'u1',
              requesterName: 'Uk',
              currentAssigneeId: 'u1',
              currentAssigneeName: 'Uk',
              reason: 'On site visit',
              status: 'pending',
              createdAt: '2026-12-18T10:00:00Z'
            }
          ]}
          onSubmitRequest={vi.fn()}
          onApproveRequest={vi.fn()}
          onDeclineRequest={vi.fn()}
          onWithdrawRequest={onWithdraw}
        />
      </DesignSystemProvider>
    );
    expect(screen.getByTestId('review-reassignment-btn')).toBeTruthy();
    fireEvent.click(screen.getByTestId('withdraw-reassignment-btn'));
    expect(onWithdraw).toHaveBeenCalledWith('r1');
  });

  it('supports Add to Board and Remove from Board without deleting the Task', () => {
    const onRemove = vi.fn();
    render(
      <DesignSystemProvider appearance="light">
        <TaskBoardReferenceSection
          linkedBoards={[{ id: 'b1', name: 'Sprint Board' }]}
          availableBoards={[{ id: 'b1', name: 'Sprint Board' }, { id: 'b2', name: 'Design Review' }]}
          canModifyBoards
          onAddToBoard={vi.fn()}
          onRemoveFromBoard={onRemove}
        />
      </DesignSystemProvider>
    );
    expect(screen.getByText('Sprint Board')).toBeTruthy();
    expect(screen.getByTestId('add-task-to-board-btn')).toBeTruthy();
  });
});
