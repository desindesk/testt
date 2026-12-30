/**
 * Creative Work OS — Spatial Indexing, Viewport Culling, Smart Alignment Snap & History Diff Engine
 * Enables 60 FPS interaction on boards with 1,000–5,000+ mixed elements by culling off-screen nodes
 * and providing O(1)-cell spatial queries.
 */
import type { BoardCanvasItem, BoardConnectorItem } from './visual-boards';

export interface BoardViewportRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface SpatialCellKey {
  cx: number;
  cy: number;
}

const DEFAULT_CELL_SIZE = 512;
const DEFAULT_ITEM_HEIGHT = 160;

export class BoardSpatialIndex {
  private readonly cellSize: number;
  private readonly cells = new Map<string, BoardCanvasItem[]>();
  private readonly itemBounds = new Map<string, BoardViewportRect>();

  constructor(items: readonly BoardCanvasItem[], cellSize = DEFAULT_CELL_SIZE) {
    this.cellSize = Math.max(128, cellSize);
    for (const item of items) {
      const bounds: BoardViewportRect = {
        minX: item.x,
        minY: item.y,
        maxX: item.x + Math.max(40, item.width),
        maxY: item.y + Math.max(40, item.height ?? DEFAULT_ITEM_HEIGHT)
      };
      this.itemBounds.set(item.id, bounds);
      const x0 = Math.floor(bounds.minX / this.cellSize);
      const x1 = Math.floor(bounds.maxX / this.cellSize);
      const y0 = Math.floor(bounds.minY / this.cellSize);
      const y1 = Math.floor(bounds.maxY / this.cellSize);
      for (let cx = x0; cx <= x1; cx += 1) {
        for (let cy = y0; cy <= y1; cy += 1) {
          const key = `${cx}:${cy}`;
          let bucket = this.cells.get(key);
          if (!bucket) {
            bucket = [];
            this.cells.set(key, bucket);
          }
          bucket.push(item);
        }
      }
    }
  }

  /** Returns all items intersecting `rect` (deduplicated, preserving zIndex order). */
  query(rect: BoardViewportRect, alwaysIncludeIds?: ReadonlySet<string>): BoardCanvasItem[] {
    const x0 = Math.floor(rect.minX / this.cellSize);
    const x1 = Math.floor(rect.maxX / this.cellSize);
    const y0 = Math.floor(rect.minY / this.cellSize);
    const y1 = Math.floor(rect.maxY / this.cellSize);
    const seen = new Set<string>();
    const hits: BoardCanvasItem[] = [];

    for (let cx = x0; cx <= x1; cx += 1) {
      for (let cy = y0; cy <= y1; cy += 1) {
        const bucket = this.cells.get(`${cx}:${cy}`);
        if (!bucket) continue;
        for (const item of bucket) {
          if (seen.has(item.id)) continue;
          const b = this.itemBounds.get(item.id)!;
          if (b.maxX >= rect.minX && b.minX <= rect.maxX && b.maxY >= rect.minY && b.minY <= rect.maxY) {
            seen.add(item.id);
            hits.push(item);
          }
        }
      }
    }

    if (alwaysIncludeIds && alwaysIncludeIds.size > 0) {
      for (const bucket of this.cells.values()) {
        for (const item of bucket) {
          if (alwaysIncludeIds.has(item.id) && !seen.has(item.id)) {
            seen.add(item.id);
            hits.push(item);
          }
        }
      }
    }

    hits.sort((a, b) => a.zIndex - b.zIndex);
    return hits;
  }

  get cellCount(): number {
    return this.cells.size;
  }
}

/**
 * Computes the visible canvas world-space rectangle from pan/zoom viewport and container size,
 * padded with `overscanPx` (in world units) so smooth panning never flickers.
 */
