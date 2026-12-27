import React, { useEffect, useState } from 'react';
import { Checkbox, Input } from 'antd';
import { BOARD_BROWSE_CATEGORIES } from '@cwos/domain';
import { Button } from '../components/Button';
import { SearchIcon } from '../components/Icons';
import { LoadingRows } from '../components/Loading';
import { Dialog } from '../components/Overlays';
import type { BoardPickerItem } from './BoardsWorkspace';

const keyOf = (item: BoardPickerItem) => `${item.targetKind}:${item.targetId}`;

/** Tick several records of any kind, then add them together (UX-132). Lists only what this person may open. */
export const RecordPicker: React.FC<{
  browse: (params: { category?: string; q?: string }) => Promise<BoardPickerItem[]>;
  onAdd: (records: BoardPickerItem[]) => Promise<void>;
  onClose: () => void;
}> = ({ browse, onAdd, onClose }) => {
  const [category, setCategory] = useState<string>(BOARD_BROWSE_CATEGORIES[0]);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<BoardPickerItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<BoardPickerItem[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    setItems(null);
    setFailed(false);
    const timer = window.setTimeout(() => browse({ category, q: query }).then((next) => { if (current) setItems(next); }, () => { if (current) setFailed(true); }), query ? 200 : 0);
    return () => { current = false; window.clearTimeout(timer); };
  }, [category, query, browse]);
  return (
    <Dialog open width={720} title="Add records" description="A link is added. The record itself stays where it is, and nobody gets access through the Board." onClose={onClose}>
      <Input prefix={<SearchIcon size={14} />} allowClear aria-label={`Search ${category}`} placeholder={`Search ${category}`} value={query} onChange={(e) => setQuery(e.target.value)} />
      <div role="group" aria-label="Kind of record" style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {BOARD_BROWSE_CATEGORIES.map((name) => <Button key={name} variant={category === name ? 'secondary' : 'ghost'} aria-pressed={category === name} onClick={() => setCategory(name)}>{name}</Button>)}
      </div>
      <div className="cw-record-list" data-testid="record-picker-list">
        {failed ? <p role="alert">The records could not be loaded. Choose the kind again.</p> : !items ? <LoadingRows label="Loading records" /> : items.length === 0 ? <p>Nothing here that you can add.</p> : items.map((item) => (
          <Checkbox key={keyOf(item)} checked={chosen.some((c) => keyOf(c) === keyOf(item))} onChange={(e) => setChosen((prev) => (e.target.checked ? [...prev, item] : prev.filter((c) => keyOf(c) !== keyOf(item))))}>
            {item.label}{item.subtitle ? <span className="cw-result-place"> {item.subtitle}</span> : null}
          </Checkbox>
        ))}
      </div>
      <div className="cw-dialog-actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={!chosen.length || busy} onClick={() => { setBusy(true); void onAdd(chosen).finally(() => setBusy(false)); }}>{chosen.length ? `Add ${chosen.length}` : 'Add'}</Button>
      </div>
    </Dialog>
  );
};
