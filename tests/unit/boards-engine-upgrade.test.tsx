// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BoardSpatialIndex,
  arrangeItemsInColumn,
  arrangeItemsInGrid,
  arrangeItemsInRow,
  computeSmartSnap,
  computeVisibleWorldRect,
  cullVisibleConnectors,
  diffBoardSnapshots,
  equaliseItemSizes,
  removeItemOverlaps,
  type BoardCanvasItem,
  type BoardConnectorItem
} from '@cwos/domain';
import { BoardAiAssistPanel } from '../../packages/ui/src/boards/BoardAiAssistPanel';
import { BoardAutosaveQueue, formatBoardSaveStatus } from '../../packages/ui/src/boards/boardAutosave';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function makeItem(id: string, x: number, y: number, overrides: Partial<BoardCanvasItem> = {}): BoardCanvasItem {
  return {
    id,
    boardId: 'b1',
    kind: 'note',
    x,
    y,
    width: 240,
    height: 140,
    zIndex: 1,
    rotation: 0,
    locked: false,
    groupId: null,
    parentColumnId: null,
    columnSortOrder: 0,
    inUnsorted: false,
    syncedNoteGroupId: null,
    linkedBoardId: null,
    sourceTargetKind: null,
    sourceTargetId: null,
    sourceProjectId: null,
    payload: { title: `Card ${id}`, content: 'Studio note' },
    rowRevision: 1,
    updatedAt: '2026-12-29T00:00:00Z',
    ...overrides
  };
}

