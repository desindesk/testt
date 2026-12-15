import React, { useRef, useState } from 'react';
import {
  BoardCanvasItem,
  ChecklistItem,
  DrawingStroke,
  evaluateBoardTableFormula,
  hexToRgbString,
  normalizeHexColor
} from '@cwos/domain';

export const STICKY_COLORS = [
  { label: 'Butter', value: '#FFF4C4' },
  { label: 'Mint', value: '#DFF5E8' },
  { label: 'Sky', value: '#E6F0FF' },
  { label: 'Blush', value: '#FCE8F3' },
  { label: 'Peach', value: '#FFE8D6' },
  { label: 'Lavender', value: '#F3F2FC' }
] as const;

export interface CardRendererProps {
  item: BoardCanvasItem;
  canEdit: boolean;
  isSelected: boolean;
  onUpdatePayload: (itemId: string, patch: Record<string, unknown>) => void;
  onOpenNestedBoard?: (boardId: string) => void;
  onOpenCwosRecord?: (item: BoardCanvasItem) => void;
  onOpenFileRef?: (item: BoardCanvasItem) => void;
  onRevealFileRef?: (item: BoardCanvasItem) => void;
  onConvertTodoToTask?: (text: string, itemId: string, todoId: string) => void;
  onExpandDocument?: (item: BoardCanvasItem) => void;
  childItems?: BoardCanvasItem[];
  renderChildCard?: (child: BoardCanvasItem) => React.ReactNode;
  onDropCardIntoColumn?: (columnId: string, cardId: string) => void;
  onAddCardInColumn?: (columnId: string, kind: 'note' | 'sticky_note' | 'todo_list') => void;
}

function fileExtensionBadge(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1]!.toUpperCase().slice(0, 5) : 'FILE';
}

