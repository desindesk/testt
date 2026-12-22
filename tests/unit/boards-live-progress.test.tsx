// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoardsWorkspace, DesignSystemProvider } from '@cwos/ui';

afterEach(() => {
  cleanup();
});

const baseBoard = {
  id: 'board-1',
  name: 'Design Review',
  description: '',
  layout: 'stacked' as const,
  sortOrder: 0,
  rowRevision: 1,
  lifecycle: 'active' as const,
  updatedAt: '2026-12-21T00:00:00.000Z'
};

describe('Boards Redesign & Live Progress Editing (B11–B16, B26–B29)', () => {
  it('renders editable Ant Design Select for authorized work_space_file & task cards, read-only Tag for view-only, and omits Progress on Notes/unavailable cards', () => {
    const onUpdateProgress = vi.fn().mockResolvedValue(undefined);

    render(
      <DesignSystemProvider appearance="light">
        <BoardsWorkspace
          isRestricted={false}
          boards={[baseBoard]}
          activeBoard={{
            board: baseBoard,
            sections: [],
            placements: [
              {
                id: 'pl-file-edit',
                boardId: 'board-1',
                sectionId: null,
                targetKind: 'work_space_file',
                targetId: 'inc-1',
                projectId: 'proj-1',
                label: 'Elevation_v3.dwg',
                status: 'active',
                unavailableReason: null,
                sortOrder: 0,
                progress: 'In Progress',
                canEditProgress: true
              },
              {
                id: 'pl-file-view',
                boardId: 'board-1',
                sectionId: null,
                targetKind: 'work_space_file',
                targetId: 'inc-2',
                projectId: 'proj-2',
                label: 'Permit_Set.pdf',
                status: 'active',
                unavailableReason: null,
                sortOrder: 1,
                progress: 'Nearly Complete',
                canEditProgress: false
              },
              {
                id: 'pl-task-edit',
                boardId: 'board-1',
                sectionId: null,
                targetKind: 'task',
                targetId: 'task-1',
                projectId: 'proj-1',
                label: 'Submit structural calcs',
                status: 'active',
                unavailableReason: null,
                sortOrder: 2,
                progress: 'to_do',
                canEditProgress: true
              },
              {
                id: 'pl-note',
                boardId: 'board-1',
                sectionId: null,
                targetKind: 'project_note',
                targetId: 'note-1',
                projectId: 'proj-1',
                label: 'Site Visit Notes',
                status: 'active',
                unavailableReason: null,
                sortOrder: 3
              },
              {
                id: 'pl-unavail',
                boardId: 'board-1',
                sectionId: null,
                targetKind: 'work_space_file',
                targetId: 'inc-3',
                projectId: 'proj-3',
                label: 'Unavailable item',
                status: 'unavailable',
                unavailableReason: 'Access revoked',
                sortOrder: 4
              }
            ]
          }}
          availableProjects={[]}
          onSelectBoard={vi.fn()}
          onCreateBoard={vi.fn()}
          onUpdateBoard={vi.fn()}
          onDuplicateBoard={vi.fn()}
          onDeleteBoard={vi.fn()}
          onCreateSection={vi.fn()}
          onUpdateSection={vi.fn()}
          onRemoveSection={vi.fn()}
          onAddPlacement={vi.fn()}
          onRemovePlacement={vi.fn()}
          onUpdatePlacementProgress={onUpdateProgress}
        />
      </DesignSystemProvider>
    );

    // Authorized work_space_file & task get editable Ant Design Select
    expect(screen.getByTestId('board-card-progress-select-pl-file-edit')).toBeTruthy();
    expect(screen.getByTestId('board-card-progress-select-pl-task-edit')).toBeTruthy();

    // View-only work_space_file gets read-only Tag (no Select)
    expect(screen.getByTestId('board-card-progress-readonly-pl-file-view').textContent).toBe('Nearly Complete');
    expect(screen.queryByTestId('board-card-progress-select-pl-file-view')).toBeNull();

    // Notes and unavailable cards never render Progress controls
    expect(screen.queryByTestId('board-card-progress-pl-note')).toBeNull();
    expect(screen.queryByTestId('board-card-progress-pl-unavail')).toBeNull();
  });
});
