import os from 'node:os';
import { performance } from 'node:perf_hooks';
import {
  BoardSpatialIndex,
  computeSmartSnap,
  computeVisibleWorldRect,
  cullVisibleConnectors,
  diffBoardSnapshots,
  type BoardCanvasItem,
  type BoardCanvasItemKind,
  type BoardConnectorItem
} from '../packages/domain/src/index.ts';

const KINDS: BoardCanvasItemKind[] = [
  'note', 'sticky_note', 'text', 'image', 'todo_list', 'swatch',
  'file_ref', 'folder_ref', 'link', 'column', 'shape', 'divider', 'cwos_record'
];

function generateBoard(count: number): { items: BoardCanvasItem[]; connectors: BoardConnectorItem[] } {
  const cols = Math.ceil(Math.sqrt(count));
  const items: BoardCanvasItem[] = [];
  const connectors: BoardConnectorItem[] = [];
  for (let i = 0; i < count; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const kind = KINDS[i % KINDS.length]!;
    items.push({
      id: `bench-${i}`,
      boardId: 'bench-board',
      kind,
      x: col * 300,
      y: row * 210,
      width: kind === 'divider' ? 320 : 240,
      height: kind === 'divider' ? 44 : 150,
      zIndex: i,
      rotation: 0,
      locked: false,
      groupId: i % 10 === 0 ? `g-${Math.floor(i / 10)}` : null,
      parentColumnId: null,
      columnSortOrder: 0,
      inUnsorted: false,
      syncedNoteGroupId: null,
      linkedBoardId: null,
      sourceTargetKind: null,
      sourceTargetId: null,
      sourceProjectId: null,
      payload: { title: `Item ${i}`, content: `Mixed creative content ${i}` },
      rowRevision: 1,
      updatedAt: '2026-12-29T00:00:00Z'
    });
    if (i > 0 && i % 5 === 0) {
      connectors.push({
        id: `conn-${i}`,
        boardId: 'bench-board',
        sourceItemId: `bench-${i - 1}`,
        targetItemId: `bench-${i}`,
        sourceAnchor: 'right',
        targetAnchor: 'left',
        x1: 0, y1: 0, x2: 100, y2: 0,
        curveType: 'curved',
        strokeColor: '#4385DE',
        strokeWidth: 2,
        lineStyle: 'solid',
        startHead: 'none',
        endHead: 'arrow',
        label: ''
      });
    }
  }
  return { items, connectors };
}

const counts = [50, 100, 500, 1000, 5000, 10000];
const results = counts.map((count) => {
  const { items, connectors } = generateBoard(count);
  const t0 = performance.now();
  const index = new BoardSpatialIndex(items);
  const indexBuildMs = performance.now() - t0;

  const rect = computeVisibleWorldRect({ x: -300, y: -200, zoom: 1 }, { width: 1440, height: 900 }, 320);
  const t1 = performance.now();
  let visible: BoardCanvasItem[] = [];
  for (let r = 0; r < 60; r += 1) {
    visible = index.query(rect);
  }
  const cullFrameMs = (performance.now() - t1) / 60;

  const visibleIds = new Set(visible.map((v) => v.id));
  const t2 = performance.now();
  const visConn = cullVisibleConnectors(connectors, visibleIds, rect, null);
  const connCullMs = performance.now() - t2;

  const t3 = performance.now();
  for (let r = 0; r < 60; r += 1) {
    computeSmartSnap({ x: 304, y: 213, width: 240, height: 150 }, visible, { snapToGrid: true, snapToObjects: true });
  }
  const snapFrameMs = (performance.now() - t3) / 60;

  const modified = items.map((item, idx) => (idx === 0 ? { ...item, x: item.x + 16 } : item));
  const t4 = performance.now();
  const diff = diffBoardSnapshots(items, modified);
  const diffMs = performance.now() - t4;

  const memMb = Number((process.memoryUsage().heapUsed / (1024 * 1024)).toFixed(1));
  return {
    elements: count,
    connectors: connectors.length,
    renderedInViewport: visible.length,
    renderedConnectors: visConn.length,
    cullRatioPct: Number((((count - visible.length) / count) * 100).toFixed(1)),
    indexBuildMs: Number(indexBuildMs.toFixed(2)),
    cullPerFrameMs: Number(cullFrameMs.toFixed(3)),
    connCullMs: Number(connCullMs.toFixed(3)),
    snapPerFrameMs: Number(snapFrameMs.toFixed(3)),
    undoDiffMs: Number(diffMs.toFixed(2)),
    diffUpdated: diff.toUpdate.length,
    heapMb: memMb
  };
});

const report = {
  hardware: {
    cpu: os.cpus()[0]?.model ?? 'Unknown',
    cores: os.cpus().length,
    totalRamGb: Number((os.totalmem() / (1024 ** 3)).toFixed(1)),
    platform: `${os.platform()} ${os.release()}`,
    nodeVersion: process.version
  },
  results
};

console.log(JSON.stringify(report, null, 2));
