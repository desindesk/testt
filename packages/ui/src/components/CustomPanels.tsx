import React, { createContext, useContext, useRef, useState } from 'react';
import { defaultPanelLayout, moveItem, resolvePanelLayout, type PanelDefinition, type PanelLayout } from '@cwos/domain';
import { Button } from './Button';
import { ChevronDown, ChevronRight, DragHandleIcon } from './Icons';
import { useItemDrag } from './useItemDrag';
import { useWorkspaceShortcut, workspaceShortcutLabel } from './workspaceShortcuts';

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
    toggle,
    move: (id: string, to: number) => save({ ...layout, order: moveItem(layout.order, layout.order.indexOf(id), to) }),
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
 * during normal work, and the default layout is always one click away.
 */
export const CustomPanels: React.FC<{ layoutKey: string; panels: CustomPanel[] }> = ({ layoutKey, panels }) => {
  const { layout, editable, customised, toggle, move, reset } = usePanelLayout(layoutKey, panels);
  const [editing, setEditing] = useState(false);
  const drag = useItemDrag<string>();
  const status = useRef<HTMLSpanElement>(null);
  useWorkspaceShortcut('customiseLayout', editable, () => setEditing((current) => !current));
  const byId = new Map(panels.map((panel) => [panel.id, panel]));
  const moveTo = (id: string, to: number) => {
    if (to < 0 || to >= layout.order.length) return;
    move(id, to);
    if (status.current) status.current.textContent = `${byId.get(id)?.label} moved to position ${to + 1} of ${layout.order.length}`;
  };
  return (
    <div className="cw-panels" data-editing={editing} data-testid={`panels-${layoutKey}`}>
      {editable ? (
        <div className="cw-panels-bar">
          <span ref={status} className="cw-sr-only" role="status" />
          {editing && customised ? <Button size="sm" variant="ghost" onClick={reset}>Restore default layout</Button> : null}
          <Button size="sm" variant={editing ? 'primary' : 'ghost'} aria-pressed={editing} title={workspaceShortcutLabel('customiseLayout')} onClick={() => setEditing(!editing)}>
            {editing ? 'Done' : 'Customise layout'}
          </Button>
        </div>
      ) : null}
      <div className="cw-panels-grid">
        {layout.order.map((id, index) => {
          const panel = byId.get(id);
          if (!panel) return null;
          const hidden = layout.hidden.includes(id);
          if (hidden && !editing) return null;
          const collapsed = layout.collapsed.includes(id);
          return (
            <section key={id} aria-label={panel.label} data-testid={`panel-${id}`} className="cw-panel-slot" data-half={layout.half.includes(id)} data-hidden={hidden}
              {...(editing ? drag.target(id, ([dragged]) => (dragged && dragged !== id ? 'move' : null), ([dragged]) => moveTo(dragged!, index)) : {})}>
              {editing ? (
                <header className="cw-panel-tools">
                  <MoveHandle label={panel.label} drag={drag.source(true, () => [id])} onMove={(delta) => moveTo(id, index + delta)} />
                  <strong>{panel.label}</strong>
                  <Button size="sm" variant="ghost" aria-label={`${layout.half.includes(id) ? 'Use full width for' : 'Use half width for'} ${panel.label}`} onClick={() => toggle('half', id)}>{layout.half.includes(id) ? 'Full width' : 'Half width'}</Button>
                  {!panel.required ? <Button size="sm" variant="ghost" aria-label={`${hidden ? 'Show' : 'Hide'} ${panel.label}`} onClick={() => toggle('hidden', id)}>{hidden ? 'Show' : 'Hide'}</Button> : null}
                </header>
              ) : null}
              {hidden ? null : (
                <>
                  {editable ? (
                    <button type="button" className="cw-panel-collapse" aria-expanded={!collapsed} aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${panel.label}`}
                      title={collapsed ? 'Expand' : 'Collapse'} onClick={() => toggle('collapsed', id)}>{collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}</button>
                  ) : null}
                  {collapsed ? <div className="cw-panel-collapsed">{panel.label}</div> : panel.content}
                </>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};

/** A row of tabs people can reorder. Same saved layout, shown as tabs. */
export function useTabOrder(layoutKey: string, tabs: PanelDefinition[]) {
  const { layout, editable, customised, move, reset } = usePanelLayout(layoutKey, tabs);
  const drag = useItemDrag<string>();
  const moveTo = (id: string, to: number) => { if (to >= 0 && to < layout.order.length) move(id, to); };
  return {
    order: layout.order,
    customised,
    reset,
    /** Drag a tab, or hold Ctrl+Shift and press an arrow key while it is focused. */
    tabProps: (id: string) => {
      const index = layout.order.indexOf(id);
      return {
        ...drag.source(editable, () => [id]),
        ...drag.target(id, ([dragged]) => (dragged && dragged !== id ? 'move' : null), ([dragged]) => moveTo(dragged!, index)),
        onKeyDown: (event: React.KeyboardEvent) => {
          const delta = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
          if (!editable || !delta || !event.ctrlKey || !event.shiftKey) return;
          event.preventDefault();
          moveTo(id, index + delta);
        }
      };
    }
  };
}

export { defaultPanelLayout };
