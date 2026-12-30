/**
 * Creative Work OS — Visual Boards Domain Model, Safe Formula Engine, Geometry, Export & Templates
 * Supersedes Phase 16 stacked/grid/reference-only limitations with full Milanote-style freeform boards.
 */

export const BOARD_CANVAS_ITEM_KINDS = [
  'note',
  'sticky_note',
  'text',
  'link',
  'todo_list',
  'nested_board',
  'board_shortcut',
  'column',
  'image',
  'file_ref',
  'folder_ref',
  'shape',
  'drawing',
  'swatch',
  'table',
  'document',
  'video',
  'audio',
  'map',
  'comment_pin',
  'cwos_record',
  'divider',
  'material_card',
  'furniture_card'
] as const;

export type BoardCanvasItemKind = (typeof BOARD_CANVAS_ITEM_KINDS)[number];

export type BoardBackgroundStyle = 'dots' | 'grid' | 'plain';
export type BoardShareAccessLevel = 'view' | 'comment' | 'edit';
export type ConnectorCurveType = 'straight' | 'curved' | 'elbow';
export type ConnectorLineStyle = 'solid' | 'dashed' | 'dotted';
export type ConnectorHeadStyle = 'none' | 'arrow' | 'dot';

export interface DrawingStroke {
  id: string;
  tool: 'pen' | 'marker' | 'eraser';
  color: string;
  width: number;
  opacity: number;
  points: Array<{ x: number; y: number }>;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  linkedTaskId?: string | null;
}

export interface TableCardPayload {
  title?: string;
  headers: string[];
  rows: string[][];
}

/** The Progress of the file, or the status of the Task, that a card stands for. It is read from the record each time. */
export interface BoardRecordProgress {
  value: string | null;
  /** What this person may choose now. Empty when they may only look. */
  options: string[];
  rowRevision: number;
  fieldRevisions: Record<string, number>;
}

export interface BoardCanvasItem {
  id: string;
  boardId: string;
  kind: BoardCanvasItemKind;
  x: number;
  y: number;
  width: number;
  height: number | null;
  zIndex: number;
  rotation: number;
  locked: boolean;
  groupId: string | null;
  parentColumnId: string | null;
  columnSortOrder: number;
  inUnsorted: boolean;
  syncedNoteGroupId: string | null;
  linkedBoardId: string | null;
  sourceTargetKind: string | null;
  sourceTargetId: string | null;
  sourceProjectId: string | null;
  sourceStatus?: 'active' | 'unavailable';
  recordProgress?: BoardRecordProgress;
  payload: Record<string, unknown>;
  rowRevision: number;
  updatedAt: string;
}

export interface BoardConnectorItem {
  id: string;
  boardId: string;
  sourceItemId: string | null;
  targetItemId: string | null;
  sourceAnchor: string;
  targetAnchor: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  curveType: ConnectorCurveType;
  strokeColor: string;
  strokeWidth: number;
  lineStyle: ConnectorLineStyle;
  startHead: ConnectorHeadStyle;
  endHead: ConnectorHeadStyle;
  label: string;
}

export interface BoardShareItem {
  id: string;
  boardId: string;
  accountId: string;
  email: string;
  displayName: string;
  accessLevel: BoardShareAccessLevel;
  createdAt: string;
}

export interface BoardCommentItem {
  id: string;
  boardId: string;
  itemId: string | null;
  parentCommentId: string | null;
  authorAccountId: string;
  authorName: string;
  body: string;
  reactions: Record<string, string[]>;
  resolved: boolean;
  createdAt: string;
}

export interface BoardBreadcrumbItem {
  id: string;
  name: string;
}

export interface VisualBoardMeta {
  id: string;
  name: string;
  description: string;
  parentBoardId: string | null;
  projectId: string | null;
  icon: string;
  coverColor: string;
  backgroundStyle: BoardBackgroundStyle;
  sharingMode: 'private' | 'shared';
  accessLevel: 'owner' | BoardShareAccessLevel;
  /** In the list: whose Board this is, when it is somebody else's. */
  sharedBy?: string | null;
  sortOrder: number;
  rowRevision: number;
  lifecycle: 'active' | 'trashed';
  updatedAt: string;
  itemCount?: number;
  /** Where the first items are, for a small picture. Records, files and Boards are plain boxes, because not everyone may open them. */
  preview?: Array<{ kind: BoardCanvasItemKind; x: number; y: number; width: number; height: number; color: string | null }>;
}

export interface VisualBoardWorkspacePayload {
  board: VisualBoardMeta;
  breadcrumbs: BoardBreadcrumbItem[];
  items: BoardCanvasItem[];
  connectors: BoardConnectorItem[];
  shares: BoardShareItem[];
  comments: BoardCommentItem[];
}

export interface BoardTemplateBlueprintItem {
  key?: string;
  kind: BoardCanvasItemKind;
  x: number;
  y: number;
  width: number;
  height?: number | null;
  parentColumnKey?: string;
  payload: Record<string, unknown>;
}

