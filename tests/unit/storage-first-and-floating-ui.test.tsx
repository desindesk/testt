// @vitest-environment jsdom
import './setup-dom';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  DesignSystemProvider,
  FlexibleWorkspaceTable,
} from '@cwos/ui';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('Flexible Workspace & Floating AI', () => {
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
});
