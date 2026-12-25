import React, { useEffect, useState } from 'react';
import { Button, Dialog, formatDateTime, ListStatus, type ComposerRecord, type ListLoadState } from '@cwos/ui';
import { Checkbox, Input, Select } from 'antd';
import { webApiClient, type SearchEvidence } from '../api/client';
import { groupOf, KIND_NAMES, RESULT_GROUPS, ResultIcon, type ResultGroup } from './searchResults';

const ATTACHABLE = new Set(['project', 'project_note', 'task', 'meeting', 'event', 'reminder', 'file_metadata', 'person_contact', 'company_contact', 'member', 'team', 'personal_board']);
const MOST = 10;

/** Chooses records for a question. The server lists only what this person may open, and reads each one again when the question is sent. */
export function AttachFromWorkspace({ projectName, onAttach, onClose }: {
  projectName: (projectId: string) => string | undefined;
  onAttach: (records: ComposerRecord[], items: SearchEvidence[]) => void;
  onClose: () => void;
}) {
  const [find, setFind] = useState('');
  const [group, setGroup] = useState<ResultGroup | 'all'>('all');
  const [items, setItems] = useState<SearchEvidence[]>([]);
  const [state, setState] = useState<ListLoadState>('loading');
  const [attempt, setAttempt] = useState(0);
  const [chosen, setChosen] = useState<Map<string, SearchEvidence>>(new Map());
  useEffect(() => {
    const reading = new AbortController();
    const timer = window.setTimeout(() => webApiClient.listAttachable(find.trim(), reading.signal).then(
      ({ evidence }) => { if (!reading.signal.aborted) { setItems(evidence.filter((item) => ATTACHABLE.has(item.sourceType ?? ''))); setState('ready'); } },
      () => { if (!reading.signal.aborted) setState('error'); }), find ? 200 : 0);
    return () => { window.clearTimeout(timer); reading.abort(); };
  }, [find, attempt]);
  const about = (item: SearchEvidence) => [KIND_NAMES[item.sourceType ?? ''], item.projectId && item.sourceType !== 'project' ? projectName(item.projectId) : undefined, item.startsAt ? formatDateTime(item.startsAt) : undefined].filter(Boolean).join(' · ');
  const visible = items.filter((item) => group === 'all' || groupOf(item) === group);
  return (
    <Dialog open title="Attach from Workspace" onClose={onClose}>
      <div className="cw-chat-picker" data-testid="attach-from-workspace">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Input type="search" allowClear autoFocus style={{ flex: '1 1 200px' }} aria-label="Search your workspace" placeholder="Search your workspace" value={find} onChange={(event) => setFind(event.target.value)} />
          <Select aria-label="Kind" style={{ flex: '0 1 190px' }} value={group} onChange={(value: ResultGroup | 'all') => setGroup(value)} options={[{ value: 'all', label: 'Everything' }, ...RESULT_GROUPS.filter((name) => name !== 'Other').map((name) => ({ value: name, label: name }))]} />
        </div>
        <div className="cw-chat-picker-list">
          {state !== 'ready' ? <ListStatus state={state} label="Your workspace" onRetry={() => { setState('loading'); setAttempt(attempt + 1); }} />
            : visible.length === 0 ? <p className="cw-menu-note">{find ? 'Nothing you can open has these words.' : 'There is nothing to attach yet.'}</p>
            : visible.map((item) => (
              <Checkbox key={item.sourceRecordId} checked={chosen.has(item.sourceRecordId)} disabled={!chosen.has(item.sourceRecordId) && chosen.size >= MOST} onChange={(event) => setChosen((now) => {
                const next = new Map(now);
                if (event.target.checked) next.set(item.sourceRecordId, item); else next.delete(item.sourceRecordId);
                return next;
              })}><span className="cw-attach-row"><ResultIcon item={item} /><span>{item.sourceTitle ?? 'Untitled'}<small>{about(item)}</small></span></span></Checkbox>
            ))}
        </div>
      </div>
      <div className="cw-dialog-actions">
        <span role="status" style={{ marginInlineEnd: 'auto', color: 'var(--cw-text-secondary)' }}>{chosen.size ? `${chosen.size} chosen${chosen.size >= MOST ? ', which is the most' : ''}` : ''}</span>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={!chosen.size} onClick={() => onAttach([...chosen.values()].map((item) => ({ kind: item.sourceType!, id: item.sourceRecordId, name: item.sourceTitle ?? 'Untitled', about: about(item), projectId: item.projectId })), [...chosen.values()])}>Attach</Button>
      </div>
    </Dialog>
  );
}
