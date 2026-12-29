import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ChatConversation, ChatParticipant } from '@cwos/domain';
import { Button } from '../components/Button';
import { ListStatus, LoadingRows } from '../components/Loading';
import { Dialog } from '../components/Overlays';
import { SegmentedControl } from '../components/SegmentedControl';
import type { ChatApi, ChatNewConversation, ChatShareItem } from './chatApi';
import { Avatar, ChatMark, referenceLabel } from './ChatParts';
import { Input, Checkbox, Button as AntButton } from 'antd';

export interface ChatDirectoryPerson { accountId: string; displayName: string; detail?: string }
export interface ChatDirectoryItem { id: string; name: string }

const message = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

/** Finds and ticks several people. */
const PeoplePicker: React.FC<{
  people: ChatDirectoryPerson[];
  selected: string[];
  onChange: (ids: string[]) => void;
}> = ({ people, selected, onChange }) => {
  const [filter, setFilter] = useState('');
  const visible = people.filter((p) => `${p.displayName} ${p.detail ?? ''}`.toLowerCase().includes(filter.trim().toLowerCase())).slice(0, 100);
  return (
    <div className="cw-chat-picker">
      <Input type="search" className="cw-chat-search" aria-label="Find people" placeholder="Find people" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <div className="cw-chat-picker-list">
        {visible.length === 0 ? <p className="cw-menu-note">{people.length ? 'No one matches.' : ALONE}</p> : visible.map((person) => (
          <Checkbox key={person.accountId} className="cw-menu-row" checked={selected.includes(person.accountId)}
            onChange={(e) => onChange(e.target.checked ? [...selected, person.accountId] : selected.filter((id) => id !== person.accountId))}>
            <Avatar name={person.displayName} size={26} />
            <span>{person.displayName}{person.detail ? <small>{person.detail}</small> : null}</span>
          </Checkbox>
        ))}
      </div>
    </div>
  );
};
const ALONE = 'No one else is in your studio yet. An Owner or Admin can invite people on the People page.';

export const NewConversationDialog: React.FC<{
  initialKind?: 'direct' | 'group' | 'project' | 'team';
  people: ChatDirectoryPerson[];
  peopleState: 'loading' | 'ready' | 'error';
  onRetryPeople: () => void;
  projects: ChatDirectoryItem[];
  teams: ChatDirectoryItem[];
  onClose: () => void;
  onCreate: (input: ChatNewConversation) => Promise<void>;
}> = ({ initialKind = 'direct', people, peopleState, onRetryPeople, projects, teams, onClose, onCreate }) => {
  const [kind, setKind] = useState<'direct' | 'group' | 'project' | 'team'>(initialKind);
  const [selected, setSelected] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const start = async (input: ChatNewConversation) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onCreate(input);
    } catch (cause) {
      setError(message(cause, 'The conversation could not be started.'));
      setBusy(false);
    }
  };
  const choices: Array<{ id: string; name: string; detail?: string; input: ChatNewConversation }> =
    kind === 'direct' ? people.map((p) => ({ id: p.accountId, name: p.displayName, detail: p.detail, input: { kind, accountId: p.accountId } }))
      : kind === 'project' ? projects.map((p) => ({ ...p, input: { kind, projectId: p.id } }))
        : kind === 'team' ? teams.map((t) => ({ ...t, input: { kind, teamId: t.id } })) : [];
  const found = choices.filter((c) => `${c.name} ${c.detail ?? ''}`.toLowerCase().includes(filter.trim().toLowerCase())).slice(0, 100);
  const find = kind === 'direct' ? 'Find people' : kind === 'project' ? 'Find a Project' : 'Find a Team';
  return (
    <Dialog open title="New conversation" onClose={onClose}>
      <SegmentedControl mode="group" ariaLabel="Conversation type" value={kind}
        onChange={(next) => { setKind(next); setSelected([]); setFilter(''); setError(''); }}
        options={[{ id: 'direct', label: 'Person' }, { id: 'group', label: 'Group' }, { id: 'project', label: 'Project' }, ...(teams.length ? [{ id: 'team' as const, label: 'Team' }] : [])]} />
      {(kind === 'direct' || kind === 'group') && peopleState !== 'ready' && people.length === 0 ? (
        <ListStatus state={peopleState} label="People" rowHeight={28} onRetry={onRetryPeople} />
      ) : kind === 'group' ? (
        <form onSubmit={(e) => { e.preventDefault(); if (selected.length && title.trim()) void start({ kind, title: title.trim(), accountIds: selected }); }} className="cw-chat-form">
          <label>Group name<Input className="cw-chat-search" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
          <PeoplePicker people={people} selected={selected} onChange={setSelected} />
          {error ? <p role="alert" className="cw-chat-notice">{error}</p> : null}
          <div className="cw-dialog-actions">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" disabled={!selected.length || !title.trim() || busy}>{busy ? 'Starting…' : 'Start'}</Button>
          </div>
        </form>
      ) : (
        // One click opens the chat. A chat that is there already is opened, not made twice.
        <div className="cw-chat-picker">
          <Input key={kind} type="search" className="cw-chat-search" aria-label={find} placeholder={find} value={filter} onChange={(e) => setFilter(e.target.value)} />
          {kind !== 'direct' ? <p className="cw-menu-note">{kind === 'project' ? 'Everyone with access to the Project can read and write here. It does not give anyone Project access.' : 'For current members of the Team.'}</p> : null}
          <div className="cw-chat-picker-list">
            {found.length === 0 ? <p className="cw-menu-note">{choices.length ? 'Nothing matches.' : kind === 'direct' ? ALONE : kind === 'project' ? 'You have no Projects yet.' : 'You are in no Team yet.'}</p> : found.map((c) => (
              <AntButton type="text" key={c.id} className="cw-menu-row" disabled={busy} onClick={() => void start(c.input)}>
                <ChatMark kind={kind} name={c.name} size={26} /><span>{c.name}{c.detail ? <small>{c.detail}</small> : null}</span>
              </AntButton>
            ))}
          </div>
          {error ? <p role="alert" className="cw-chat-notice">{error}</p> : null}
        </div>
      )}
    </Dialog>
  );
};