export function computeVisibleWorldRect(
  viewport: { x: number; y: number; zoom: number },
  container: { width: number; height: number },
  overscanPx = 320
): BoardViewportRect {
  const zoom = Math.max(0.1, viewport.zoom);
  const pad = overscanPx / zoom;
  return {
    minX: -viewport.x / zoom - pad,
    minY: -viewport.y / zoom - pad,
    maxX: (-viewport.x + Math.max(320, container.width)) / zoom + pad,
    maxY: (-viewport.y + Math.max(240, container.height)) / zoom + pad
  };
}

/** Filters connectors to only those with at least one endpoint visible or selected. */
export function cullVisibleConnectors(
  connectors: readonly BoardConnectorItem[],
  visibleItemIds: ReadonlySet<string>,
  worldRect: BoardViewportRect,
  selectedConnectorId: string | null
): BoardConnectorItem[] {
  return connectors.filter((c) => {
    if (c.id === selectedConnectorId) return true;
    if (c.sourceItemId && visibleItemIds.has(c.sourceItemId)) return true;
    if (c.targetItemId && visibleItemIds.has(c.targetItemId)) return true;
    if (!c.sourceItemId && !c.targetItemId) {
      const minX = Math.min(c.x1, c.x2);
      const maxX = Math.max(c.x1, c.x2);
      const minY = Math.min(c.y1, c.y2);
      const maxY = Math.max(c.y1, c.y2);
      return maxX >= worldRect.minX && minX <= worldRect.maxX && maxY >= worldRect.minY && minY <= worldRect.maxY;
    }
    return false;
  });
}

export interface SmartSnapResult {
  x: number;
  y: number;
  guideX: number | null;
  guideY: number | null;
}

/**
 * Computes snapped position with optional grid snapping (8px) and smart object alignment guides
 * (left edge, horizontal center, right edge; top edge, vertical middle, bottom edge).
 */
export function computeSmartSnap(
  candidate: { x: number; y: number; width: number; height: number },
  neighbors: readonly BoardCanvasItem[],
  options: { snapToGrid: boolean; snapToObjects: boolean; gridSize?: number; threshold?: number }
): SmartSnapResult {
  const grid = options.gridSize ?? 8;
  const threshold = options.threshold ?? 9;
  let nx = options.snapToGrid ? Math.round(candidate.x / grid) * grid : Math.round(candidate.x);
  let ny = options.snapToGrid ? Math.round(candidate.y / grid) * grid : Math.round(candidate.y);
  let guideX: number | null = null;
  let guideY: number | null = null;

  if (!options.snapToObjects || neighbors.length === 0) {
    return { x: nx, y: ny, guideX, guideY };
  }

  let bestDx = threshold + 1;
  let bestDy = threshold + 1;
  const candCenterX = nx + candidate.width / 2;
  const candRight = nx + candidate.width;
  const candCenterY = ny + candidate.height / 2;
  const candBottom = ny + candidate.height;

  for (const other of neighbors) {
    const oH = other.height ?? DEFAULT_ITEM_HEIGHT;
    const oCenterX = other.x + other.width / 2;
    const oRight = other.x + other.width;
    const oCenterY = other.y + oH / 2;
    const oBottom = other.y + oH;

    // X alignments: left-left, center-center, right-right
    const xChecks: Array<[number, number, number]> = [
      [Math.abs(other.x - nx), other.x, other.x],
      [Math.abs(oCenterX - candCenterX), oCenterX - candidate.width / 2, oCenterX],
      [Math.abs(oRight - candRight), oRight - candidate.width, oRight]
    ];
    for (const [dist, snapped, guide] of xChecks) {
      if (dist < bestDx) {
        bestDx = dist;
        nx = Math.round(snapped);
        guideX = Math.round(guide);
      }
    }

    // Y alignments: top-top, middle-middle, bottom-bottom
    const yChecks: Array<[number, number, number]> = [
      [Math.abs(other.y - ny), other.y, other.y],
      [Math.abs(oCenterY - candCenterY), oCenterY - candidate.height / 2, oCenterY],
      [Math.abs(oBottom - candBottom), oBottom - candidate.height, oBottom]
    ];
    for (const [dist, snapped, guide] of yChecks) {
      if (dist < bestDy) {
        bestDy = dist;
        ny = Math.round(snapped);
        guideY = Math.round(guide);
      }
    }
  }

  return { x: nx, y: ny, guideX, guideY };
}

