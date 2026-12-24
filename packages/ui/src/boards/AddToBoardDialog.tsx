import React, { useEffect, useState } from 'react';
import { Select } from 'antd';
import { Button } from '../components/Button';
import { SemanticBanner } from '../components/DesignSystemPrimitives';
import { Dialog } from '../components/Overlays';
import { Field } from '../tasks/TaskParts';

export interface BoardRecord { targetKind: string; targetId: string; label: string; projectId: string | null }

/** Puts a link to an existing record on one of the person's Boards. The record stays open and unchanged (UX §20A.6). */
export const AddToBoardDialog: React.FC<{
  record: BoardRecord | null;
  loadBoards: () => Promise<Array<{ id: string; name: string }>>;
  onAdd: (boardId: string, record: BoardRecord) => Promise<'added' | 'already_there'>;
  onNewBoard: () => void;
  onClose: () => void;
}> = ({ record, loadBoards, onAdd, onNewBoard, onClose }) => {
  const [boards, setBoards] = useState<Array<{ id: string; name: string }> | null>(null);
  const [boardId, setBoardId] = useState<string>();
  const [notice, setNotice] = useState<{ tone: 'success' | 'advisory' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = React.useRef(loadBoards);
  load.current = loadBoards;
  useEffect(() => {
    if (!record) return;
    setBoards(null); setBoardId(undefined); setNotice(null);
    load.current().then(setBoards, () => setNotice({ tone: 'error', text: 'Your Boards could not be loaded.' }));
  }, [record]);
  const boardName = boards?.find((b) => b.id === boardId)?.name;
  return (
    <Dialog open={record !== null} title="Add to Board" description={record ? `${record.label}. Only a link is added.` : undefined} onClose={onClose}>
      <div data-testid="add-to-board" style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
        {notice ? <SemanticBanner tone={notice.tone} announce title={notice.text} /> : null}
        {boards?.length === 0 ? <span>You have no Boards you can change yet.</span> : (
          <Field label="Board"><Select showSearch optionFilterProp="label" aria-label="Board" placeholder="Choose a Board" loading={!boards && !notice} value={boardId} options={boards?.map((b) => ({ value: b.id, label: b.name }))} onChange={(id) => { setBoardId(id); setNotice(null); }} /></Field>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <Button variant="secondary" onClick={onClose}>{notice?.tone === 'success' ? 'Done' : 'Cancel'}</Button>
          {boards?.length === 0 ? <Button variant="primary" onClick={onNewBoard}>New Board</Button> : (
            <Button variant="primary" disabled={!boardId || busy || notice?.tone === 'success'} onClick={() => {
              setBusy(true);
              onAdd(boardId!, record!).then(
                (result) => setNotice(result === 'added' ? { tone: 'success', text: `Added to ${boardName}.` } : { tone: 'advisory', text: `${boardName} already has this item.` }),
                (cause: unknown) => setNotice({ tone: 'error', text: cause instanceof Error ? cause.message : 'It could not be added.' })
              ).finally(() => setBusy(false));
            }}>Add to Board</Button>
          )}
        </div>
      </div>
    </Dialog>
  );
};
