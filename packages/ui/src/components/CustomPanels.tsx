import React, { createContext, useContext, useRef, useState } from 'react';
import {
  defaultPanelLayout, moveItem, panelSpan, PANEL_HEIGHT_STEP, PANEL_SPANS, resolvePanelLayout, snapPanelHeight, snapPanelSpan,
  type PanelDefinition, type PanelLayout, type PanelSpan
} from '@cwos/domain';
import { Button } from './Button';
import { ChevronDown, ChevronRight, DragHandleIcon } from './Icons';
import { useItemDrag } from './useItemDrag';
import { useWorkspaceShortcut, workspaceShortcutLabel } from './workspaceShortcuts';
import { Button as AntButton } from 'antd';

export interface LayoutStore {
  layouts: Record<string, PanelLayout>;
  /** Null restores the default. */
  save: (key: string, layout: PanelLayout | null) => void;
}

/** Holds this person's arrangements. Without it, everything uses the default layout and cannot be changed. */
export const LayoutContext = createContext<LayoutStore | null>(null);

export function usePanelLayout(key: string, panels: PanelDefinition[]) {
  const store = useContext(LayoutContext);
  const layout = resolvePanelLayout(panels, store?.layouts[key]);
  const save = (next: PanelLayout) => store?.save(key, next);
  const toggle = (list: 'hidden' | 'collapsed' | 'half', id: string) =>
    save({ ...layout, [list]: layout[list].includes(id) ? layout[list].filter((other) => other !== id) : [...layout[list], id] });
  return {
    layout,
    editable: store !== null,
    customised: Boolean(store?.layouts[key]),
    save,
    toggle,
    move: (id: string, to: number) => save({ ...layout, order: moveItem(layout.order, layout.order.indexOf(id), to) }),
    /** Sets a panel's width; the older half-width setting no longer applies to it. */
    resizeWidth: (id: string, span: PanelSpan) =>
      save({ ...layout, half: layout.half.filter((other) => other !== id), spans: { ...layout.spans, [id]: span } }),
    /** Sets a panel's height, or null to fit its content again. */
    resizeHeight: (id: string, height: number | null) => {
      const heights = { ...layout.heights };
      if (height === null) delete heights[id];
      else heights[id] = snapPanelHeight(height);
      save({ ...layout, heights });
    },
    reset: () => store?.save(key, null)
  };
}

/** Moves with the pointer or the arrow keys. Focus stays on the handle. */
export const MoveHandle: React.FC<{ label: string; onMove: (delta: -1 | 1) => void; drag: object }> = ({ label, onMove, drag }) => (
  <button type="button" className="cw-move-handle" aria-label={`Move ${label}`} title="Drag, or use the arrow keys" {...drag}
    onKeyDown={(event) => {
      const delta = event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : 0;
      if (!delta) return;
      event.preventDefault();
      onMove(delta);
    }}><DragHandleIcon /></button>
);

export interface CustomPanel extends PanelDefinition {
  content: React.ReactNode;
  /** The panel already shows its own heading. */
  bare?: boolean;
}

/**
 * Panels people can arrange for themselves. The names stay fixed. Customising is a mode, so nothing moves by accident
 * during normal work, and the default layout is always one click away. It starts from the menu beside the name of the
 * Project, or with its key, so the page itself has no row for it.
 */
