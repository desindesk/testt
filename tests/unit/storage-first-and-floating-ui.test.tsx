// @vitest-environment jsdom
import './setup-dom';
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  ConnectionsStorageWorkspace,
  DesignSystemProvider,
  FlexibleWorkspaceTable,
  FloatingAISearch
} from '@cwos/ui';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('Storage-First Architecture, Flexible Workspace & Floating AI', () => {
  it('keeps File Name fixed and supports drag-reordering Description, Stages and Progress', () => {
    render(
      <DesignSystemProvider appearance="light">
        <FlexibleWorkspaceTable
          rows={[
            { id: 'f1', fileName: 'Floorplan.dwg', isDirectory: false, description: 'Level 1', stageId: 's1', progressPercent: 60 }
          ]}
          stages={[{ id: 's1', label: 'In Progress', color: 'blue', inUseCount: 1 }]}
          canConfigureStages
        />
      </DesignSystemProvider>
    );

    const table = screen.getByTestId('flexible-workspace-table');
    expect(table.getAttribute('data-column-order')).toBe('fileName,description,stages,progress');

    // Drag Progress onto Description -> fileName stays fixed at index 0
    const progressHeader = screen.getAllByTestId('col-header-progress')[0]!;
    const descriptionHeader = screen.getAllByTestId('col-header-description')[0]!;
    fireEvent.dragStart(progressHeader);
    fireEvent.dragOver(descriptionHeader);
    fireEvent.drop(descriptionHeader);

    expect(table.getAttribute('data-column-order')).toBe('fileName,progress,description,stages');
    expect(localStorage.getItem('cwos-workspace-column-order')).toBe(JSON.stringify(['progress', 'description', 'stages']));
  });

  it('renders Connections & Storage with Local/NAS/Cloud support and empty state', () => {
    render(
      <DesignSystemProvider appearance="light">
        <ConnectionsStorageWorkspace
          connections={[]}
          canManageConnections
          nativePickerAvailable={false}
          onConnectStorage={vi.fn()}
          onReconnectStorage={vi.fn()}
          onDisconnectStorage={vi.fn()}
        />
      </DesignSystemProvider>
    );
    expect(screen.getByTestId('connections-storage-workspace')).toBeTruthy();
    expect(screen.getByTestId('connect-storage-btn')).toBeTruthy();
  });

  it('opens and closes Floating AI & Search from bottom-right FloatButton and Escape', () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <DesignSystemProvider appearance="light">
          <FloatingAISearch
            open={open}
            onOpenChange={setOpen}
            conversationContent={<div data-testid="floating-conv">Live conversation</div>}
            onSubmitAskSearch={vi.fn()}
          />
        </DesignSystemProvider>
      );
    }

    render(<Harness />);
    const launcher = screen.getByTestId('floating-ai-search-launcher');
    fireEvent.click(launcher);
    expect(screen.getByTestId('floating-ai-search-panel')).toBeTruthy();
    expect(screen.getByTestId('floating-conv')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('floating-ai-search-panel')).toBeNull();
  });
});