/** Finds existing records through the same permission-checked search the rest of the app uses. */
export const RecordPickerDialog: React.FC<{
  title: string;
  kinds?: ChatShareItem['kind'][];
  api: ChatApi;
  onClose: () => void;
  onPick: (item: ChatShareItem) => void;
}> = ({ title, kinds, api, onClose, onPick }) => {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<ChatShareItem[] | null>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    const q = query.trim();
    setError('');
    if (q.length < 2) { setItems([]); return; }
    setItems(null);
    let alive = true;
    const timer = window.setTimeout(() => {
      api.findRecords(q).then(
        (found) => { if (alive) setItems(kinds ? found.filter((i) => kinds.includes(i.kind)) : found); },
        () => { if (alive) { setItems([]); setError('Search is unavailable. Try again.'); } });
    }, 250);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [api, query, kinds]);
  return (
    <Dialog open title={title} onClose={onClose}>
      <div className="cw-chat-picker">
        <Input type="search" className="cw-chat-search" aria-label="Search" placeholder={kinds?.[0] === 'project' ? 'Project name' : 'Project, Task, Meeting, Note or file name'} value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="cw-chat-picker-list" aria-live="polite">
          {items === null ? <LoadingRows label="Searching" rowHeight={28} /> : items.length === 0
            ? <p className="cw-menu-note">{error || (query.trim().length < 2 ? 'Type at least two letters.' : 'Nothing found that you can share.')}</p>
            : items.map((item) => (
              <AntButton type="text" key={`${item.kind}:${item.id}`} className="cw-menu-row" onClick={() => onPick(item)}>
                <span>{item.label}<small>{referenceLabel(item.kind)}</small></span>
              </AntButton>
            ))}
        </div>
      </div>
      <p className="cw-menu-note">Sharing does not give anyone new access. People without access see that the item is unavailable.</p>
      <div className="cw-dialog-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button></div>
    </Dialog>
  );
};

export const ForwardDialog: React.FC<{ api: ChatApi; onClose: () => void; onForward: (conversation: ChatConversation) => Promise<void> }> = ({ api, onClose, onForward }) => {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<ChatConversation[] | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(() => {
      api.conversations({ q: query.trim() || undefined }).then(
        (page) => { if (alive) setItems(page.conversations.filter((c) => c.canPost)); },
        () => { if (alive) { setItems([]); setError('Conversations could not be loaded.'); } });
    }, query ? 250 : 0);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [api, query]);
  return (
    <Dialog open title="Forward message" onClose={onClose}>
      <div className="cw-chat-picker">
        <Input type="search" className="cw-chat-search" aria-label="Find a conversation" placeholder="Find a conversation" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="cw-chat-picker-list">
          {items === null ? <LoadingRows label="Loading conversations" rowHeight={28} /> : items.map((c) => (
            <AntButton type="text" key={c.id} className="cw-menu-row" disabled={Boolean(busy)} onClick={() => {
              setBusy(c.id);
              setError('');
              onForward(c).catch((cause: unknown) => { setError(message(cause, 'The message could not be forwarded.')); setBusy(''); });
            }}><ChatMark kind={c.kind} name={c.title} size={26} /><span>{c.title}</span></AntButton>
          ))}
        </div>
      </div>
      {error ? <p role="alert" className="cw-chat-notice">{error}</p> : null}
      <div className="cw-dialog-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button></div>
    </Dialog>
  );
};