export interface BoardTemplateBlueprintConnector {
  sourceKey: string;
  targetKey: string;
  label?: string;
  strokeColor?: string;
  curveType?: ConnectorCurveType;
}

export interface BoardTemplateDefinition {
  id: string;
  name: string;
  category: string;
  description: string;
  icon: string;
  isCustom?: boolean;
  items: BoardTemplateBlueprintItem[];
  connectors?: BoardTemplateBlueprintConnector[];
}

// ===== Safe Table Formula Evaluator (zero eval / zero Function) =====

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function parseCellRef(ref: string): { row: number; col: number } | null {
  const m = /^([A-Z]+)([1-9][0-9]*)$/.exec(ref.trim().toUpperCase());
  if (!m) return null;
  return { col: colLettersToIndex(m[1]!), row: Number(m[2]!) - 1 };
}

function tokenizeMath(expr: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if ('+-*/()'.includes(ch)) {
      tokens.push(ch);
      i += 1;
      continue;
    }
    const numMatch = /^[0-9]+(?:\.[0-9]+)?/.exec(expr.slice(i));
    if (numMatch) {
      tokens.push(numMatch[0]!);
      i += numMatch[0]!.length;
      continue;
    }
    throw new Error('Invalid token');
  }
  return tokens;
}

function evaluateSafeArithmetic(expr: string): number {
  const tokens = tokenizeMath(expr);
  let pos = 0;

  const parseExpression = (): number => {
    let left = parseTerm();
    while (tokens[pos] === '+' || tokens[pos] === '-') {
      const op = tokens[pos++]!;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parseFactor();
    while (tokens[pos] === '*' || tokens[pos] === '/') {
      const op = tokens[pos++]!;
      const right = parseFactor();
      if (op === '/' && right === 0) throw new Error('#DIV/0!');
      left = op === '*' ? left * right : left / right;
    }
    return left;
  };

  const parseFactor = (): number => {
    if (tokens[pos] === '-') {
      pos += 1;
      return -parseFactor();
    }
    if (tokens[pos] === '+') {
      pos += 1;
      return parseFactor();
    }
    if (tokens[pos] === '(') {
      pos += 1;
      const val = parseExpression();
      if (tokens[pos] !== ')') throw new Error('#ERROR');
      pos += 1;
      return val;
    }
    const raw = tokens[pos++];
    if (raw === undefined) throw new Error('#ERROR');
    const n = Number(raw);
    if (!Number.isFinite(n)) throw new Error('#ERROR');
    return n;
  };

  const result = parseExpression();
  if (pos !== tokens.length) throw new Error('#ERROR');
  return result;
}

export function evaluateBoardTableFormula(
  rawValue: string,
  rows: readonly (readonly string[])[],
  visited: Set<string> = new Set()
): string {
  const trimmed = rawValue.trim();
  if (!trimmed.startsWith('=')) return rawValue;
  const formula = trimmed.slice(1).trim();
  if (!formula) return '';

  const getNumericCell = (row: number, col: number): number => {
    const key = `${row}:${col}`;
    if (visited.has(key)) throw new Error('#CYCLE!');
    const cell = rows[row]?.[col];
    if (cell === undefined) return 0;
    const nextVisited = new Set(visited);
    nextVisited.add(key);
    const resolved = cell.trim().startsWith('=')
      ? evaluateBoardTableFormula(cell, rows, nextVisited)
      : cell;
    if (resolved.startsWith('#')) throw new Error(resolved);
    const cleaned = resolved.replace(/[$,€£%\s,]/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  };

  const expandRangeValues = (argList: string): number[] => {
    const vals: number[] = [];
    for (const part of argList.split(',')) {
      const p = part.trim();
      if (!p) continue;
      if (p.includes(':')) {
        const [startRaw, endRaw] = p.split(':');
        const start = parseCellRef(startRaw ?? '');
        const end = parseCellRef(endRaw ?? '');
        if (!start || !end) throw new Error('#REF!');
        const rMin = Math.min(start.row, end.row);
        const rMax = Math.max(start.row, end.row);
        const cMin = Math.min(start.col, end.col);
        const cMax = Math.max(start.col, end.col);
        for (let r = rMin; r <= rMax; r += 1) {
          for (let c = cMin; c <= cMax; c += 1) {
            vals.push(getNumericCell(r, c));
          }
        }
      } else {
        const ref = parseCellRef(p);
        if (ref) {
          vals.push(getNumericCell(ref.row, ref.col));
        } else {
          const n = Number(p);
          if (!Number.isFinite(n)) throw new Error('#VALUE!');
          vals.push(n);
        }
      }
    }
    return vals;
  };

  try {
    // 1. Resolve aggregate functions SUM, AVG/AVERAGE, MIN, MAX, COUNT
    let resolvedExpr = formula.replace(
      /\b(SUM|AVG|AVERAGE|MIN|MAX|COUNT)\s*\(([^()]*)\)/gi,
      (_m, fnName: string, args: string) => {
        const nums = expandRangeValues(args);
        const fn = fnName.toUpperCase();
        if (fn === 'SUM') return String(nums.reduce((a, b) => a + b, 0));
        if (fn === 'AVG' || fn === 'AVERAGE') {
          return String(nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0);
        }
        if (fn === 'MIN') return String(nums.length ? Math.min(...nums) : 0);
        if (fn === 'MAX') return String(nums.length ? Math.max(...nums) : 0);
        if (fn === 'COUNT') return String(nums.length);
        return '0';
      }
    );

    // 2. Replace standalone cell refs like A1, B2
    resolvedExpr = resolvedExpr.replace(/\b([A-Z]+[1-9][0-9]*)\b/gi, (tok) => {
      const ref = parseCellRef(tok);
      if (!ref) return tok;
      return String(getNumericCell(ref.row, ref.col));
    });

    const numeric = evaluateSafeArithmetic(resolvedExpr);
    return Number.isInteger(numeric) ? String(numeric) : Number(numeric.toFixed(2)).toString();
  } catch (err) {
    const msg = err instanceof Error ? err.message : '#ERROR';
    return msg.startsWith('#') ? msg : '#ERROR';
  }
}

// ===== Colour Swatch Utilities =====

export function normalizeHexColor(input: string): string {
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((c) => c + c)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return '#182137';
}

export function hexToRgbString(hex: string): string {
  const norm = normalizeHexColor(hex).slice(1);
  const r = parseInt(norm.slice(0, 2), 16);
  const g = parseInt(norm.slice(2, 4), 16);
  const b = parseInt(norm.slice(4, 6), 16);
  return `rgb(${r}, ${g}, ${b})`;
}

/** Naive sRGB-to-CMYK conversion (assumed sRGB profile; not ICC print-calibrated). */
export function hexToCmykString(hex: string): string {
  const norm = normalizeHexColor(hex).slice(1);
  const r = parseInt(norm.slice(0, 2), 16) / 255;
  const g = parseInt(norm.slice(2, 4), 16) / 255;
  const b = parseInt(norm.slice(4, 6), 16) / 255;
  const k = 1 - Math.max(r, g, b);
  if (k >= 0.999) return 'cmyk(0%, 0%, 0%, 100%)';
  const c = Math.round(((1 - r - k) / (1 - k)) * 100);
  const m = Math.round(((1 - g - k) / (1 - k)) * 100);
  const y = Math.round(((1 - b - k) / (1 - k)) * 100);
  return `cmyk(${c}%, ${m}%, ${y}%, ${Math.round(k * 100)}%)`;
}

export function exportBoardCutSheetCsv(boardName: string, items: readonly BoardCanvasItem[]): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['Board', 'Kind', 'Name', 'Supplier / Brand', 'Reference / Dimensions / Hex', 'Source URL', 'Notes'].map(esc).join(',');
  const rows = items.map((item) => {
    const p = item.payload ?? {};
    return [
      boardName,
      item.kind,
      p.name || p.caption || item.kind,
      p.manufacturer || p.brand || 'Missing',
      p.productRef || p.dimensions || p.hex || 'Missing',
      p.sourceUrl || 'Not recorded',
      p.notes || p.description || ''
    ].map(esc).join(',');
  });
  return [header, ...rows].join('\r\n');
}

// ===== Nested Board Cycle Guard =====

export function wouldCreateBoardCycle(
  boardId: string,
  proposedParentBoardId: string | null,
  parentLookup: ReadonlyMap<string, string | null>
): boolean {
  if (!proposedParentBoardId) return false;
  if (proposedParentBoardId === boardId) return true;
  let cursor: string | null | undefined = proposedParentBoardId;
  const seen = new Set<string>([boardId]);
  while (cursor) {
    if (seen.has(cursor)) return true;
    seen.add(cursor);
    cursor = parentLookup.get(cursor) ?? null;
  }
  return false;
}

// ===== Canvas Alignment, Distribution & Snap Guides =====

export interface CanvasRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function computeAlignedPositions(
  rects: readonly CanvasRect[],
  alignment: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'
): Array<{ id: string; x: number; y: number }> {
  if (rects.length < 2) return rects.map((r) => ({ id: r.id, x: r.x, y: r.y }));
  const minX = Math.min(...rects.map((r) => r.x));
  const maxX = Math.max(...rects.map((r) => r.x + r.width));
  const midX = (minX + maxX) / 2;
  const minY = Math.min(...rects.map((r) => r.y));
  const maxY = Math.max(...rects.map((r) => r.y + r.height));
  const midY = (minY + maxY) / 2;

  return rects.map((r) => {
    switch (alignment) {
      case 'left':
        return { id: r.id, x: minX, y: r.y };
      case 'center':
        return { id: r.id, x: Math.round(midX - r.width / 2), y: r.y };
      case 'right':
        return { id: r.id, x: Math.round(maxX - r.width), y: r.y };
      case 'top':
        return { id: r.id, x: r.x, y: minY };
      case 'middle':
        return { id: r.id, x: r.x, y: Math.round(midY - r.height / 2) };
      case 'bottom':
        return { id: r.id, x: r.x, y: Math.round(maxY - r.height) };
    }
  });
}

export function computeDistributedPositions(
  rects: readonly CanvasRect[],
  axis: 'horizontal' | 'vertical'
): Array<{ id: string; x: number; y: number }> {
  if (rects.length < 3) return rects.map((r) => ({ id: r.id, x: r.x, y: r.y }));
  const sorted = [...rects].sort((a, b) => (axis === 'horizontal' ? a.x - b.x : a.y - b.y));
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  if (axis === 'horizontal') {
    const totalW = sorted.reduce((acc, r) => acc + r.width, 0);
    const span = last.x + last.width - first.x;
    const gap = (span - totalW) / (sorted.length - 1);
    let cursor = first.x;
    return sorted.map((r) => {
      const out = { id: r.id, x: Math.round(cursor), y: r.y };
      cursor += r.width + gap;
      return out;
    });
  }
  const totalH = sorted.reduce((acc, r) => acc + r.height, 0);
  const span = last.y + last.height - first.y;
  const gap = (span - totalH) / (sorted.length - 1);
  let cursor = first.y;
  return sorted.map((r) => {
    const out = { id: r.id, x: r.x, y: Math.round(cursor) };
    cursor += r.height + gap;
    return out;
  });
}

// ===== Permission-Safe Text / Markdown / Word-HTML Exporters =====

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function exportBoardToMarkdown(workspace: VisualBoardWorkspacePayload): string {
  const lines: string[] = [`# ${workspace.board.name}`];
  if (workspace.board.description) lines.push('', workspace.board.description);

  const visibleItems = workspace.items
    .filter((i) => !i.inUnsorted)
    .sort((a, b) => a.y - b.y || a.x - b.x);

  for (const item of visibleItems) {
    if (item.sourceStatus === 'unavailable') {
      lines.push('', '- _Unavailable source reference (redacted)_');
      continue;
    }
    const p = item.payload;
    if (item.kind === 'column') {
      lines.push('', `## ${String(p.title ?? 'Column')}`);
    } else if (item.kind === 'note' || item.kind === 'sticky_note' || item.kind === 'text' || item.kind === 'document') {
      const title = p.title ? `### ${String(p.title)}\n` : '';
      const body = stripHtmlTags(String(p.content ?? p.text ?? ''));
      lines.push('', `${title}${body}`);
    } else if (item.kind === 'todo_list') {
      const title = p.title ? `### ${String(p.title)}` : '### To-do List';
      lines.push('', title);
      const list = Array.isArray(p.items) ? (p.items as ChecklistItem[]) : [];
      for (const t of list) {
        lines.push(`- [${t.done ? 'x' : ' '}] ${t.text}`);
      }
    } else if (item.kind === 'table') {
      const headers = Array.isArray(p.headers) ? (p.headers as string[]) : [];
      const rows = Array.isArray(p.rows) ? (p.rows as string[][]) : [];
      if (headers.length > 0) {
        lines.push('', `| ${headers.join(' | ')} |`, `| ${headers.map(() => '---').join(' | ')} |`);
        for (const r of rows) {
          const vals = headers.map((_, ci) => evaluateBoardTableFormula(r[ci] ?? '', rows));
          lines.push(`| ${vals.join(' | ')} |`);
        }
      }
    } else if (item.kind === 'swatch') {
      const hex = normalizeHexColor(String(p.hex ?? '#182137'));
      lines.push('', `- **Colour Swatch**: ${String(p.name ?? hex)} (${hex} / ${hexToRgbString(hex)})`);
    } else if (item.kind === 'link') {
      lines.push('', `- [${String(p.title ?? p.url ?? 'Link')}](${String(p.url ?? '')})`);
    } else if (item.kind === 'file_ref' || item.kind === 'folder_ref' || item.kind === 'cwos_record') {
      lines.push('', `- **${item.kind}**: ${String(p.label ?? p.fileName ?? 'Reference')}`);
    } else if (item.kind === 'nested_board' || item.kind === 'board_shortcut') {
      lines.push('', `- **Board**: ${String(p.title ?? 'Nested Board')}`);
    }
  }
  return lines.join('\n').trim() + '\n';
}

export function exportBoardToPlainText(workspace: VisualBoardWorkspacePayload): string {
  return exportBoardToMarkdown(workspace)
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\[(.*?)\]\((.*?)\)/g, '$1 ($2)');
}

