import React, { useState } from 'react';
import { Checkbox } from 'antd';
import { defaultPanelLayout, moveItem, type PanelDefinition, type PanelLayout } from '@cwos/domain';
import { Button } from '../components/Button';
import { MoveHandle, usePanelLayout } from '../components/CustomPanels';
import { Dialog } from '../components/Overlays';
import { useItemDrag } from '../components/useItemDrag';

/** Chooses the shortcuts on Home and their order, for this person only. Nothing changes before Save, and no shortcut gives access. */
export const CustomizeHomeDialog: React.FC<{ shortcuts: PanelDefinition[]; onClose: () => void }> = ({ shortcuts, onClose }) => {
  const { layout, save, reset } = usePanelLayout('home', shortcuts);
  const [next, setNext] = useState<PanelLayout>(layout);
  const drag = useItemDrag<string>();
  const labels = new Map(shortcuts.map((shortcut) => [shortcut.id, shortcut.label]));
  // What is on Home comes first, so the order in the list is the order there.
  const order = [...next.order.filter((id) => !next.hidden.includes(id)), ...next.order.filter((id) => next.hidden.includes(id))];
  const shown = order.length - next.hidden.length;
  const move = (id: string, to: number) => { if (to >= 0 && to < shown) setNext({ ...next, order: moveItem(order, order.indexOf(id), to) }); };
  const toggle = (id: string) => setNext({
    ...next,
    order: next.hidden.includes(id) ? moveItem(order, order.indexOf(id), shown) : order,
    hidden: next.hidden.includes(id) ? next.hidden.filter((other) => other !== id) : [...next.hidden, id]
  });
  const allSelected = next.hidden.length === 0;
  const someSelected = shown > 0 && !allSelected;
  const toggleAll = () => setNext({
    ...next,
    order,
    hidden: allSelected ? [...order] : []
  });
  const isDefault = JSON.stringify([order.slice(0, shown)]) === JSON.stringify([shortcuts.filter((shortcut) => !shortcut.defaultHidden).map((shortcut) => shortcut.id)]);
  return (
    <Dialog open title="Customize Home" description="Choose what stands on your Home, and drag to change the order. Only you see this." onClose={onClose}>
      <div style={{ paddingBottom: 8, marginBottom: 4, borderBottom: '1px solid var(--cw-border-subtle)' }}>
        <Checkbox data-testid="home-select-all" checked={allSelected} indeterminate={someSelected} onChange={toggleAll}>
          Select all ({shown}/{order.length})
        </Checkbox>
      </div>
      <ul className="cw-home-choices" data-testid="home-choices">
        {order.map((id, index) => {
          const on = !next.hidden.includes(id);
          return (
            <li key={id} data-on={on} {...(on ? drag.target(id, ([dragged]) => (dragged && dragged !== id ? 'move' : null), ([dragged]) => move(dragged!, index)) : {})}>
              <Checkbox checked={on} onChange={() => toggle(id)}>{labels.get(id)}</Checkbox>
              {on ? <MoveHandle label={labels.get(id)!} drag={drag.source(true, () => [id])} onMove={(delta) => move(id, index + delta)} /> : null}
            </li>
          );
        })}
      </ul>
      <div className="cw-dialog-actions">
        <span style={{ marginInlineEnd: 'auto' }}><Button variant="ghost" disabled={isDefault} onClick={() => setNext(defaultPanelLayout(shortcuts))}>Reset</Button></span>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={() => { if (isDefault) reset(); else save({ ...next, order }); onClose(); }}>Save</Button>
      </div>
    </Dialog>
  );
};