export const CustomPanels: React.FC<{ layoutKey: string; panels: CustomPanel[] }> = ({ layoutKey, panels }) => {
  const { layout, editable, customised, toggle, move, resizeWidth, resizeHeight, reset } = usePanelLayout(layoutKey, panels);
  const [editing, setEditing] = useState(false);
  // While a handle is held, the panel shows the snapped size it would get, and nothing is saved until release.
  const [preview, setPreview] = useState<{ id: string; span?: PanelSpan; height?: number } | null>(null);
  const drag = useItemDrag<string>();
  const status = useRef<HTMLSpanElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  useWorkspaceShortcut('customiseLayout', editable, () => setEditing((current) => !current));
  const byId = new Map(panels.map((panel) => [panel.id, panel]));
  // Expands or collapses the panel that holds focus, keeping focus on its collapse control.
  useWorkspaceShortcut('togglePanel', editable, () => {
    const slot = document.activeElement instanceof HTMLElement ? document.activeElement.closest<HTMLElement>('.cw-panel-slot') : null;
    if (!slot || !grid.current?.contains(slot)) return;
    const id = slot.dataset.testid?.replace(/^panel-/, '');
    if (!id || !byId.has(id) || layout.hidden.includes(id)) return;
    toggle('collapsed', id);
    requestAnimationFrame(() => slot.querySelector<HTMLElement>('.cw-panel-collapse')?.focus());
  });
  const announce = (text: string) => { if (status.current) status.current.textContent = text; };
  const moveTo = (id: string, to: number) => {
    if (to < 0 || to >= layout.order.length) return;
    move(id, to);
    announce(`${byId.get(id)?.label} moved to position ${to + 1} of ${layout.order.length}`);
  };
  const widthLabel = (span: PanelSpan) => ({ 4: 'one third', 6: 'half', 8: 'two thirds', 12: 'full' })[span];
  const setWidth = (id: string, span: PanelSpan) => {
    resizeWidth(id, span);
    announce(`${byId.get(id)?.label} width ${widthLabel(span)}`);
  };
  const setHeight = (id: string, height: number | null) => {
    resizeHeight(id, height);
    announce(height === null ? `${byId.get(id)?.label} fits its content` : `${byId.get(id)?.label} height ${snapPanelHeight(height)} pixels`);
  };

  /** Follows the pointer until release, then saves the snapped size. Escape cancels. */
  const startResize = (event: React.PointerEvent<HTMLElement>, id: string, axis: 'x' | 'y') => {
    const slot = event.currentTarget.closest('.cw-panel-slot') as HTMLElement | null;
    const body = slot?.querySelector('.cw-panel-body') as HTMLElement | null;
    const area = grid.current;
    if (!slot || !area || (axis === 'y' && !body)) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const columnWidth = area.getBoundingClientRect().width / 12;
    let next: { span?: PanelSpan; height?: number } = {};
    const onMove = (e: PointerEvent) => {
      if (axis === 'x') next = { span: snapPanelSpan((e.clientX - slot.getBoundingClientRect().left) / columnWidth) };
      else next = { height: snapPanelHeight(e.clientY - body!.getBoundingClientRect().top) };
      setPreview({ id, ...next });
    };
    const finish = (save: boolean) => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey, true);
      setPreview(null);
      if (!save) return;
      if (next.span) setWidth(id, next.span);
      if (next.height) setHeight(id, next.height);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); finish(false); } };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey, true);
  };

  return (
    <div className="cw-panels" data-editing={editing} data-testid={`panels-${layoutKey}`}>
      <span ref={status} className="cw-sr-only" role="status" />
      {editing ? (
        <div className="cw-panels-bar">
          {customised ? <Button variant="ghost" onClick={reset}>Reset layout</Button> : null}
          <Button variant="primary" autoFocus title={workspaceShortcutLabel('customiseLayout')} onClick={() => setEditing(false)}>Done</Button>
        </div>
      ) : null}
      <div className="cw-panels-grid" ref={grid}>
        {layout.order.map((id, index) => {
          const panel = byId.get(id);
          if (!panel) return null;
          const hidden = layout.hidden.includes(id);
          if (hidden && !editing) return null;
          const collapsed = layout.collapsed.includes(id);
          const span = preview?.id === id && preview.span ? preview.span : panelSpan(layout, id);
          const height = preview?.id === id && preview.height ? preview.height : layout.heights?.[id];
          const spanIndex = PANEL_SPANS.indexOf(panelSpan(layout, id));
          return (
            <section key={id} aria-label={panel.label} data-testid={`panel-${id}`} className="cw-panel-slot" data-span={span} data-hidden={hidden}
              data-resizing={preview?.id === id || undefined} style={{ '--cw-panel-span': span } as React.CSSProperties}
              {...(editing ? drag.target(id, ([dragged]) => (dragged && dragged !== id ? 'move' : null), ([dragged]) => moveTo(dragged!, index)) : {})}>
              {editing ? (
                <header className="cw-panel-tools">
                  <MoveHandle label={panel.label} drag={drag.source(true, () => [id])} onMove={(delta) => moveTo(id, index + delta)} />
                  <strong>{panel.label}</strong>
                  {layout.heights?.[id] ? (
                    <Button variant="ghost" aria-label={`Fit ${panel.label} to its content`} onClick={() => setHeight(id, null)}>Auto height</Button>
                  ) : null}
                  {!panel.required ? <Button variant="ghost" aria-label={`${hidden ? 'Show' : 'Hide'} ${panel.label}`} onClick={() => toggle('hidden', id)}>{hidden ? 'Show' : 'Hide'}</Button> : null}
                </header>
              ) : null}
              {hidden ? null : (
                <>
                  {editable ? (
                    <AntButton type="text" className="cw-panel-collapse" aria-expanded={!collapsed} aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${panel.label}`} title={collapsed ? 'Expand' : 'Collapse'} onClick={() => toggle('collapsed', id)}>{collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}</AntButton>
                  ) : null}
                  {collapsed ? <div className="cw-panel-collapsed">{panel.label}</div> : (
                    <div className="cw-panel-body" data-sized={height ? 'true' : undefined} style={height ? { height } : undefined}>{panel.content}</div>
                  )}
                </>
              )}
              {editing && !hidden ? (
                <>
                  <button type="button" className="cw-resize-handle cw-resize-handle--x" aria-label={`Resize ${panel.label} width`}
                    title="Drag to resize, or use the Left and Right arrow keys"
                    onPointerDown={(event) => startResize(event, id, 'x')}
                    onKeyDown={(event) => {
                      const delta = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
                      if (!delta) return;
                      event.preventDefault();
                      const nextSpan = PANEL_SPANS[Math.max(0, Math.min(PANEL_SPANS.length - 1, spanIndex + delta))]!;
                      if (nextSpan !== panelSpan(layout, id)) setWidth(id, nextSpan);
                    }} />
                  {!collapsed ? (
                    <button type="button" className="cw-resize-handle cw-resize-handle--y" aria-label={`Resize ${panel.label} height`}
                      title="Drag to resize, or use the Up and Down arrow keys. Home fits the content."
                      onPointerDown={(event) => startResize(event, id, 'y')}
                      onKeyDown={(event) => {
                        if (event.key === 'Home') { event.preventDefault(); setHeight(id, null); return; }
                        const delta = event.key === 'ArrowUp' ? -PANEL_HEIGHT_STEP : event.key === 'ArrowDown' ? PANEL_HEIGHT_STEP : 0;
                        if (!delta) return;
                        event.preventDefault();
                        const body = event.currentTarget.closest('.cw-panel-slot')?.querySelector('.cw-panel-body') as HTMLElement | null;
                        const current = layout.heights?.[id] ?? snapPanelHeight(body?.getBoundingClientRect().height ?? 240);
                        setHeight(id, current + delta);
                      }} />
                  ) : null}
                </>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
};

/**
 * A row of tabs people can reorder. Same saved layout, shown as tabs.
 * `fixed` tabs (such as Work Space, the Project's Files area) always come first, in the given order, and never move.
 */
export function useTabOrder(layoutKey: string, tabs: PanelDefinition[], fixed: readonly string[] = []) {
  const store = useContext(LayoutContext);
  const { layout, editable, customised, reset } = usePanelLayout(layoutKey, tabs);
  const drag = useItemDrag<string>();
  const order = [...fixed.filter((id) => layout.order.includes(id)), ...layout.order.filter((id) => !fixed.includes(id))];
  const moveTo = (id: string, to: number) => {
    const from = order.indexOf(id);
    if (fixed.includes(id) || from < 0 || to < fixed.length || to >= order.length || to === from) return;
    store?.save(layoutKey, { ...layout, order: moveItem(order, from, to) });
  };
  const hidden = order.filter((id) => layout.hidden.includes(id) && !fixed.includes(id));
  const row = order.filter((id) => !hidden.includes(id));
  return {
    order: row,
    /** Tabs that wait under More. */
    hidden,
    editable,
    customised,
    reset,
    move: (id: string, delta: -1 | 1) => { const next = row[row.indexOf(id) + delta]; if (next) moveTo(id, order.indexOf(next)); },
    /** Added tabs go to the end of the row. */
    show: (id: string) => store?.save(layoutKey, { ...layout, order: [...order.filter((other) => other !== id), id], hidden: layout.hidden.filter((other) => other !== id) }),
    hide: (id: string) => { if (!fixed.includes(id)) store?.save(layoutKey, { ...layout, hidden: [...layout.hidden, id] }); },
    isFixed: (id: string) => fixed.includes(id),
    /** Drag a tab, or hold Ctrl+Shift and press an arrow key while it is focused. Fixed tabs neither move nor accept drops. */
    tabProps: (id: string) => {
      if (fixed.includes(id)) return {};
      const index = order.indexOf(id);
      return {
        ...drag.source(editable, () => [id]),
        ...drag.target(id, ([dragged]) => (dragged && dragged !== id ? 'move' : null), ([dragged]) => moveTo(dragged!, index)),
        onKeyDown: (event: React.KeyboardEvent) => {
          const delta = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
          if (!editable || !delta || !event.ctrlKey || !event.shiftKey) return;
          event.preventDefault();
          const next = row[row.indexOf(id) + delta];
          if (next) moveTo(id, order.indexOf(next));
        }
      };
    }
  };
}

export { defaultPanelLayout };