const SketchPad: React.FC<{
  strokes: DrawingStroke[];
  width: number;
  height: number;
  canEdit: boolean;
  overlayMode?: boolean;
  onChangeStrokes: (next: DrawingStroke[]) => void;
}> = ({ strokes, width, height, canEdit, overlayMode = false, onChangeStrokes }) => {
  const [tool, setTool] = useState<'pen' | 'marker' | 'eraser'>('pen');
  const [color, setColor] = useState('#182137');
  const [strokeWidth, setStrokeWidth] = useState(2.5);
  const [activeStroke, setActiveStroke] = useState<DrawingStroke | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const getPoint = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * width),
      y: Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * height)
    };
  };

  const renderPath = (s: DrawingStroke) => {
    if (s.points.length < 2) return '';
    return s.points.map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${pt.x},${pt.y}`).join(' ');
  };

  const allStrokes = activeStroke ? [...strokes, activeStroke] : strokes;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {canEdit ? (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px', fontSize: '11px' }}
        >
          {(['pen', 'marker', 'eraser'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTool(t)}
              style={{
                padding: '2px 6px',
                borderRadius: '4px',
                border: '1px solid var(--cw-border-subtle)',
                background: tool === t ? 'var(--cw-accent-primary)' : 'var(--cw-bg-surface)',
                color: tool === t ? 'var(--cw-text-on-accent)' : 'var(--cw-text-primary)',
                cursor: 'pointer',
                textTransform: 'capitalize'
              }}
            >
              {t}
            </button>
          ))}
          {['#182137', '#5046C8', '#A92E43', '#226C53', '#9B4C19'].map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Ink ${c}`}
              onClick={() => {
                setColor(c);
                if (tool === 'eraser') setTool('pen');
              }}
              style={{
                width: '14px',
                height: '14px',
                borderRadius: '50%',
                border: color === c ? '2px solid var(--cw-selection)' : '1px solid var(--cw-border-separation)',
                background: c,
                cursor: 'pointer',
                padding: 0
              }}
            />
          ))}
          <input
            type="range"
            min={1}
            max={12}
            value={strokeWidth}
            onChange={(e) => setStrokeWidth(Number(e.target.value))}
            aria-label="Stroke width"
            style={{ width: '50px' }}
          />
          <button
            type="button"
            disabled={strokes.length === 0}
            onClick={() => onChangeStrokes(strokes.slice(0, -1))}
            style={{
              padding: '2px 6px',
              borderRadius: '4px',
              border: '1px solid var(--cw-border-subtle)',
              background: 'var(--cw-bg-surface)',
              cursor: strokes.length ? 'pointer' : 'not-allowed'
            }}
          >
            Undo
          </button>
        </div>
      ) : null}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        onPointerDown={(e) => {
          if (!canEdit) return;
          e.stopPropagation();
          (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
          const pt = getPoint(e);
          if (tool === 'eraser') {
            const next = strokes.filter(
              (s) => !s.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 16)
            );
            if (next.length !== strokes.length) onChangeStrokes(next);
            return;
          }
          setActiveStroke({
            id: `st_${Date.now()}`,
            tool,
            color,
            width: tool === 'marker' ? strokeWidth * 2.5 : strokeWidth,
            opacity: tool === 'marker' ? 0.45 : 1,
            points: [pt]
          });
        }}
        onPointerMove={(e) => {
          if (!activeStroke) return;
          e.stopPropagation();
          const pt = getPoint(e);
          setActiveStroke((prev) => (prev ? { ...prev, points: [...prev.points, pt] } : null));
        }}
        onPointerUp={(e) => {
          if (!activeStroke) return;
          e.stopPropagation();
          if (activeStroke.points.length > 1) {
            onChangeStrokes([...strokes, activeStroke]);
          }
          setActiveStroke(null);
        }}
        style={{
          width: '100%',
          height: `${height}px`,
          background: overlayMode ? 'transparent' : 'var(--cw-bg-surface)',
          border: overlayMode ? 'none' : '1px solid var(--cw-border-subtle)',
          borderRadius: '6px',
          touchAction: 'none',
          cursor: canEdit ? 'crosshair' : 'default'
        }}
      >
        {allStrokes.map((s) => (
          <path
            key={s.id}
            d={renderPath(s)}
            fill="none"
            stroke={s.color}
            strokeWidth={s.width}
            strokeOpacity={s.opacity}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>
    </div>
  );
};

export const VisualBoardCardRenderer: React.FC<CardRendererProps> = ({
  item,
  canEdit,
  onUpdatePayload,
  onOpenNestedBoard,
  onOpenCwosRecord,
  onOpenFileRef,
  onRevealFileRef,
  onConvertTodoToTask,
  onExpandDocument,
  childItems = [],
  renderChildCard,
  onDropCardIntoColumn,
  onAddCardInColumn
}) => {
  const p = item.payload ?? {};
  const [newTodoText, setNewTodoText] = useState('');
  const [editingCell, setEditingCell] = useState<string | null>(null);
  const [annotateImage, setAnnotateImage] = useState(false);
  const [copiedHex, setCopiedHex] = useState(false);

  // Neutral redacted unavailable state (Security & Privacy §36)
  if (item.sourceStatus === 'unavailable') {
    return (
      <div
        data-testid={`board-card-unavailable-${item.id}`}
        style={{
          padding: '12px',
          borderRadius: '8px',
          background: 'var(--cw-bg-subtle)',
          border: '1px dashed var(--cw-border-strong)',
          color: 'var(--cw-text-muted)',
          fontSize: '12px'
        }}
      >
        <strong>Unavailable item</strong>
        <div style={{ marginTop: '2px' }}>Access was revoked or the source is no longer available.</div>
      </div>
    );
  }

  switch (item.kind) {
    case 'sticky_note': {
      const bg = String(p.color ?? '#FFF4C4');
      return (
        <div
          style={{
            background: bg,
            borderRadius: '6px',
            padding: '12px',
            minHeight: '110px',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--cw-shadow-sm)'
          }}
        >
          <textarea
            aria-label="Sticky note text"
            readOnly={!canEdit}
            value={String(p.text ?? '')}
            placeholder="Write a sticky note…"
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdatePayload(item.id, { text: e.target.value })}
            style={{
              width: '100%',
              minHeight: '88px',
              border: 'none',
              background: 'transparent',
              resize: 'none',
              font: 'inherit',
              fontSize: '13px',
              lineHeight: 1.45,
              color: 'var(--cw-text-primary)',
              outline: 'none'
            }}
          />
        </div>
      );
    }

    case 'text': {
      const fontSize = Number(p.fontSize ?? 20);
      const align = (p.align as 'left' | 'center' | 'right') ?? 'left';
      return (
        <div style={{ padding: '4px 6px' }}>
          <textarea
            aria-label="Text label"
            readOnly={!canEdit}
            value={String(p.text ?? '')}
            placeholder="Type heading or label…"
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdatePayload(item.id, { text: e.target.value })}
            rows={2}
            style={{
              width: '100%',
              border: 'none',
              background: 'transparent',
              resize: 'none',
              font: 'inherit',
              fontSize: `${fontSize}px`,
              fontWeight: p.bold === false ? 400 : 700,
              fontStyle: p.italic ? 'italic' : 'normal',
              textDecoration: p.underline ? 'underline' : 'none',
              textAlign: align,
              color: String(p.textColor ?? 'var(--cw-text-primary)'),
              outline: 'none'
            }}
          />
        </div>
      );
    }

    case 'note':
    case 'document': {
      const isDoc = item.kind === 'document';
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
            <input
              type="text"
              aria-label={isDoc ? 'Document title' : 'Note title'}
              readOnly={!canEdit}
              value={String(p.title ?? '')}
              placeholder={isDoc ? 'Document title…' : 'Note title…'}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => onUpdatePayload(item.id, { title: e.target.value })}
              style={{
                flex: 1,
                minWidth: 0,
                border: 'none',
                background: 'transparent',
                font: 'inherit',
                fontWeight: 600,
                fontSize: isDoc ? '15px' : '14px',
                color: 'var(--cw-text-primary)',
                outline: 'none'
              }}
            />
            {item.syncedNoteGroupId ? (
              <span
                title="Synced across multiple Board locations"
                style={{
                  fontSize: '10px',
                  fontWeight: 600,
                  padding: '2px 6px',
                  borderRadius: '99px',
                  background: 'var(--cw-selection-bg)',
                  color: 'var(--cw-selection-text)'
                }}
              >
                Synced
              </span>
            ) : null}
            {isDoc && onExpandDocument ? (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onExpandDocument(item)}
                style={{
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: '4px',
                  background: 'var(--cw-bg-subtle)',
                  color: 'var(--cw-text-secondary)',
                  fontSize: '11px',
                  padding: '2px 6px',
                  cursor: 'pointer'
                }}
              >
                Expand
              </button>
            ) : null}
          </div>
          <textarea
            aria-label={isDoc ? 'Document body' : 'Note body'}
            readOnly={!canEdit}
            value={String(p.content ?? '')}
            placeholder={isDoc ? 'Write long-form brief, specifications, or study notes…' : 'Write a note…'}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdatePayload(item.id, { content: e.target.value })}
            rows={isDoc ? 8 : 4}
            style={{
              width: '100%',
              border: 'none',
              background: 'transparent',
              resize: 'vertical',
              font: 'inherit',
              fontSize: '13px',
              fontWeight: p.bold ? 600 : 400,
              fontStyle: p.italic ? 'italic' : 'normal',
              textAlign: (p.align as 'left' | 'center' | 'right') ?? 'left',
              lineHeight: 1.5,
              color: String(p.textColor ?? 'var(--cw-text-secondary)'),
              outline: 'none'
            }}
          />
        </div>
      );
    }

    case 'todo_list': {
      const todos: ChecklistItem[] = Array.isArray(p.items) ? (p.items as ChecklistItem[]) : [];
      const doneCount = todos.filter((t) => t.done).length;
      const updateTodos = (next: ChecklistItem[]) => onUpdatePayload(item.id, { items: next });
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
            <input
              type="text"
              aria-label="To-do list title"
              readOnly={!canEdit}
              value={String(p.title ?? 'To-do List')}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => onUpdatePayload(item.id, { title: e.target.value })}
              style={{
                flex: 1,
                border: 'none',
                background: 'transparent',
                font: 'inherit',
                fontWeight: 600,
                fontSize: '13px',
                color: 'var(--cw-text-primary)',
                outline: 'none'
              }}
            />
            <span style={{ fontSize: '11px', color: 'var(--cw-text-muted)' }}>
              {doneCount}/{todos.length}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            {todos.map((t, idx) => (
              <div
                key={t.id}
                onPointerDown={(e) => e.stopPropagation()}
                style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}
              >
                <input
                  type="checkbox"
                  checked={t.done}
                  disabled={!canEdit}
                  onChange={() =>
                    updateTodos(todos.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))
                  }
                />
                <input
                  type="text"
                  readOnly={!canEdit}
                  value={t.text}
                  onChange={(e) =>
                    updateTodos(todos.map((x) => (x.id === t.id ? { ...x, text: e.target.value } : x)))
                  }
                  style={{
                    flex: 1,
                    minWidth: 0,
                    border: 'none',
                    background: 'transparent',
                    font: 'inherit',
                    fontSize: '12.5px',
                    textDecoration: t.done ? 'line-through' : 'none',
                    color: t.done ? 'var(--cw-text-muted)' : 'var(--cw-text-primary)',
                    outline: 'none'
                  }}
                />
                {canEdit && onConvertTodoToTask && !t.linkedTaskId ? (
                  <button
                    type="button"
                    title="Convert checklist item to a Creative Work OS Task"
                    onClick={() => onConvertTodoToTask(t.text, item.id, t.id)}
                    style={{
                      border: '1px solid var(--cw-border-subtle)',
                      borderRadius: '4px',
                      background: 'var(--cw-bg-subtle)',
                      color: 'var(--cw-accent-text)',
                      fontSize: '10px',
                      padding: '1px 5px',
                      cursor: 'pointer'
                    }}
                  >
                    → Task
                  </button>
                ) : t.linkedTaskId ? (
                  <span style={{ fontSize: '10px', color: 'var(--cw-success-text)', fontWeight: 600 }}>Task</span>
                ) : null}
                {canEdit ? (
                  <button
                    type="button"
                    aria-label={`Remove todo ${idx + 1}`}
                    onClick={() => updateTodos(todos.filter((x) => x.id !== t.id))}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--cw-text-muted)',
                      cursor: 'pointer',
                      fontSize: '12px',
                      padding: '0 2px'
                    }}
                  >
                    ×
                  </button>
                ) : null}
              </div>
            ))}
          </div>
          {canEdit ? (
            <form
              onPointerDown={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTodoText.trim()) return;
                updateTodos([...todos, { id: `td_${Date.now()}`, text: newTodoText.trim(), done: false }]);
                setNewTodoText('');
              }}
              style={{ display: 'flex', gap: '4px', marginTop: '2px' }}
            >
              <input
                type="text"
                value={newTodoText}
                onChange={(e) => setNewTodoText(e.target.value)}
                placeholder="+ Add checklist item…"
                style={{
                  flex: 1,
                  padding: '4px 6px',
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: '4px',
                  font: 'inherit',
                  fontSize: '12px',
                  background: 'var(--cw-bg-subtle)',
                  color: 'var(--cw-text-primary)'
                }}
              />
            </form>
          ) : null}
        </div>
      );
    }

    case 'swatch': {
      const hex = normalizeHexColor(String(p.hex ?? '#5046C8'));
      const rgb = hexToRgbString(hex);
      return (
        <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', borderRadius: '8px' }}>
          <div style={{ height: '84px', background: hex, position: 'relative' }}>
            {canEdit ? (
              <input
                type="color"
                aria-label="Pick swatch colour"
                value={hex}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => onUpdatePayload(item.id, { hex: normalizeHexColor(e.target.value) })}
                style={{
                  position: 'absolute',
                  right: '8px',
                  bottom: '8px',
                  width: '26px',
                  height: '26px',
                  border: '2px solid var(--cw-bg-surface)',
                  borderRadius: '50%',
                  cursor: 'pointer',
                  padding: 0
                }}
              />
            ) : null}
          </div>
          <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <input
              type="text"
              readOnly={!canEdit}
              value={String(p.name ?? hex)}
              placeholder="Colour name"
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => onUpdatePayload(item.id, { name: e.target.value })}
              style={{
                border: 'none',
                background: 'transparent',
                font: 'inherit',
                fontWeight: 600,
                fontSize: '13px',
                color: 'var(--cw-text-primary)',
                outline: 'none'
              }}
            />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px', color: 'var(--cw-text-secondary)' }}>
              <span style={{ fontFamily: 'var(--cw-font-mono)' }}>{hex} · {rgb}</span>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  void navigator.clipboard?.writeText(hex).catch(() => undefined);
                  setCopiedHex(true);
                  setTimeout(() => setCopiedHex(false), 1200);
                }}
                style={{
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: '4px',
                  background: 'var(--cw-bg-subtle)',
                  fontSize: '10px',
                  padding: '1px 5px',
                  cursor: 'pointer'
                }}
              >
                {copiedHex ? 'Copied' : 'Copy'}
              </button>
            </div>
            <input
              type="text"
              readOnly={!canEdit}
              value={String(p.description ?? '')}
              placeholder="Material / finish note…"
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => onUpdatePayload(item.id, { description: e.target.value })}
              style={{
                border: 'none',
                background: 'transparent',
                font: 'inherit',
                fontSize: '11.5px',
                color: 'var(--cw-text-muted)',
                outline: 'none'
              }}
            />
          </div>
        </div>
      );
    }

    case 'table': {
      const headers: string[] = Array.isArray(p.headers) ? (p.headers as string[]) : ['Item', 'Qty', 'Cost', 'Total'];
      const rows: string[][] = Array.isArray(p.rows) ? (p.rows as string[][]) : [['Option A', '1', '100', '=B1*C1']];
      const setTable = (nextHeaders: string[], nextRows: string[][]) =>
        onUpdatePayload(item.id, { headers: nextHeaders, rows: nextRows });

      return (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
            <input
              type="text"
              readOnly={!canEdit}
              value={String(p.title ?? 'Table')}
              onChange={(e) => onUpdatePayload(item.id, { title: e.target.value })}
              style={{
                border: 'none',
                background: 'transparent',
                font: 'inherit',
                fontWeight: 600,
                fontSize: '13px',
                color: 'var(--cw-text-primary)',
                outline: 'none'
              }}
            />
            {canEdit ? (
              <div style={{ display: 'flex', gap: '4px' }}>
                <button
                  type="button"
                  onClick={() => setTable(headers, [...rows, headers.map(() => '')])}
                  style={{ fontSize: '11px', padding: '2px 6px', border: '1px solid var(--cw-border-subtle)', borderRadius: '4px', background: 'var(--cw-bg-subtle)', cursor: 'pointer' }}
                >
                  + Row
                </button>
                <button
                  type="button"
                  onClick={() => setTable([...headers, `Col ${headers.length + 1}`], rows.map((r) => [...r, '']))}
                  style={{ fontSize: '11px', padding: '2px 6px', border: '1px solid var(--cw-border-subtle)', borderRadius: '4px', background: 'var(--cw-bg-subtle)', cursor: 'pointer' }}
                >
                  + Col
                </button>
              </div>
            ) : null}
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr>
                  {headers.map((h, ci) => (
                    <th
                      key={ci}
                      style={{
                        border: '1px solid var(--cw-border-subtle)',
                        background: 'var(--cw-bg-subtle)',
                        padding: '4px 6px',
                        textAlign: 'left'
                      }}
                    >
                      <input
                        type="text"
                        readOnly={!canEdit}
                        value={h}
                        onChange={(e) => {
                          const next = [...headers];
                          next[ci] = e.target.value;
                          setTable(next, rows);
                        }}
                        style={{
                          width: '100%',
                          border: 'none',
                          background: 'transparent',
                          font: 'inherit',
                          fontWeight: 600,
                          color: 'var(--cw-text-primary)',
                          outline: 'none'
                        }}
                      />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, ri) => (
                  <tr key={ri}>
                    {headers.map((_, ci) => {
                      const raw = r[ci] ?? '';
                      const key = `${ri}:${ci}`;
                      const isEditing = editingCell === key;
                      const display = !isEditing && raw.trim().startsWith('=')
                        ? evaluateBoardTableFormula(raw, rows)
                        : raw;
                      return (
                        <td
                          key={ci}
                          style={{
                            border: '1px solid var(--cw-border-subtle)',
                            padding: '3px 6px',
                            background: 'var(--cw-bg-surface)'
                          }}
                        >
                          <input
                            type="text"
                            readOnly={!canEdit}
                            value={display}
                            onFocus={() => setEditingCell(key)}
                            onBlur={() => setEditingCell(null)}
                            onPaste={(e) => {
                              const tsv = e.clipboardData.getData('text/plain');
                              if (tsv.includes('\t') || tsv.includes('\n')) {
                                e.preventDefault();
                                const pastedRows = tsv.trim().split(/\r?\n/).map((line) => line.split('\t'));
                                const nextRows = rows.map((x) => [...x]);
                                pastedRows.forEach((pr, dr) => {
                                  while (nextRows.length <= ri + dr) nextRows.push(headers.map(() => ''));
                                  pr.forEach((val, dc) => {
                                    if (ci + dc < headers.length) nextRows[ri + dr]![ci + dc] = val;
                                  });
                                });
                                setTable(headers, nextRows);
                              }
                            }}
                            onChange={(e) => {
                              const next = rows.map((row, idx) => {
                                if (idx !== ri) return row;
                                const copy = [...row];
                                copy[ci] = e.target.value;
                                return copy;
                              });
                              setTable(headers, next);
                            }}
                            style={{
                              width: '100%',
                              border: 'none',
                              background: 'transparent',
                              font: 'inherit',
                              fontWeight: raw.trim().startsWith('=') ? 600 : 400,
                              color: 'var(--cw-text-primary)',
                              outline: 'none'
                            }}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    case 'drawing': {
      const strokes = Array.isArray(p.strokes) ? (p.strokes as DrawingStroke[]) : [];
      return (
        <div style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <input
            type="text"
            readOnly={!canEdit}
            value={String(p.title ?? 'Sketch')}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdatePayload(item.id, { title: e.target.value })}
            style={{
              border: 'none',
              background: 'transparent',
              font: 'inherit',
              fontWeight: 600,
              fontSize: '13px',
              color: 'var(--cw-text-primary)',
              outline: 'none'
            }}
          />
          <SketchPad
            strokes={strokes}
            width={Math.max(220, item.width - 20)}
            height={Math.max(150, (item.height ?? 220) - 65)}
            canEdit={canEdit}
            onChangeStrokes={(next) => onUpdatePayload(item.id, { strokes: next })}
          />
        </div>
      );
    }

    case 'image': {
      const src = String(p.src ?? '');
      const fit = (p.fit as 'cover' | 'contain') ?? 'cover';
      const aspect = String(p.cropAspect ?? 'auto');
      const annotationStrokes = Array.isArray(p.annotationStrokes) ? (p.annotationStrokes as DrawingStroke[]) : [];
      return (
        <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', borderRadius: '8px' }}>
          <div style={{ position: 'relative', background: 'var(--cw-bg-subtle)', minHeight: '140px' }}>
            {src ? (
              <img
                src={src}
                alt={String(p.caption ?? 'Board image')}
                draggable={false}
                style={{
                  width: '100%',
                  height: aspect === 'square' ? `${item.width}px` : aspect === '16:9' ? `${Math.round((item.width * 9) / 16)}px` : 'auto',
                  maxHeight: '420px',
                  objectFit: fit,
                  display: 'block'
                }}
              />
            ) : (
              <div style={{ padding: '24px 12px', textAlign: 'center', fontSize: '12px', color: 'var(--cw-text-muted)' }}>
                Drop an image, paste from clipboard, or choose a file below.
                {canEdit ? (
                  <div style={{ marginTop: '8px' }}>
                    <input
                      type="file"
                      accept="image/*"
                      onPointerDown={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') {
                            onUpdatePayload(item.id, { src: reader.result, caption: p.caption || file.name });
                          }
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </div>
                ) : null}
              </div>
            )}
            {src && (annotateImage || annotationStrokes.length > 0) ? (
              <div style={{ position: 'absolute', inset: 0, pointerEvents: annotateImage ? 'auto' : 'none' }}>
                <SketchPad
                  strokes={annotationStrokes}
                  width={Math.max(200, item.width)}
                  height={200}
                  canEdit={canEdit && annotateImage}
                  overlayMode
                  onChangeStrokes={(next) => onUpdatePayload(item.id, { annotationStrokes: next })}
                />
              </div>
            ) : null}
          </div>
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{ padding: '8px 10px', display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <input
              type="text"
              readOnly={!canEdit}
              value={String(p.caption ?? '')}
              placeholder="Add caption…"
              onChange={(e) => onUpdatePayload(item.id, { caption: e.target.value })}
              style={{
                flex: 1,
                border: 'none',
                background: 'transparent',
                font: 'inherit',
                fontSize: '12px',
                color: 'var(--cw-text-secondary)',
                outline: 'none'
              }}
            />
            {src && canEdit ? (
              <button
                type="button"
                onClick={() => setAnnotateImage((v) => !v)}
                style={{
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: '4px',
                  background: annotateImage ? 'var(--cw-accent-primary)' : 'var(--cw-bg-subtle)',
                  color: annotateImage ? 'var(--cw-text-on-accent)' : 'var(--cw-text-secondary)',
                  fontSize: '10px',
                  padding: '2px 6px',
                  cursor: 'pointer'
                }}
              >
                {annotateImage ? 'Done' : 'Annotate'}
              </button>
            ) : null}
          </div>
        </div>
      );
    }

    case 'link': {
      const url = String(p.url ?? '');
      let host = '';
      try {
        host = url ? new URL(url).hostname : '';
      } catch {
        host = url;
      }
      return (
        <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span aria-hidden="true" style={{ fontSize: '14px' }}>🔗</span>
            <input
              type="text"
              readOnly={!canEdit}
              value={String(p.title ?? '')}
              placeholder="Website title…"
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => onUpdatePayload(item.id, { title: e.target.value })}
              style={{
                flex: 1,
                border: 'none',
                background: 'transparent',
                font: 'inherit',
                fontWeight: 600,
                fontSize: '13px',
                color: 'var(--cw-text-primary)',
                outline: 'none'
              }}
            />
          </div>
          <input
            type="url"
            readOnly={!canEdit}
            value={url}
            placeholder="https://example.com"
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdatePayload(item.id, { url: e.target.value })}
            style={{
              border: '1px solid var(--cw-border-subtle)',
              borderRadius: '4px',
              padding: '4px 6px',
              font: 'inherit',
              fontSize: '11.5px',
              background: 'var(--cw-bg-subtle)',
              color: 'var(--cw-text-secondary)'
            }}
          />
          {p.description ? (
            <div style={{ fontSize: '12px', color: 'var(--cw-text-muted)' }}>{String(p.description)}</div>
          ) : null}
          {url && /^https?:\/\//i.test(url) ? (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              onPointerDown={(e) => e.stopPropagation()}
              style={{ fontSize: '12px', color: 'var(--cw-accent-text)', textDecoration: 'none', fontWeight: 500 }}
            >
              Open {host || 'link'} ↗
            </a>
          ) : null}
        </div>
      );
    }

    case 'video':
    case 'audio': {
      const url = String(p.url ?? '');
      return (
        <div onPointerDown={(e) => e.stopPropagation()} style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <input
            type="text"
            readOnly={!canEdit}
            value={String(p.title ?? (item.kind === 'video' ? 'Video' : 'Audio'))}
            onChange={(e) => onUpdatePayload(item.id, { title: e.target.value })}
            style={{ border: 'none', background: 'transparent', font: 'inherit', fontWeight: 600, fontSize: '13px', color: 'var(--cw-text-primary)', outline: 'none' }}
          />
          {url ? (
            item.kind === 'video' ? (
              <video src={url} controls style={{ width: '100%', borderRadius: '6px', maxHeight: '220px' }} />
            ) : (
              <audio src={url} controls style={{ width: '100%' }} />
            )
          ) : null}
          {canEdit ? (
            <input
              type="url"
              value={url}
              placeholder={`Paste ${item.kind} URL…`}
              onChange={(e) => onUpdatePayload(item.id, { url: e.target.value })}
              style={{ border: '1px solid var(--cw-border-subtle)', borderRadius: '4px', padding: '4px 6px', fontSize: '11.5px', background: 'var(--cw-bg-subtle)' }}
            />
          ) : null}
        </div>
      );
    }

    case 'map': {
      const address = String(p.address ?? '');
      const lat = Number(p.lat ?? 37.7955);
      const lng = Number(p.lng ?? -122.3937);
      const mapUrl = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}`;
      return (
        <div onPointerDown={(e) => e.stopPropagation()} style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span aria-hidden="true">📍</span>
            <input
              type="text"
              readOnly={!canEdit}
              value={String(p.title ?? 'Site Location')}
              onChange={(e) => onUpdatePayload(item.id, { title: e.target.value })}
              style={{ flex: 1, border: 'none', background: 'transparent', font: 'inherit', fontWeight: 600, fontSize: '13px', outline: 'none' }}
            />
          </div>
          <input
            type="text"
            readOnly={!canEdit}
            value={address}
            placeholder="Site address or parcel…"
            onChange={(e) => onUpdatePayload(item.id, { address: e.target.value })}
            style={{ border: '1px solid var(--cw-border-subtle)', borderRadius: '4px', padding: '4px 6px', fontSize: '12px', background: 'var(--cw-bg-subtle)' }}
          />
          <div style={{ display: 'flex', gap: '6px', fontSize: '11px', color: 'var(--cw-text-muted)' }}>
            <span>Lat: {lat.toFixed(4)}</span>
            <span>Lng: {lng.toFixed(4)}</span>
            <a href={mapUrl} target="_blank" rel="noopener noreferrer" style={{ marginLeft: 'auto', color: 'var(--cw-accent-text)' }}>
              Open Map ↗
            </a>
          </div>
        </div>
      );
    }

    case 'shape': {
      const shapeType = String(p.shapeType ?? 'rounded_rect');
      const fill = String(p.fillColor ?? '#F3F2FC');
      const stroke = String(p.strokeColor ?? '#5046C8');
      const radius = shapeType === 'circle' ? '999px' : shapeType === 'rect' ? '2px' : '12px';
      return (
        <div
          style={{
            minHeight: `${item.height ?? 90}px`,
            borderRadius: radius,
            background: fill,
            border: `2px solid ${stroke}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '10px'
          }}
        >
          <input
            type="text"
            readOnly={!canEdit}
            value={String(p.label ?? '')}
            placeholder="Shape label"
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdatePayload(item.id, { label: e.target.value })}
            style={{
              width: '100%',
              textAlign: 'center',
              border: 'none',
              background: 'transparent',
              font: 'inherit',
              fontWeight: 600,
              fontSize: '13px',
              color: 'var(--cw-text-primary)',
              outline: 'none'
            }}
          />
        </div>
      );
    }

    case 'nested_board':
    case 'board_shortcut': {
      const isShortcut = item.kind === 'board_shortcut';
      const cover = String(p.coverColor ?? '#5046C8');
      return (
        <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '8px',
                background: cover,
                color: 'var(--cw-text-on-solid)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '16px',
                flexShrink: 0
              }}
            >
              {isShortcut ? '↗' : '▦'}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <input
                type="text"
                readOnly={!canEdit || isShortcut}
                value={String(p.title ?? 'Sub-Board')}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => onUpdatePayload(item.id, { title: e.target.value })}
                style={{
                  width: '100%',
                  border: 'none',
                  background: 'transparent',
                  font: 'inherit',
                  fontWeight: 600,
                  fontSize: '13.5px',
                  color: 'var(--cw-text-primary)',
                  outline: 'none'
                }}
              />
              <div style={{ fontSize: '11px', color: 'var(--cw-text-muted)' }}>
                {isShortcut ? 'Board Shortcut' : 'Nested Board'}
              </div>
            </div>
          </div>
          {item.linkedBoardId && onOpenNestedBoard ? (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onOpenNestedBoard(item.linkedBoardId!)}
              style={{
                width: '100%',
                padding: '6px 10px',
                borderRadius: '6px',
                border: '1px solid var(--cw-border-subtle)',
                background: 'var(--cw-bg-subtle)',
                color: 'var(--cw-text-primary)',
                font: 'inherit',
                fontSize: '12px',
                fontWeight: 500,
                cursor: 'pointer'
              }}
            >
              Open Board →
            </button>
          ) : null}
        </div>
      );
    }

    case 'file_ref':
    case 'folder_ref': {
      const isFolder = item.kind === 'folder_ref';
      const name = String(p.fileName ?? p.label ?? (isFolder ? 'Connected Folder' : 'Connected File'));
      const sourcePath = String(p.sourcePath ?? p.location ?? 'Verified Local / Storage Reference');
      const badge = isFolder ? 'DIR' : fileExtensionBadge(name);
      return (
        <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '6px',
                background: isFolder ? 'var(--cw-warning-bg)' : 'var(--cw-selection-bg)',
                color: isFolder ? 'var(--cw-warning-text)' : 'var(--cw-selection-text)',
                fontWeight: 700,
                fontSize: '11px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              {badge}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                title={name}
                style={{
                  fontWeight: 600,
                  fontSize: '13px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  color: 'var(--cw-text-primary)'
                }}
              >
                {name}
              </div>
              <div
                title={sourcePath}
                style={{
                  fontSize: '11px',
                  color: 'var(--cw-text-muted)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}
              >
                {sourcePath}
              </div>
            </div>
          </div>
          <input
            type="text"
            readOnly={!canEdit}
            value={String(p.caption ?? '')}
            placeholder="Add file note / caption…"
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdatePayload(item.id, { caption: e.target.value })}
            style={{
              border: 'none',
              background: 'transparent',
              font: 'inherit',
              fontSize: '12px',
              color: 'var(--cw-text-secondary)',
              outline: 'none'
            }}
          />
          <div style={{ display: 'flex', gap: '6px' }}>
            {onOpenFileRef ? (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onOpenFileRef(item)}
                style={{
                  flex: 1,
                  padding: '5px 8px',
                  borderRadius: '5px',
                  border: '1px solid var(--cw-border-subtle)',
                  background: 'var(--cw-bg-subtle)',
                  color: 'var(--cw-text-primary)',
                  fontSize: '11.5px',
                  cursor: 'pointer'
                }}
              >
                {isFolder ? 'Open Folder' : 'Open Original'}
              </button>
            ) : null}
            {onRevealFileRef ? (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onRevealFileRef(item)}
                style={{
                  padding: '5px 8px',
                  borderRadius: '5px',
                  border: '1px solid var(--cw-border-subtle)',
                  background: 'transparent',
                  color: 'var(--cw-text-secondary)',
                  fontSize: '11.5px',
                  cursor: 'pointer'
                }}
              >
                Reveal
              </button>
            ) : null}
          </div>
        </div>
      );
    }

    case 'cwos_record': {
      const label = String(p.label ?? 'Creative Work OS Record');
      const targetKind = String(item.sourceTargetKind ?? p.targetKind ?? 'record').replace(/_/g, ' ');
      return (
        <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--cw-selection-text)', fontWeight: 600 }}>
            {targetKind}
          </div>
          <div style={{ fontWeight: 600, fontSize: '13.5px', color: 'var(--cw-text-primary)' }}>{label}</div>
          {onOpenCwosRecord ? (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onOpenCwosRecord(item)}
              style={{
                alignSelf: 'flex-start',
                padding: '4px 9px',
                borderRadius: '5px',
                border: '1px solid var(--cw-border-subtle)',
                background: 'var(--cw-bg-subtle)',
                color: 'var(--cw-text-primary)',
                fontSize: '11.5px',
                cursor: 'pointer'
              }}
            >
              Open original →
            </button>
          ) : null}
        </div>
      );
    }

    case 'column': {
      const collapsed = Boolean(p.collapsed);
      const headerTint = String(p.color ?? 'var(--cw-bg-subtle)');
      return (
        <div
          onDragOver={(e) => {
            if (!canEdit) return;
            e.preventDefault();
          }}
          onDrop={(e) => {
            if (!canEdit || !onDropCardIntoColumn) return;
            const draggedId = e.dataTransfer.getData('application/x-cwos-card-id');
            if (draggedId && draggedId !== item.id) {
              e.preventDefault();
              e.stopPropagation();
              onDropCardIntoColumn(item.id, draggedId);
            }
          }}
          style={{
            borderRadius: '10px',
            background: headerTint,
            border: '1px solid var(--cw-border-subtle)',
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          <div
            style={{
              padding: '10px 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '6px',
              borderBottom: collapsed ? 'none' : '1px solid var(--cw-border-subtle)'
            }}
          >
            <input
              type="text"
              readOnly={!canEdit}
              value={String(p.title ?? 'Column')}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => onUpdatePayload(item.id, { title: e.target.value })}
              style={{
                flex: 1,
                border: 'none',
                background: 'transparent',
                font: 'inherit',
                fontWeight: 700,
                fontSize: '13.5px',
                color: 'var(--cw-text-primary)',
                outline: 'none'
              }}
            />
            <span style={{ fontSize: '11px', color: 'var(--cw-text-muted)' }}>{childItems.length}</span>
            <button
              type="button"
              aria-label={collapsed ? 'Expand column' : 'Collapse column'}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onUpdatePayload(item.id, { collapsed: !collapsed })}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--cw-text-secondary)',
                cursor: 'pointer',
                fontSize: '13px',
                padding: '0 4px'
              }}
            >
              {collapsed ? '+' : '−'}
            </button>
          </div>
          {!collapsed ? (
            <div style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px', minHeight: '60px' }}>
              {childItems.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--cw-text-muted)', textAlign: 'center', padding: '12px 4px' }}>
                  Drag cards here or add below
                </div>
              ) : (
                childItems.map((child) => (
                  <div key={child.id}>{renderChildCard?.(child)}</div>
                ))
              )}
              {canEdit && onAddCardInColumn ? (
                <div onPointerDown={(e) => e.stopPropagation()} style={{ display: 'flex', gap: '4px', paddingTop: '4px' }}>
                  <button
                    type="button"
                    onClick={() => onAddCardInColumn(item.id, 'note')}
                    style={{ flex: 1, fontSize: '11px', padding: '4px 6px', borderRadius: '5px', border: '1px dashed var(--cw-border-strong)', background: 'var(--cw-bg-surface)', cursor: 'pointer' }}
                  >
                    + Note
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddCardInColumn(item.id, 'sticky_note')}
                    style={{ flex: 1, fontSize: '11px', padding: '4px 6px', borderRadius: '5px', border: '1px dashed var(--cw-border-strong)', background: 'var(--cw-bg-surface)', cursor: 'pointer' }}
                  >
                    + Sticky
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddCardInColumn(item.id, 'todo_list')}
                    style={{ flex: 1, fontSize: '11px', padding: '4px 6px', borderRadius: '5px', border: '1px dashed var(--cw-border-strong)', background: 'var(--cw-bg-surface)', cursor: 'pointer' }}
                  >
                    + To-do
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      );
    }

    case 'comment_pin': {
      return (
        <div style={{ padding: '10px 12px', background: 'var(--cw-warning-bg)', border: '1px solid var(--cw-warning-border)', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--cw-warning-text)' }}>💬 Canvas Comment</div>
          <textarea
            readOnly={!canEdit}
            value={String(p.text ?? '')}
            placeholder="Leave visual feedback…"
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdatePayload(item.id, { text: e.target.value })}
            rows={2}
            style={{ border: 'none', background: 'transparent', font: 'inherit', fontSize: '12.5px', resize: 'none', outline: 'none', color: '#182137' }}
          />
        </div>
      );
    }
  }
};