export interface BoardSnapshotDiff {
  toCreate: BoardCanvasItem[];
  toDelete: BoardCanvasItem[];
  toUpdate: BoardCanvasItem[];
}

/**
 * Diffs two board item snapshots so Undo / Redo accurately recreates deleted items,
 * removes newly created items, and batch-updates only items that actually changed.
 */
export function diffBoardSnapshots(
  current: readonly BoardCanvasItem[],
  target: readonly BoardCanvasItem[]
): BoardSnapshotDiff {
  const curMap = new Map(current.map((i) => [i.id, i]));
  const tgtMap = new Map(target.map((i) => [i.id, i]));
  const toCreate: BoardCanvasItem[] = [];
  const toDelete: BoardCanvasItem[] = [];
  const toUpdate: BoardCanvasItem[] = [];

  for (const item of target) {
    const existing = curMap.get(item.id);
    if (!existing) {
      toCreate.push(item);
    } else if (
      existing.x !== item.x ||
      existing.y !== item.y ||
      existing.width !== item.width ||
      existing.height !== item.height ||
      existing.zIndex !== item.zIndex ||
      existing.locked !== item.locked ||
      existing.groupId !== item.groupId ||
      existing.parentColumnId !== item.parentColumnId ||
      existing.inUnsorted !== item.inUnsorted
    ) {
      toUpdate.push(item);
    }
  }

  for (const item of current) {
    if (!tgtMap.has(item.id)) {
      toDelete.push(item);
    }
  }

  return { toCreate, toDelete, toUpdate };
}

// ============================================================================
// Smart Arrangement & Composition Engine (Phase 10)
// ============================================================================

export interface ArrangedItemUpdate {
  id: string;
  x: number;
  y: number;
  width?: number;
  height?: number | null;
}

/** Arranges selected items into a single horizontal row sorted left-to-right. */
export function arrangeItemsInRow(items: readonly BoardCanvasItem[], gap = 24): ArrangedItemUpdate[] {
  if (items.length < 2) return [];
  const sorted = [...items].sort((a, b) => a.x - b.x || a.y - b.y);
  const startY = Math.round(sorted.reduce((sum, i) => sum + i.y, 0) / sorted.length);
  let cursorX = sorted[0]!.x;
  return sorted.map((item) => {
    const res = { id: item.id, x: Math.round(cursorX), y: startY };
    cursorX += item.width + gap;
    return res;
  });
}

/** Arranges selected items into a single vertical column sorted top-to-bottom. */
export function arrangeItemsInColumn(items: readonly BoardCanvasItem[], gap = 20): ArrangedItemUpdate[] {
  if (items.length < 2) return [];
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const startX = Math.round(sorted.reduce((sum, i) => sum + i.x, 0) / sorted.length);
  let cursorY = sorted[0]!.y;
  return sorted.map((item) => {
    const h = item.height ?? DEFAULT_ITEM_HEIGHT;
    const res = { id: item.id, x: startX, y: Math.round(cursorY) };
    cursorY += h + gap;
    return res;
  });
}