export function exportBoardToWordHtml(workspace: VisualBoardWorkspacePayload): string {
  const esc = (s: string) =>
    s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  const md = exportBoardToMarkdown(workspace);
  const bodyHtml = md
    .split('\n')
    .map((line) => {
      if (line.startsWith('# ')) return `<h1>${esc(line.slice(2))}</h1>`;
      if (line.startsWith('## ')) return `<h2>${esc(line.slice(3))}</h2>`;
      if (line.startsWith('### ')) return `<h3>${esc(line.slice(4))}</h3>`;
      if (line.startsWith('- ')) return `<p>&bull; ${esc(line.slice(2))}</p>`;
      return line ? `<p>${esc(line)}</p>` : '';
    })
    .join('\n');
  return `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(workspace.board.name)}</title><style>body{font-family:Segoe UI,Arial,sans-serif;color:#182137;line-height:1.5;max-width:780px;margin:24px auto}</style></head><body>${bodyHtml}</body></html>`;
}

// ===== 12 Built-In Reusable Architecture & Studio Board Templates =====

export const BUILT_IN_BOARD_TEMPLATES: readonly BoardTemplateDefinition[] = [
  {
    id: 'tpl-arch-concept',
    name: 'Architectural Concept Development',
    category: 'Architecture',
    description: 'Massing studies, site constraints, material swatches, and concept narrative.',
    icon: 'architecture',
    items: [
      { key: 'col-brief', kind: 'column', x: 60, y: 60, width: 290, payload: { title: 'Design Concept & Brief', color: '#F3F2FC', collapsed: false } },
      { kind: 'note', x: 0, y: 0, width: 266, parentColumnKey: 'col-brief', payload: { title: 'Core Concept Thesis', content: 'Define spatial sequence, daylight orientation, and structural rhythm.' } },
      { kind: 'todo_list', x: 0, y: 0, width: 266, parentColumnKey: 'col-brief', payload: { title: 'Concept Deliverables', items: [{ id: '1', text: 'Massing diagrams (3 options)', done: false }, { id: '2', text: 'Solar & wind path sketch', done: false }, { id: '3', text: 'Client sign-off deck', done: false }] } },
      { key: 'col-palette', kind: 'column', x: 400, y: 60, width: 290, payload: { title: 'Materiality & Precedents', color: '#EDF8F2', collapsed: false } },
      { kind: 'swatch', x: 0, y: 0, width: 266, parentColumnKey: 'col-palette', payload: { hex: '#D8CFC4', name: 'Board-Formed Travertine', description: 'Primary facade stone' } },
      { kind: 'swatch', x: 0, y: 0, width: 266, parentColumnKey: 'col-palette', payload: { hex: '#2F3A3F', name: 'Anodised Bronze Mullion', description: 'Window frames & reveals' } },
      { key: 'sticky-1', kind: 'sticky_note', x: 740, y: 80, width: 230, payload: { text: 'Verify coastal setback height limit before DD freeze.', color: '#FFF4C4' } }
    ],
    connectors: [{ sourceKey: 'col-brief', targetKey: 'col-palette', label: 'informs', strokeColor: '#5046C8', curveType: 'curved' }]
  },
  {
    id: 'tpl-interior-moodboard',
    name: 'Interior Design Moodboard',
    category: 'Interiors',
    description: 'Curated colour palette, lighting direction, tactile finishes, and room notes.',
    icon: 'palette',
    items: [
      { key: 'sw1', kind: 'swatch', x: 60, y: 60, width: 200, payload: { hex: '#EAE3D9', name: 'Limewash Plaster', description: 'Walls & ceilings' } },
      { key: 'sw2', kind: 'swatch', x: 290, y: 60, width: 200, payload: { hex: '#8C6D53', name: 'Smoked European Oak', description: 'Joinery & flooring' } },
      { key: 'sw3', kind: 'swatch', x: 520, y: 60, width: 200, payload: { hex: '#3D5245', name: 'Muted Sage Linen', description: 'Upholstery accent' } },
      { kind: 'note', x: 60, y: 260, width: 320, payload: { title: 'Atmosphere & Lighting', content: 'Warm 2700K indirect coves balanced with diffused northern daylight.' } },
      { kind: 'sticky_note', x: 420, y: 260, width: 240, payload: { text: 'Request fabric samples from supplier by Thursday.', color: '#FCE8F3' } }
    ]
  },
  {
    id: 'tpl-materials-finishes',
    name: 'Materials & Finishes',
    category: 'Interiors',
    description: 'Curated material cards, furniture specs, colour swatches, and finish notes.',
    icon: 'swatch',
    items: [
      { key: 'mat-1', kind: 'material_card', x: 60, y: 60, width: 280, payload: { name: 'Honed Travertine', manufacturer: 'Carrara Stone Works', productRef: 'TRV-402 Matte', notes: 'Primary lobby floor & hearth surround.' } },
      { key: 'mat-2', kind: 'material_card', x: 370, y: 60, width: 280, payload: { name: 'Brushed White Oak', manufacturer: 'Nordic Timber Mill', productRef: 'OAK-118 Natural Oil', notes: 'Millwork, acoustic wall slats & joinery.' } },
      { key: 'furn-1', kind: 'furniture_card', x: 680, y: 60, width: 280, payload: { name: 'Low Lounge Armchair', brand: 'Atelier Forma', dimensions: '780 × 820 × 710 mm', notes: 'Upholstered in warm oatmeal bouclé.' } },
      { kind: 'swatch', x: 60, y: 360, width: 200, payload: { hex: '#DFD7CC', name: 'Warm Travertine', description: 'Base neutral' } },
      { kind: 'swatch', x: 290, y: 360, width: 200, payload: { hex: '#A58463', name: 'Natural White Oak', description: 'Timber warmth' } },
      { kind: 'swatch', x: 520, y: 360, width: 200, payload: { hex: '#2B353B', name: 'Darkened Steel', description: 'Hardware accent' } }
    ]
  },
  {
    id: 'tpl-concept-options',
    name: 'Concept Options',
    category: 'Architecture',
    description: 'Compare Option A, Option B, and decision criteria side by side.',
    icon: 'architecture',
    items: [
      { key: 'opt-a', kind: 'column', x: 60, y: 60, width: 320, payload: { title: 'Option A — Courtyard Pavilion', color: '#F3F2FC', collapsed: false } },
      { kind: 'note', x: 0, y: 0, width: 296, parentColumnKey: 'opt-a', payload: { title: 'Spatial Strategy', content: 'Single-level timber pavilion wrapped around a sheltered planted courtyard.' } },
      { key: 'opt-b', kind: 'column', x: 420, y: 60, width: 320, payload: { title: 'Option B — Stepped Terrace', color: '#EDF8F2', collapsed: false } },
      { kind: 'note', x: 0, y: 0, width: 296, parentColumnKey: 'opt-b', payload: { title: 'Spatial Strategy', content: 'Split-level stone plinth maximizing coastal views and natural cross-ventilation.' } },
      { key: 'opt-crit', kind: 'todo_list', x: 780, y: 60, width: 320, payload: { title: 'Evaluation Criteria', items: [{ id: '1', text: 'Daylight & shading performance', done: false }, { id: '2', text: 'Structural span efficiency', done: false }, { id: '3', text: 'Client budget alignment', done: false }] } }
    ],
    connectors: [{ sourceKey: 'opt-a', targetKey: 'opt-b', label: 'compare', strokeColor: '#5046C8', curveType: 'curved' }]
  },
  {
    id: 'tpl-design-review',
    name: 'Design Review',
    category: 'Strategy',
    description: 'Structured critique columns for Approved, Needs Revision, and Action Items.',
    icon: 'document',
    items: [
      { key: 'rev-ok', kind: 'column', x: 60, y: 60, width: 320, payload: { title: 'Approved Direction', color: '#EDF8F2', collapsed: false } },
      { kind: 'note', x: 0, y: 0, width: 296, parentColumnKey: 'rev-ok', payload: { title: 'Signed Off', content: 'Entry sequence, lobby stone palette, and south elevation proportions.' } },
      { key: 'rev-fix', kind: 'column', x: 420, y: 60, width: 320, payload: { title: 'Needs Refinement', color: '#FFF4C4', collapsed: false } },
      { kind: 'sticky_note', x: 0, y: 0, width: 296, parentColumnKey: 'rev-fix', payload: { text: 'Revisit staircase handrail detail for cleaner shadow reveal.', color: '#FFF4C4' } },
      { kind: 'todo_list', x: 780, y: 60, width: 320, payload: { title: 'Review Follow-ups', items: [{ id: '1', text: 'Update facade render with bronze mullions', done: false }, { id: '2', text: 'Confirm acoustic panel spec', done: false }] } }
    ]
  },
  {
    id: 'tpl-client-presentation',
    name: 'Client Presentation',
    category: 'Strategy',
    description: 'Ordered presentation frames ready for full-screen walkthrough.',
    icon: 'palette',
    items: [
      { key: 'fr-1', kind: 'column', x: 60, y: 60, width: 340, payload: { title: '01 — Project Vision', color: '#F7F8FA', collapsed: false } },
      { kind: 'note', x: 0, y: 0, width: 316, parentColumnKey: 'fr-1', payload: { title: 'Design Narrative', content: 'Calm natural materials, generous daylight, and timeless studio craftsmanship.' } },
      { key: 'fr-2', kind: 'column', x: 440, y: 60, width: 340, payload: { title: '02 — Key Materials', color: '#F7F8FA', collapsed: false } },
      { kind: 'material_card', x: 0, y: 0, width: 316, parentColumnKey: 'fr-2', payload: { name: 'Limewash Plaster', manufacturer: 'Mineral Finishes Co.', productRef: 'LM-04 Bone', notes: 'Soft matte texture across primary living walls.' } },
      { key: 'fr-3', kind: 'column', x: 820, y: 60, width: 340, payload: { title: '03 — Next Steps', color: '#F7F8FA', collapsed: false } },
      { kind: 'todo_list', x: 0, y: 0, width: 316, parentColumnKey: 'fr-3', payload: { title: 'Client Approvals', items: [{ id: '1', text: 'Sign off material palette', done: false }, { id: '2', text: 'Approve schematic layout', done: false }] } }
    ]
  },
  {
    id: 'tpl-material-palette',
    name: 'Material Palette',
    category: 'Interiors',
    description: 'Finish schedule table paired with colour swatches and specification notes.',
    icon: 'swatch',
    items: [
      { kind: 'swatch', x: 60, y: 60, width: 210, payload: { hex: '#C7BFB3', name: 'Honed Limestone', description: 'Foyer flooring' } },
      { kind: 'swatch', x: 300, y: 60, width: 210, payload: { hex: '#5A4636', name: 'Oiled Walnut', description: 'Acoustic battens' } },
      { kind: 'table', x: 60, y: 260, width: 520, payload: { title: 'Finish Schedule & Cost Estimate', headers: ['Code', 'Material', 'Area (m2)', 'Rate', 'Subtotal'], rows: [['FL-01', 'Honed Limestone', '120', '145', '=C1*D1'], ['WL-02', 'Oiled Walnut', '85', '210', '=C2*D2'], ['TOTAL', '', '', '', '=SUM(E1:E2)']] } }
    ]
  },
  {
    id: 'tpl-precedent-study',
    name: 'Precedent Study',
    category: 'Architecture',
    description: 'Reference links, structural takeaways, and comparative matrix.',
    icon: 'book',
    items: [
      { kind: 'note', x: 60, y: 60, width: 320, payload: { title: 'Precedent Analysis', content: 'Capture circulation logic, facade proportion, and tectonic detailing.' } },
      { kind: 'link', x: 420, y: 60, width: 280, payload: { url: 'https://www.archdaily.com/', title: 'Reference Precedent Archive', description: 'Curated architectural case studies' } },
      { kind: 'table', x: 60, y: 260, width: 540, payload: { title: 'Precedent Comparison', headers: ['Project', 'Span (m)', 'Primary Structure', 'Key Takeaway'], rows: [['Precedent A', '18', 'Glulam + Steel', 'Clean acoustic soffit'], ['Precedent B', '24', 'Post-tensioned', 'Cantilevered corner']] } }
    ]
  },
  {
    id: 'tpl-site-analysis',
    name: 'Site Analysis',
    category: 'Architecture',
    description: 'Map location pin, environmental notes, zoning checklist, and constraints.',
    icon: 'map',
    items: [
      { kind: 'map', x: 60, y: 60, width: 340, payload: { title: 'Project Site Coordinates', address: 'Harbor Waterfront Parcel 4B', lat: 37.7955, lng: -122.3937 } },
      { kind: 'todo_list', x: 440, y: 60, width: 280, payload: { title: 'Site Due Diligence', items: [{ id: '1', text: 'Topographic survey imported', done: false }, { id: '2', text: 'Prevailing wind & sun path', done: false }, { id: '3', text: 'Utility & drainage tie-ins', done: false }] } },
      { kind: 'sticky_note', x: 440, y: 290, width: 260, payload: { text: 'Acoustic buffer needed along west arterial road.', color: '#FFE8D6' } }
    ]
  },
  {
    id: 'tpl-space-planning',
    name: 'Space Planning',
    category: 'Architecture',
    description: 'Room area program with live SUM formula and adjacency bubbles.',
    icon: 'grid',
    items: [
      { key: 'tbl-area', kind: 'table', x: 60, y: 60, width: 460, payload: { title: 'Area Program (m2)', headers: ['Zone', 'Target Area', 'Allocated', 'Delta'], rows: [['Public Lobby', '140', '150', '=C1-B1'], ['Studio Floor', '420', '410', '=C2-B2'], ['Total', '=SUM(B1:B2)', '=SUM(C1:C2)', '=C3-B3']] } },
      { key: 'sh-pub', kind: 'shape', x: 580, y: 80, width: 170, height: 100, payload: { shapeType: 'rounded_rect', label: 'Public Zone', fillColor: '#EDF8F2', strokeColor: '#226C53' } },
      { key: 'sh-priv', kind: 'shape', x: 580, y: 250, width: 170, height: 100, payload: { shapeType: 'rounded_rect', label: 'Private Studio', fillColor: '#F3F2FC', strokeColor: '#5046C8' } }
    ],
    connectors: [{ sourceKey: 'sh-pub', targetKey: 'sh-priv', label: 'controlled entry', strokeColor: '#182137', curveType: 'straight' }]
  },
  {
    id: 'tpl-design-brief',
    name: 'Design Brief',
    category: 'Strategy',
    description: 'Client objectives, budget constraints, milestones, and open questions.',
    icon: 'document',
    items: [
      { kind: 'document', x: 60, y: 60, width: 380, payload: { title: 'Client Design Brief', content: 'Project Vision:\nCreate a daylight-rich studio that balances calm material permanence with flexible team collaboration.\n\nSuccess Criteria:\n- Net-zero operational energy\n- Acoustic privacy for review rooms' } },
      { kind: 'sticky_note', x: 480, y: 60, width: 240, payload: { text: 'Confirm target handover quarter with client PM.', color: '#FFF4C4' } }
    ]
  },
  {
    id: 'tpl-project-research',
    name: 'Project Research',
    category: 'Strategy',
    description: 'Columns for Findings, Open Questions, and Reference Links.',
    icon: 'search',
    items: [
      { key: 'c1', kind: 'column', x: 60, y: 60, width: 280, payload: { title: 'Key Findings', color: '#F7F8FA', collapsed: false } },
      { kind: 'note', x: 0, y: 0, width: 256, parentColumnKey: 'c1', payload: { title: 'User Interviews', content: 'Synthesize core insights and recurring friction points.' } },
      { key: 'c2', kind: 'column', x: 380, y: 60, width: 280, payload: { title: 'Open Questions', color: '#FFF1E7', collapsed: false } },
      { kind: 'sticky_note', x: 0, y: 0, width: 256, parentColumnKey: 'c2', payload: { text: 'Validate local fire-rating requirement for timber stairs.', color: '#FFF4C4' } }
    ]
  },
  {
    id: 'tpl-meeting-prep',
    name: 'Meeting Preparation',
    category: 'Collaboration',
    description: 'Review agenda, visual pin-up sequence, and follow-up checklist.',
    icon: 'calendar',
    items: [
      { kind: 'note', x: 60, y: 60, width: 300, payload: { title: 'Review Objectives', content: '1. Sign off schematic floor plans\n2. Confirm exterior cladding palette\n3. Align on consultant schedule' } },
      { kind: 'todo_list', x: 400, y: 60, width: 280, payload: { title: 'Pre-Meeting Checklist', items: [{ id: '1', text: 'Pin latest DWG drawings', done: false }, { id: '2', text: 'Print A1 presentation plots', done: false }] } }
    ]
  },
  {
    id: 'tpl-presentation-plan',
    name: 'Presentation Planning',
    category: 'Collaboration',
    description: 'Three-act storyboard columns for client design reviews.',
    icon: 'presentation',
    items: [
      { key: 'a1', kind: 'column', x: 60, y: 60, width: 250, payload: { title: '01 · Context & Site', color: '#F7F8FA', collapsed: false } },
      { key: 'a2', kind: 'column', x: 340, y: 60, width: 250, payload: { title: '02 · Spatial Concept', color: '#F3F2FC', collapsed: false } },
      { key: 'a3', kind: 'column', x: 620, y: 60, width: 250, payload: { title: '03 · Materiality & Next Steps', color: '#EDF8F2', collapsed: false } }
    ],
    connectors: [
      { sourceKey: 'a1', targetKey: 'a2', strokeColor: '#646B78', curveType: 'straight' },
      { sourceKey: 'a2', targetKey: 'a3', strokeColor: '#646B78', curveType: 'straight' }
    ]
  },
  {
    id: 'tpl-brainstorm',
    name: 'Studio Brainstorming',
    category: 'Collaboration',
    description: 'Open canvas with colour-coded sticky clusters and freehand sketch pad.',
    icon: 'sparkles',
    items: [
      { kind: 'sticky_note', x: 60, y: 60, width: 220, payload: { text: 'Idea 1: Courtyard skylight atrium', color: '#FFF4C4' } },
      { kind: 'sticky_note', x: 310, y: 60, width: 220, payload: { text: 'Idea 2: Modular timber pavilion', color: '#DFF5E8' } },
      { kind: 'sticky_note', x: 560, y: 60, width: 220, payload: { text: 'Idea 3: Recycled terracotta screen', color: '#E6F0FF' } },
      { kind: 'drawing', x: 60, y: 240, width: 420, height: 260, payload: { title: 'Quick Concept Sketch', strokes: [] } }
    ]
  },
  {
    id: 'tpl-personal-org',
    name: 'Personal Organisation',
    category: 'Personal',
    description: 'Focused weekly priorities, quick notes, and active reference links.',
    icon: 'home',
    items: [
      { key: 'today', kind: 'column', x: 60, y: 60, width: 290, payload: { title: 'This Week Focus', color: '#F7F8FA', collapsed: false } },
      { kind: 'todo_list', x: 0, y: 0, width: 266, parentColumnKey: 'today', payload: { title: 'Top 3 Priorities', items: [{ id: '1', text: 'Complete facade detail review', done: false }, { id: '2', text: 'Prepare studio pin-up', done: false }] } },
      { kind: 'note', x: 390, y: 60, width: 300, payload: { title: 'Scratchpad', content: 'Capture quick thoughts, measurements, and meeting snippets here.' } }
    ]
  }
];