export const ConversationDetailsDialog: React.FC<{
  api: ChatApi;
  conversation: ChatConversation;
  participants: ChatParticipant[];
  people: ChatDirectoryPerson[];
  currentAccountId: string;
  onClose: () => void;
  onChanged: () => void;
  onLeft: () => void;
}> = ({ api, conversation, participants, people, currentAccountId, onClose, onChanged, onLeft }) => {
  const [title, setTitle] = useState(conversation.title);
  const [adding, setAdding] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const present = useMemo(() => new Set(participants.map((p) => p.accountId)), [participants]);
  const run = async (change: Parameters<ChatApi['updateGroup']>[1], done: () => void) => {
    setBusy(true);
    setError('');
    try {
      await api.updateGroup(conversation.id, change);
      done();
    } catch (cause) {
      setError(message(cause, 'The group could not be changed.'));
    } finally {
      setBusy(false);
    }
  };
  const isGroup = conversation.kind === 'group';
  return (
    <Dialog open title={conversation.title} onClose={onClose}
      description={conversation.kind === 'project' ? 'People with access to this Project.' : conversation.kind === 'team' ? 'Members of this Team.' : undefined}>
      {conversation.canManage ? (
        <form className="cw-chat-form" onSubmit={(e) => {
          e.preventDefault();
          void run({ title: title.trim() !== conversation.title ? title.trim() : undefined, addAccountIds: adding }, () => { setAdding([]); onChanged(); });
        }}>
          <label>Group name<Input className="cw-chat-search" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
          <details><summary>Add people</summary>
            <PeoplePicker people={people.filter((p) => !present.has(p.accountId))} selected={adding} onChange={setAdding} />
            <p className="cw-menu-note">People you add see messages sent from now on.</p>
          </details>
          <div className="cw-dialog-actions">
            <Button variant="primary" type="submit" disabled={busy || !title.trim() || (title.trim() === conversation.title && adding.length === 0)}>Save</Button>
          </div>
        </form>
      ) : null}
      <ul className="cw-chat-people" aria-label="People">
        {participants.map((p) => (
          <li key={p.accountId}><Avatar name={p.displayName} size={28} /><span>{p.displayName}{p.accountId === currentAccountId ? ' (you)' : ''}{p.isOwner ? <small>Group owner</small> : null}</span>
            {conversation.canManage && p.accountId !== currentAccountId
              ? <Button variant="ghost" disabled={busy} aria-label={`Remove ${p.displayName}`} onClick={() => void run({ removeAccountIds: [p.accountId] }, onChanged)}>Remove</Button> : null}
          </li>
        ))}
      </ul>
      {error ? <p role="alert" className="cw-chat-notice">{error}</p> : null}
      <div className="cw-dialog-actions">
        {isGroup ? leaving
          ? <Button variant="primary" disabled={busy} onClick={() => void run({ removeAccountIds: [currentAccountId] }, onLeft)}>Leave this group</Button>
          : <Button variant="ghost" onClick={() => setLeaving(true)}>Leave group…</Button> : null}
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </div>
    </Dialog>
  );
};

export const SummariseDialog: React.FC<{
  api: ChatApi;
  conversationId: string;
  messageIds: string[];
  onClose: () => void;
  onCreateTask: (title: string) => void;
}> = ({ api, conversationId, messageIds, onClose, onCreateTask }) => {
  const [mode, setMode] = useState<'summary' | 'tasks'>('summary');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  /** Kept while a request is being retried, so it counts once. Running again after an answer is a new request. */
  const requestId = useRef(crypto.randomUUID());
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const run = async () => {
    setBusy(true);
    setError('');
    setAnswer('');
    try {
      const result = await api.summarise(conversationId, messageIds, mode, requestId.current);
      requestId.current = crypto.randomUUID();
      if (alive.current) setAnswer(result);
    } catch (cause) {
      if (alive.current) setError(message(cause, 'The AI service is unavailable.'));
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  const tasks = mode === 'tasks' ? answer.split('\n').flatMap((line) => /^\s*[-*]\s+(.+)/.exec(line)?.[1] ?? []) : [];
  return (
    <Dialog open title="Use AI on selected messages" onClose={onClose}
      description={`The text of ${messageIds.length} selected ${messageIds.length === 1 ? 'message' : 'messages'}, with sender names, will be sent to OpenAI. Nothing else in this conversation is sent.`}>
      <SegmentedControl mode="group" ariaLabel="What to do" value={mode} onChange={(next) => { setMode(next); setAnswer(''); }}
        options={[{ id: 'summary', label: 'Summarise' }, { id: 'tasks', label: 'Find tasks' }]} />
      {busy ? <LoadingRows label="Preparing your response" rowHeight={16} /> : null}
      {error ? <p role="alert" className="cw-chat-notice">{error}</p> : null}
      {tasks.length ? (
        <ul className="cw-chat-people">{tasks.map((task, i) => (
          <li key={i}><span>{task}</span><Button onClick={() => onCreateTask(task)}>Review as Task</Button></li>
        ))}</ul>
      ) : answer ? <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{answer}</p> : null}
      <div className="cw-dialog-actions">
        <Button variant="secondary" onClick={onClose}>Close</Button>
        <Button variant="primary" disabled={busy} onClick={() => void run()}>{answer ? 'Run again' : 'Send to AI'}</Button>
      </div>
    </Dialog>
  );
};