/** Arranges selected items into a tidy visual grid preserving reading order. */
export function arrangeItemsInGrid(items: readonly BoardCanvasItem[], cols?: number, gap = 24): ArrangedItemUpdate[] {
  if (items.length < 2) return [];
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const numCols = Math.max(2, cols ?? Math.ceil(Math.sqrt(sorted.length)));
  const originX = Math.min(...sorted.map((i) => i.x));
  const originY = Math.min(...sorted.map((i) => i.y));
  const colWidth = Math.max(...sorted.map((i) => i.width)) + gap;
  const rowHeight = Math.max(...sorted.map((i) => i.height ?? DEFAULT_ITEM_HEIGHT)) + gap;
  return sorted.map((item, idx) => {
    const col = idx % numCols;
    const row = Math.floor(idx / numCols);
    return {
      id: item.id,
      x: Math.round(originX + col * colWidth),
      y: Math.round(originY + row * rowHeight)
    };
  });
}

/** Equalises selected items to the median width (and uniform height for sized cards/images). */
export function equaliseItemSizes(items: readonly BoardCanvasItem[]): ArrangedItemUpdate[] {
  if (items.length < 2) return [];
  const widths = [...items.map((i) => i.width)].sort((a, b) => a - b);
  const targetWidth = widths[Math.floor(widths.length / 2)]!;
  const heights = items.map((i) => i.height).filter((h): h is number => typeof h === 'number' && h > 0).sort((a, b) => a - b);
  const targetHeight = heights.length > 0 ? heights[Math.floor(heights.length / 2)]! : null;
  return items.map((item) => ({
    id: item.id,
    x: item.x,
    y: item.y,
    width: targetWidth,
    ...(targetHeight !== null && item.height !== null ? { height: targetHeight } : {})
  }));
}

/** Gently pushes overlapping selected items apart without scrambling their relative order. */
export function removeItemOverlaps(items: readonly BoardCanvasItem[], gap = 20): ArrangedItemUpdate[] {
  if (items.length < 2) return [];
  const boxes = [...items]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((i) => ({ id: i.id, x: i.x, y: i.y, w: i.width, h: i.height ?? DEFAULT_ITEM_HEIGHT }));

  for (let pass = 0; pass < 6; pass += 1) {
    let moved = false;
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const overlapX = Math.min(a.x + a.w + gap, b.x + b.w + gap) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.y + a.h + gap, b.y + b.h + gap) - Math.max(a.y, b.y);
        if (overlapX > 0 && overlapY > 0) {
          moved = true;
          if (overlapX <= overlapY) {
            b.x = Math.round(a.x + a.w + gap);
          } else {
            b.y = Math.round(a.y + a.h + gap);
          }
        }
      }
    }
    if (!moved) break;
  }

  return boxes.map((b) => ({ id: b.id, x: b.x, y: b.y }));
}

/** PureRef-inspired: normalises widths of selected items to the median width while preserving aspect ratio. */
export function normalizeItemWidths(items: readonly BoardCanvasItem[]): ArrangedItemUpdate[] {
  if (items.length < 2) return [];
  const widths = [...items.map((i) => i.width)].sort((a, b) => a - b);
  const targetW = widths[Math.floor(widths.length / 2)]!;
  return items.map((item) => {
    const ratio = item.width > 0 ? targetW / item.width : 1;
    const nextH = item.height != null ? Math.max(80, Math.round(item.height * ratio)) : item.height;
    return { id: item.id, x: item.x, y: item.y, width: targetW, height: nextH };
  });
}

/** PureRef-inspired: normalises heights of selected items to the median height while preserving aspect ratio. */
export function normalizeItemHeights(items: readonly BoardCanvasItem[]): ArrangedItemUpdate[] {
  if (items.length < 2) return [];
  const heights = [...items.map((i) => i.height ?? DEFAULT_ITEM_HEIGHT)].sort((a, b) => a - b);
  const targetH = heights[Math.floor(heights.length / 2)]!;
  return items.map((item) => {
    const curH = item.height ?? DEFAULT_ITEM_HEIGHT;
    const ratio = curH > 0 ? targetH / curH : 1;
    const nextW = Math.max(120, Math.round(item.width * ratio));
    return { id: item.id, x: item.x, y: item.y, width: nextW, height: targetH };
  });
}