describe('Advanced Creative Boards Engine', () => {
  it('culls off-screen elements via BoardSpatialIndex while always keeping selected items', () => {
    const items: BoardCanvasItem[] = [];
    for (let i = 0; i < 1000; i += 1) {
      const col = i % 40;
      const row = Math.floor(i / 40);
      items.push(makeItem(`i-${i}`, col * 320, row * 220, { zIndex: i }));
    }
    const index = new BoardSpatialIndex(items);
    const rect = computeVisibleWorldRect({ x: 0, y: 0, zoom: 1 }, { width: 1280, height: 720 }, 160);
    const pinned = new Set(['i-999']);
    const visible = index.query(rect, pinned);

    expect(visible.length).toBeGreaterThan(5);
    expect(visible.length).toBeLessThan(80);
    expect(visible.some((v) => v.id === 'i-0')).toBe(true);
    expect(visible.some((v) => v.id === 'i-999')).toBe(true);

    const connectors: BoardConnectorItem[] = [
      { id: 'c-vis', boardId: 'b1', sourceItemId: 'i-0', targetItemId: 'i-1', sourceAnchor: 'right', targetAnchor: 'left', x1: 0, y1: 0, x2: 320, y2: 0, curveType: 'curved', strokeColor: '#4385DE', strokeWidth: 2, lineStyle: 'solid', startHead: 'none', endHead: 'arrow', label: '' },
      { id: 'c-far', boardId: 'b1', sourceItemId: 'i-500', targetItemId: 'i-501', sourceAnchor: 'right', targetAnchor: 'left', x1: 9000, y1: 9000, x2: 9320, y2: 9000, curveType: 'curved', strokeColor: '#4385DE', strokeWidth: 2, lineStyle: 'solid', startHead: 'none', endHead: 'arrow', label: '' }
    ];
    const visibleIds = new Set(visible.map((v) => v.id));
    const culledConnectors = cullVisibleConnectors(connectors, visibleIds, rect, null);
    expect(culledConnectors.map((c) => c.id)).toEqual(['c-vis']);
  });

  it('computes smart alignment snap guides and respects grid/object snap toggles', () => {
    const neighbor = makeItem('n1', 200, 100, { width: 240, height: 140 });
    const snapped = computeSmartSnap(
      { x: 204, y: 103, width: 240, height: 140 },
      [neighbor],
      { snapToGrid: true, snapToObjects: true }
    );
    expect(snapped.x).toBe(200);
    expect(snapped.y).toBe(100);
    expect(snapped.guideX).toBe(200);
    expect(snapped.guideY).toBe(100);

    const free = computeSmartSnap(
      { x: 203, y: 103, width: 240, height: 140 },
      [neighbor],
      { snapToGrid: false, snapToObjects: false }
    );
    expect(free).toEqual({ x: 203, y: 103, guideX: null, guideY: null });
  });

  it('diffs board snapshots accurately for Undo and Redo across creates, deletes, and moves', () => {
    const a = makeItem('a', 0, 0);
    const b = makeItem('b', 100, 100);
    const c = makeItem('c', 200, 200);
    const diff = diffBoardSnapshots([a, b], [{ ...a, x: 40 }, c]);
    expect(diff.toUpdate.map((i) => i.id)).toEqual(['a']);
    expect(diff.toDelete.map((i) => i.id)).toEqual(['b']);
    expect(diff.toCreate.map((i) => i.id)).toEqual(['c']);
  });

  it('persists BoardAutosaveQueue locally, coalesces updates, recovers across restarts, and handles retry honestly', async () => {
    const queue = new BoardAutosaveQueue('acct1', 'board1');
    const statuses: string[] = [];
    queue.subscribe((s) => statuses.push(s));

    const failingExec = {
      onUpdateItem: vi.fn(async () => { throw new Error('Network down'); }),
      onBatchUpdateItems: vi.fn(async () => undefined),
      onDeleteItem: vi.fn(async () => undefined),
      onUpdateBoardMeta: vi.fn(async () => undefined)
    };

    queue.enqueue({ kind: 'update_item', itemId: 'i1', patch: { x: 10 } }, failingExec);
    await waitFor(() => expect(queue.getStatus()).toBe('failed'));
    expect(formatBoardSaveStatus(queue.getStatus())).toBe('Sync failed — Retry');
    expect(queue.getPendingCount()).toBe(1);

    // Simulate app restart: new queue instance loads pending op from localStorage
    const recovered = new BoardAutosaveQueue('acct1', 'board1');
    expect(recovered.getPendingCount()).toBe(1);
    expect(recovered.getStatus()).toBe('saved_locally');

    const okExec = {
      onUpdateItem: vi.fn(async () => undefined),
      onBatchUpdateItems: vi.fn(async () => undefined),
      onDeleteItem: vi.fn(async () => undefined),
      onUpdateBoardMeta: vi.fn(async () => undefined)
    };
    const flushed = await recovered.flush(okExec);
    expect(flushed).toBe(true);
    expect(recovered.getPendingCount()).toBe(0);
    expect(recovered.getStatus()).toBe('synced');
    expect(okExec.onUpdateItem).toHaveBeenCalledWith('board1', 'i1', { x: 10 });
  });

  it('BoardAiAssistPanel shows proposals as preview first and only applies on explicit user approval', async () => {
    const onApply = vi.fn(async () => undefined);
    render(
      <BoardAiAssistPanel
        boardName="Courtyard House"
        selectedItems={[]}
        allItems={[makeItem('a', 0, 0)]}
        canEdit
        onClose={vi.fn()}
        onApplyCards={onApply}
      />
    );

    fireEvent.click(screen.getByTestId('board-ai-palette'));
    expect(screen.getByTestId('board-ai-preview')).toBeTruthy();
    expect(onApply).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('board-ai-approve-btn'));
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));
    expect(onApply.mock.calls[0]![0]).toHaveLength(4);
  });

  it('arranges selected items into rows, columns, grids, equalises sizes, and removes overlaps', () => {
    const items = [
      makeItem('a', 100, 100, { width: 200, height: 120 }),
      makeItem('b', 110, 110, { width: 320, height: 180 }),
      makeItem('c', 120, 120, { width: 240, height: 140 }),
      makeItem('d', 130, 130, { width: 260, height: 150 })
    ];

    const row = arrangeItemsInRow(items, 20);
    expect(row).toHaveLength(4);
    expect(row[1]!.x).toBe(row[0]!.x + 200 + 20);
    expect(new Set(row.map((r) => r.y)).size).toBe(1);

    const col = arrangeItemsInColumn(items, 16);
    expect(col).toHaveLength(4);
    expect(col[1]!.y).toBe(col[0]!.y + 120 + 16);
    expect(new Set(col.map((c) => c.x)).size).toBe(1);

    const grid = arrangeItemsInGrid(items, 2, 20);
    expect(grid).toHaveLength(4);
    expect(grid[0]!.y).toBe(grid[1]!.y);
    expect(grid[2]!.y).toBeGreaterThan(grid[0]!.y);

    const eq = equaliseItemSizes(items);
    expect(new Set(eq.map((e) => e.width)).size).toBe(1);
    expect(new Set(eq.map((e) => e.height)).size).toBe(1);

    const spread = removeItemOverlaps(items, 20);
    expect(spread).toHaveLength(4);
    expect(spread[1]!.x > spread[0]!.x || spread[1]!.y > spread[0]!.y).toBe(true);
  });
});
