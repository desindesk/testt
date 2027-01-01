import { AboutLabel } from '../shell/AboutCard';
import { formatDateTime } from '../components/dateTime';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CHAT_EDIT_WINDOW_MS, chatDeliveryState,
  type ChatAttachment, type ChatCapabilities, type ChatConversation, type ChatMessage
} from '@cwos/domain';
import { Button } from '../components/Button';
import { ArchiveIcon, ArrowLeft, ChatIcon, GroupIcon, LinkIcon, PinnedIcon, PlusIcon, ProjectTileIcon, ReplyIcon } from '../components/Icons';
import { ListStatus, LoadingRows } from '../components/Loading';
import { ConfirmDialog, ContextMenu, contextMenuKeyboardAnchor, isEditableContextTarget, PopoverMenu, triggerUniversalRefresh, type MenuItem } from '../components/Overlays';
import { SegmentedControl } from '../components/SegmentedControl';
import { useWorkspaceShortcut, workspaceShortcutLabel } from '../components/workspaceShortcuts';
import { CreatePanel, type TaskCreateInput } from '../tasks/TasksWorkspace';
import type { TaskMemberOption, TaskProjectOption, TaskTeamOption } from '../tasks/TaskParts';
import type { ChatApi, ChatOutgoing, ChatSearchResult, ChatShareItem } from './chatApi';
import { ChatComposer } from './ChatComposer';
import {
  ConversationDetailsDialog, ForwardDialog, NewConversationDialog, RecordPickerDialog, SummariseDialog,
  type ChatDirectoryItem, type ChatDirectoryPerson
} from './ChatDialogs';
import {
  AttachmentChip, ChatMark, MessageText, QUICK_REACTIONS, canEditMessage, dayLabel, fileSize, isImageAttachment, listTime, referenceLabel, timeLabel
} from './ChatParts';
import { useChatTimeline } from './useChatTimeline';
import { Checkbox, Input, Tooltip, Button as AntButton } from 'antd';

export interface ChatWorkspaceProps {
  api: ChatApi;
  currentAccountId: string;
  /** Two panes when there is room, one at a time on a phone. */
  narrow: boolean;
  isOffline: boolean;
  readOnly: boolean;
  externalLinks: boolean;
  selected: { conversationId: string; messageId: string | null } | null;
  /** `replace` leaves no step for Back, for what the page opened by itself. */
  onSelect: (selection: { conversationId: string; messageId: string | null } | null, how?: 'push' | 'replace') => void;
  /** Leaves Chat. It stands beside the title, so Chat has one row at the top. */
  onBack: () => void;
  /** Where uploads are turned on. Used only for someone who may do that. */
  onOpenUploadSettings: () => void;
  people: ChatDirectoryPerson[];
  peopleState: 'loading' | 'ready' | 'error';
  onRetryPeople: () => void;
  projects: ChatDirectoryItem[];
  teams: ChatDirectoryItem[];
  task: { members: TaskMemberOption[]; teams: TaskTeamOption[]; projects: TaskProjectOption[]; create: (input: TaskCreateInput) => Promise<void> };
  onOpenRecord: (attachment: ChatAttachment) => void;
  onOpenProject: (projectId: string) => void;
  onOpenLink: (url: string) => boolean;
}

const sortConversations = (items: ChatConversation[]) =>
  [...items].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.lastMessageAt.localeCompare(a.lastMessageAt));
const LONG_PRESS_MS = 500;
type ChatFilter = 'all' | ChatConversation['kind'];
const FILTERS: Array<{ id: ChatFilter; label: string }> = [
  { id: 'all', label: 'All' }, { id: 'direct', label: 'People' }, { id: 'group', label: 'Groups' }, { id: 'project', label: 'Projects' }, { id: 'team', label: 'Teams' }
];

const ABOUT_FILTER = { all: 'chat_all', direct: 'chat_direct', group: 'chat_group', project: 'chat_project', team: 'chat_team' } as const;

/** Opens a context menu by right click, keyboard or long press. */
function useContextTrigger<T>(open: (target: T, x: number, y: number) => void) {
  const timer = useRef<number | undefined>(undefined);
  const pressed = useRef(false);
  const clear = () => window.clearTimeout(timer.current);
  useEffect(() => clear, []);
  return (target: T) => ({
    onContextMenu: (event: React.MouseEvent) => {
      // Keep the browser menu for links and selected text.
      if ((event.target as Element).closest('a') || window.getSelection()?.toString()) return;
      event.preventDefault();
      open(target, event.clientX, event.clientY);
    },
    onTouchStart: (event: React.TouchEvent) => {
      clear();
      pressed.current = false;
      const touch = event.touches[0];
      if (!touch || event.touches.length !== 1) return;
      const { clientX, clientY } = touch;
      timer.current = window.setTimeout(() => { pressed.current = true; open(target, clientX, clientY); }, LONG_PRESS_MS);
    },
    onTouchMove: clear,
    onTouchCancel: clear,
    onTouchEnd: (event: React.TouchEvent) => {
      clear();
      if (pressed.current && event.cancelable) event.preventDefault();
    }
  });
}

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = (props) => {
  const { api, narrow, selected, onSelect, isOffline, readOnly } = props;
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error' | 'offline'>('loading');
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [chatAreaMenu, setChatAreaMenu] = useState<{ x: number; y: number } | null>(null);
  const [archived, setArchived] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ conversations: ChatConversation[]; messages: ChatSearchResult[] } | null>(null);
  const [creatingKind, setCreatingKind] = useState<'direct' | 'group' | 'project' | 'team' | null>(null);
  const [quickBusy, setQuickBusy] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ item: ChatConversation; x: number; y: number } | null>(null);
  const [capabilities, setCapabilities] = useState<ChatCapabilities | null>(null);
  const [open, setOpen] = useState<ChatConversation | null>(null);
  const [error, setError] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const searching = query.trim().length > 0;

  const load = useCallback(async () => {
    setLoadState('loading');
    try {
      const page = await api.conversations({ archived });
      setConversations(page.conversations);
      setCursor(page.nextCursor);
      setLoadState('ready');
    } catch {
      setLoadState(isOffline ? 'offline' : 'error');
    }
  }, [api, archived, isOffline]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!isOffline) void api.capabilities().then(setCapabilities, () => undefined); }, [api, isOffline]);

  const selectedId = selected?.conversationId ?? null;
  useEffect(() => {
    if (!selectedId) { setOpen(null); return; }
    let alive = true;
    const listed = conversations.find((c) => c.id === selectedId);
    if (listed) setOpen(listed);
    else api.conversation(selectedId).then((c) => { if (alive) setOpen(c); }, () => {
      if (alive) { setError('This conversation is unavailable.'); onSelect(null); }
    });
    return () => { alive = false; };
    // Live changes arrive through the subscription below.
  }, [selectedId, api]);

  useEffect(() => api.subscribe((event) => {
    if (event.type !== 'conversation') return;
    const { conversation, conversationId } = event;
    setConversations((current) => {
      const rest = current.filter((c) => c.id !== conversationId);
      return conversation && conversation.archived === archived ? sortConversations([...rest, conversation]) : rest;
    });
    setOpen((current) => (current?.id === conversationId ? conversation ?? current : current));
  }), [api, archived]);

  useEffect(() => {
    const q = query.trim();
    if (!q) { setResults(null); return; }
    let alive = true;
    const timer = window.setTimeout(() => {
      Promise.all([api.conversations({ q }), api.search(q)]).then(
        ([page, messages]) => { if (alive) setResults({ conversations: page.conversations, messages }); },
        () => { if (alive) { setResults({ conversations: [], messages: [] }); setError('Search is unavailable. Check your connection.'); } });
    }, 250);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [api, query]);

  const change = (item: ChatConversation, state: Parameters<ChatApi['setState']>[1]) => {
    setError('');
    api.setState(item.id, state).catch(() => setError('The conversation could not be changed.'));
  };
  const menuItems = (item: ChatConversation): MenuItem[] => [
    ...(item.unreadCount ? [{ id: 'read', label: 'Mark as read', onSelect: () => void api.acknowledge(item.id, { readSeq: item.lastSeq }).catch(() => undefined) }] : []),
    { id: 'pin', label: item.pinned ? 'Unpin' : 'Pin to the top', onSelect: () => change(item, { pinned: !item.pinned }) },
    { id: 'mute', label: item.muted ? 'Unmute' : 'Mute', onSelect: () => change(item, { muted: !item.muted }) },
    { id: 'archive', label: item.archived ? 'Unarchive' : 'Archive', onSelect: () => change(item, { archived: !item.archived }) }
  ];
  const trigger = useContextTrigger<ChatConversation>((item, x, y) => setMenu({ item, x, y }));

  useWorkspaceShortcut('newConversation', !readOnly && !isOffline && !creatingKind, () => setCreatingKind('direct'));
  useWorkspaceShortcut('searchChat', true, () => { if (narrow) onSelect(null); requestAnimationFrame(() => searchInput.current?.focus()); });

  const inFilter = (c: ChatConversation) => archived || filter === 'all' || c.kind === filter;
  // What someone pinned is always there, whatever the filter.
  const pinned = archived ? [] : conversations.filter((c) => c.pinned);
  const recent = conversations.filter((c) => (archived || !c.pinned) && inFilter(c));
  const none = loadState === 'ready' && conversations.length === 0 && !archived;
  // shortcut: counts the conversations loaded so far, newest first; ask the server for a count by kind when studios have many.
  const unread = (kind: ChatFilter) => conversations.reduce((sum, c) => sum + (!c.muted && (kind === 'all' || c.kind === kind) ? c.unreadCount : 0), 0);
  const loadMore = async () => {
    if (!cursor) return;
    const page = await api.conversations({ cursor, archived });
    setConversations((current) => sortConversations([...new Map([...current, ...page.conversations].map((c) => [c.id, c])).values()]));
    setCursor(page.nextCursor);
  };

  // A filter is empty only when nothing older matches it either.
  const lookFurther = loadState === 'ready' && !searching && recent.length === 0 && cursor;
  useEffect(() => { if (lookFurther) void loadMore().catch(() => setError('More conversations could not be loaded.')); }, [lookFurther]);
  // Beside the list there is always a chat to read: the last one that was written in. One with something unread stays closed,
  // so nothing counts as read before the person chose it.
  const lastTalk = narrow || selectedId || archived || searching || loadState !== 'ready' ? undefined
    : conversations.filter((c) => c.lastMessage && !c.unreadCount).reduce<ChatConversation | undefined>((last, c) => (!last || c.lastMessageAt > last.lastMessageAt ? c : last), undefined)?.id;
  useEffect(() => { if (lastTalk) onSelect({ conversationId: lastTalk, messageId: null }, 'replace'); }, [lastTalk]);
  const showArchived = (next: boolean) => { setConversations([]); setCursor(null); setArchived(next); };
  const canStart = !readOnly && !isOffline;
  const otherPeople = useMemo(() => props.people.filter((p) => p.accountId !== props.currentAccountId), [props.people, props.currentAccountId]);
  const startDirectQuick = async (input: Parameters<ChatApi['create']>[0], key: string) => {
    if (quickBusy || !canStart) return;
    setQuickBusy(key);
    setError('');
    try {
      const created = await api.create(input);
      setConversations((current) => sortConversations([...current.filter((c) => c.id !== created.id), created]));
      onSelect({ conversationId: created.id, messageId: null });
    } catch {
      setError('The conversation could not be started.');
    } finally {
      setQuickBusy(null);
    }
  };
  const start = none ? (
    <div className="cw-chat-welcome" data-testid="chat-welcome">
      <div className="cw-chat-welcome-icon" aria-hidden="true">
        <ChatIcon size={24} />
      </div>
      <h2>Studio Chat</h2>
      <p className="cw-chat-welcome-lead">No chats yet. Write to someone in your studio.</p>
      {canStart ? (
        <div className="cw-chat-welcome-actions">
          <Button variant="primary" onClick={() => setCreatingKind('direct')}>Message a person</Button>
          <Button variant="secondary" onClick={() => setCreatingKind('group')}>New group</Button>
          <Button variant="secondary" onClick={() => setCreatingKind('project')}>Project chat</Button>
        </div>
      ) : null}
      <ul className="cw-chat-welcome-guide" aria-label="What you can do in Chat">
        <li>
          <span className="cw-chat-welcome-guide-icon" aria-hidden="true"><GroupIcon size={16} /></span>
          <div>
            <strong>Direct &amp; group messages</strong>
            <span>Private conversations visible only to the people you invite.</span>
          </div>
        </li>
        <li>
          <span className="cw-chat-welcome-guide-icon" aria-hidden="true"><ProjectTileIcon size={16} /></span>
          <div>
            <strong>Project &amp; Team threads</strong>
            <span>Discuss active work with everyone who already has Project or Team access.</span>
          </div>
        </li>
        <li>
          <span className="cw-chat-welcome-guide-icon" aria-hidden="true"><LinkIcon size={15} /></span>
          <div>
            <strong>Share workspace records</strong>
            <span>Reference Projects, Files, Tasks, Notes, or Meetings right inside a message.</span>
          </div>
        </li>
      </ul>
      {canStart && (otherPeople.length > 0 || props.projects.length > 0) ? (
        <div className="cw-chat-welcome-quick">
          <span className="cw-chat-welcome-quick-label">Quick start</span>
          <div className="cw-chat-welcome-quick-list">
            {otherPeople.slice(0, 3).map((person) => (
              <AntButton
                key={person.accountId}
                size="small"
                loading={quickBusy === `p:${person.accountId}`}
                disabled={Boolean(quickBusy)}
                onClick={() => void startDirectQuick({ kind: 'direct', accountId: person.accountId }, `p:${person.accountId}`)}
              >
                {person.displayName}
              </AntButton>
            ))}
            {props.projects.slice(0, Math.max(0, 3 - Math.min(otherPeople.length, 3))).map((project) => (
              <AntButton
                key={project.id}
                size="small"
                loading={quickBusy === `proj:${project.id}`}
                disabled={Boolean(quickBusy)}
                onClick={() => void startDirectQuick({ kind: 'project', projectId: project.id }, `proj:${project.id}`)}
              >
                {project.name}
              </AntButton>
            ))}
          </div>
        </div>
      ) : canStart && props.peopleState === 'ready' && otherPeople.length === 0 ? (
        <p className="cw-chat-welcome-hint">Tip: Invite teammates from the People page to start direct or group chats.</p>
      ) : null}
    </div>
  ) : null;

  const row = (item: ChatConversation) => (
    <button key={item.id} type="button" data-testid="chat-conversation" className="cw-chat-row cw-virtual-row" aria-current={item.id === selectedId ? 'true' : undefined}
      aria-label={`${item.title}${item.unreadCount ? `, ${item.unreadCount} unread` : ''}${item.muted ? ', muted' : ''}`}
      onClick={() => { setQuery(''); onSelect({ conversationId: item.id, messageId: null }); }}
      onKeyDown={(event) => { const at = contextMenuKeyboardAnchor(event); if (at) setMenu({ item, ...at }); }} {...trigger(item)}>
      <ChatMark kind={item.kind} name={item.title} />
      <span className="cw-chat-row-text">
        <span className="cw-chat-row-top"><span className="cw-chat-row-title">{item.title}</span><time dateTime={item.lastMessageAt}>{listTime(item.lastMessageAt)}</time></span>
        <span className="cw-chat-row-top">
          <span className="cw-chat-row-preview">{item.lastMessage ? `${item.lastMessage.mine ? 'You: ' : item.kind === 'direct' ? '' : `${item.lastMessage.senderName}: `}${item.lastMessage.excerpt}` : item.kind === 'project' ? 'Project conversation' : item.kind === 'team' ? 'Team conversation' : 'No messages yet'}</span>
          {item.muted ? <span className="cw-chat-row-flag">Muted</span> : null}
          {item.pinned ? <PinnedIcon size={12} /> : null}
          {item.unreadCount ? <span className="cw-chat-badge" data-muted={item.muted}>{item.unreadCount > 99 ? '99+' : item.unreadCount}</span> : null}
        </span>
      </span>
    </button>
  );

  return (
    <div
      className="cw-chat"
      data-testid="chat-workspace"
      data-view={narrow ? (open ? 'conversation' : 'list') : 'split'}
      onContextMenu={(event) => {
        if (event.defaultPrevented || isEditableContextTarget(event.target)) return;
        if (event.target instanceof Element && event.target.closest('button, a, [role="menuitem"], .cw-chat-row, .cw-chat-message')) return;
        event.preventDefault();
        event.stopPropagation();
        setChatAreaMenu({ x: event.clientX, y: event.clientY });
      }}
    >
      <ContextMenu
        open={Boolean(chatAreaMenu)}
        x={chatAreaMenu?.x ?? 0}
        y={chatAreaMenu?.y ?? 0}
        ariaLabel="Chat workspace actions"
        onClose={() => setChatAreaMenu(null)}
        items={[
          ...(canStart ? [
            { id: 'chat-ctx-new', group: 'create', label: 'New Conversation', icon: <PlusIcon size={14} />, onSelect: () => { setChatAreaMenu(null); setCreatingKind('direct'); } },
            { id: 'chat-ctx-group', group: 'create', label: 'New Group Chat', icon: <GroupIcon size={14} />, onSelect: () => { setChatAreaMenu(null); setCreatingKind('group'); } }
          ] : []),
          { id: 'chat-ctx-search', group: 'nav', label: 'Search Conversations', onSelect: () => { setChatAreaMenu(null); searchInput.current?.focus(); } },
          { id: 'chat-ctx-archived', group: 'nav', label: archived ? 'All Chats' : 'Archived Chats', icon: <ArchiveIcon size={14} />, onSelect: () => { setChatAreaMenu(null); showArchived(!archived); } },
          { id: 'chat-ctx-refresh', group: 'refresh', label: 'Refresh', hint: 'F5', onSelect: () => { setChatAreaMenu(null); triggerUniversalRefresh(() => void load()); } }
        ]}
      />
      <aside className="cw-chat-list" aria-label="Conversations">
        <header>
          {archived ? (
            <AntButton type="text" className="cw-icon-button" aria-label="Back to all chats" title="Back to all chats" onClick={() => showArchived(false)}><ArrowLeft size={16} /></AntButton>
          ) : null}
          <h1>{archived ? 'Archived chats' : 'Chat'}</h1>
          {!archived ? (
            <>
              <Button variant="primary" disabled={!canStart} title={`New conversation (${workspaceShortcutLabel('newConversation')})`} onClick={() => setCreatingKind('direct')}>
                <PlusIcon size={13} /> New
              </Button>
              <Tooltip title="Archived chats">
                <AntButton type="text" className="cw-icon-button" data-testid="chat-archived-button" aria-label="Archived chats" icon={<ArchiveIcon size={16} />} onClick={() => showArchived(true)} />
              </Tooltip>
            </>
          ) : null}
        </header>
        <Input ref={(field) => { searchInput.current = field?.input ?? null; }} type="search" className="cw-chat-search" aria-label="Search conversations and messages" placeholder="Search conversations and messages"
          title={workspaceShortcutLabel('searchChat')} value={query} onChange={(e) => { setError(''); setQuery(e.target.value); }}
          onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery(''); } }} />
        {!searching && !archived && !none ? (
          <SegmentedControl mode="group" size="sm" className="cw-chat-filters" ariaLabel="Show chats" value={filter} onChange={setFilter}
            options={FILTERS.map(({ id, label }) => {
              const count = unread(id);
              return { id, ariaLabel: count ? `${label}, ${count} unread` : label, testId: `chat-filter-${id}`, label: <><AboutLabel id={ABOUT_FILTER[id]}>{label}</AboutLabel>{count ? <b>{count > 99 ? '99+' : count}</b> : null}</> };
            })} />
        ) : null}
        {error ? <p role="alert" className="cw-chat-notice">{error}</p> : null}
        <div className="cw-chat-scroll">
          {searching ? results === null ? <LoadingRows label="Searching Chat" rowHeight={48} /> : (
            <>
              {results.conversations.length ? <h2>Conversations</h2> : null}
              {results.conversations.map(row)}
              {results.messages.length ? <h2>Messages</h2> : null}
              {results.messages.map((hit) => (
                <AntButton type="text" key={hit.messageId} className="cw-chat-row" data-testid="chat-search-hit" onClick={() => onSelect({ conversationId: hit.conversationId, messageId: hit.messageId })}>
                  <span className="cw-chat-row-text">
                    <span className="cw-chat-row-top"><span className="cw-chat-row-title">{hit.conversationTitle}</span><time dateTime={hit.createdAt}>{listTime(hit.createdAt)}</time></span>
                    <span className="cw-chat-row-preview">{hit.senderName}: {hit.excerpt}</span>
                  </span>
                </AntButton>
              ))}
              {!results.conversations.length && !results.messages.length ? <p className="cw-menu-note">Nothing found.</p> : null}
            </>
          ) : conversations.length === 0 && loadState !== 'ready' ? (
            <ListStatus state={loadState} label="Conversations" rowHeight={48} onRetry={() => void load()} />
          ) : (
            <>
              {pinned.length ? <section aria-label="Pinned chats"><h2>Pinned</h2>{pinned.map(row)}</section> : null}
              {pinned.length && recent.length ? <h2>Recent</h2> : null}
              {recent.map(row)}
              {none ? narrow ? <div className="cw-chat-empty">{start}</div> : (
                <div className="cw-chat-list-empty">
                  <ChatIcon size={20} />
                  <strong>No conversations yet</strong>
                  <span>Click + New above to message a teammate, create a group, or open a Project chat.</span>
                </div>
              )
                : recent.length === 0 && !cursor && (archived || filter !== 'all') ? <p className="cw-menu-note">{archived ? 'No archived chats.' : `No ${pinned.length ? 'other ' : ''}chats here yet. Choose New to start one.`}</p> : null}
              {cursor ? <Button variant="ghost" onClick={() => void loadMore().catch(() => setError('More conversations could not be loaded.'))}>Show more</Button> : null}
            </>
          )}
        </div>
      </aside>
      {open && open.id === selectedId ? (
        <ConversationPane key={open.id} {...props} conversation={open} messageId={selected?.messageId ?? null} capabilities={capabilities} listMenu={menuItems(open)} />
      ) : !narrow ? (
        <section className="cw-chat-empty">
          {start ?? (loadState === 'ready' ? (
            <div className="cw-chat-welcome cw-chat-welcome--compact">
              <div className="cw-chat-welcome-icon" aria-hidden="true"><ChatIcon size={22} /></div>
              <h2>Select a conversation</h2>
              <p className="cw-chat-welcome-lead">Choose a chat from the list, or start a new one.</p>
              {canStart ? <Button variant="primary" onClick={() => setCreatingKind('direct')}>New conversation</Button> : null}
            </div>
          ) : null)}
        </section>
      ) : null}
      {menu ? <ContextMenu open x={menu.x} y={menu.y} ariaLabel={`Actions for ${menu.item.title}`} items={menuItems(menu.item)} onClose={() => setMenu(null)} /> : null}
      {creatingKind ? (
        <NewConversationDialog initialKind={creatingKind} peopleState={props.peopleState} onRetryPeople={props.onRetryPeople} people={otherPeople} projects={props.projects} teams={props.teams} onClose={() => setCreatingKind(null)}
          onCreate={async (input) => {
            const created = await api.create(input);
            setCreatingKind(null);
            setConversations((current) => sortConversations([...current.filter((c) => c.id !== created.id), created]));
            onSelect({ conversationId: created.id, messageId: null });
          }} />
      ) : null}
    </div>
  );
};

type Modal =
  | { kind: 'details' } | { kind: 'share' } | { kind: 'pinned' }
  | { kind: 'forward' | 'link' | 'delete'; message: ChatMessage }
  | { kind: 'ai'; messageIds: string[] }
  | { kind: 'task'; title: string; description: string; projectId: string | null };

const ConversationPane: React.FC<ChatWorkspaceProps & {
  conversation: ChatConversation;
  messageId: string | null;
  capabilities: ChatCapabilities | null;
  listMenu: MenuItem[];
}> = ({
  api, currentAccountId, narrow, isOffline, externalLinks, onSelect, onOpenUploadSettings, people, task, onOpenRecord, onOpenProject, onOpenLink,
  conversation, messageId, capabilities, listMenu
}) => {
  const timeline = useChatTimeline(api, conversation.id, messageId);
  const { messages, participants, outgoing } = timeline;
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [references, setReferences] = useState<ChatShareItem[]>([]);
  const [dropped, setDropped] = useState<File[] | null>(null);
  const [dragging, setDragging] = useState(false);
  const [menu, setMenu] = useState<{ message: ChatMessage; x: number; y: number } | null>(null);
  const [modal, setModal] = useState<Modal | null>(null);
  const [picking, setPicking] = useState<string[] | null>(null);
  const [pinned, setPinned] = useState<ChatMessage[] | null>(null);
  const [notice, setNotice] = useState('');
  const scroller = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const anchor = useRef<{ height: number; top: number } | null>(null);
  const focused = useRef<string | null>(null);
  const loadingOlder = useRef(false);
  const dragDepth = useRef(0);
  const canPost = conversation.canPost;
  const others = useMemo(() => participants.filter((p) => p.accountId !== currentAccountId), [participants, currentAccountId]);
  const names = useMemo(() => new Map(participants.map((p) => [p.accountId, p.displayName])), [participants]);
  const lastSeq = messages.at(-1)?.seq ?? 0;

  const act = (run: () => Promise<unknown>, failure: string) => {
    setNotice('');
    run().catch((error: unknown) => setNotice(error instanceof Error ? error.message : failure));
  };

  // Keep the reading position: pinned to the newest message, or fixed while older ones load above.
  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node) return;
    if (anchor.current) {
      node.scrollTop = node.scrollHeight - anchor.current.height + anchor.current.top;
      anchor.current = null;
    } else if (messageId && focused.current !== messageId && messages.some((m) => m.id === messageId)) {
      focused.current = messageId;
      stuck.current = false;
      document.getElementById(`chat-${messageId}`)?.scrollIntoView({ block: 'center' });
    } else if (stuck.current) node.scrollTop = node.scrollHeight;
  }, [messages, outgoing, messageId, timeline.typing.length]);

  const acknowledge = useCallback(() => {
    if (!lastSeq || !stuck.current || !timeline.atLatest || document.visibilityState !== 'visible' || !document.hasFocus()) return;
    void api.acknowledge(conversation.id, { readSeq: lastSeq }).catch(() => undefined);
  }, [api, conversation.id, lastSeq, timeline.atLatest]);
  useEffect(() => {
    acknowledge();
    window.addEventListener('focus', acknowledge);
    return () => window.removeEventListener('focus', acknowledge);
  }, [acknowledge]);

  const older = async () => {
    const node = scroller.current;
    if (!node || loadingOlder.current || !timeline.hasMore) return;
    loadingOlder.current = true;
    anchor.current = { height: node.scrollHeight, top: node.scrollTop };
    await timeline.loadOlder().catch(() => { anchor.current = null; setNotice('Earlier messages could not be loaded.'); });
    loadingOlder.current = false;
  };

  const mine = messages.filter((m) => canEditMessage(m, currentAccountId, CHAT_EDIT_WINDOW_MS));
  const toTask = (message: ChatMessage): Modal => ({
    kind: 'task',
    title: (message.body.split('\n')[0] || 'Task from Chat').slice(0, 300),
    description: `${message.body}\n\nFrom ${message.sender.displayName} in Chat, ${formatDateTime(message.createdAt)}\n${api.link(conversation.id, message.id)}`,
    projectId: message.linkedProject?.id ?? conversation.projectId
  });

  const menuItems = (m: ChatMessage): MenuItem[] => {
    if (m.deletedAt) return [];
    const own = m.sender.accountId === currentAccountId;
    const write = canPost && !isOffline;
    return [
      ...(write ? [{ id: 'reply', label: 'Reply', onSelect: () => { setEditing(null); setReplyTo(m); } }] : []),
      ...(write && mine.includes(m) ? [{ id: 'edit', label: 'Edit', onSelect: () => { setReplyTo(null); setEditing(m); } }] : []),
      { id: 'forward', label: 'Forward…', disabled: isOffline, onSelect: () => setModal({ kind: 'forward', message: m }) },
      ...(m.body ? [{ id: 'copy', label: 'Copy text', onSelect: () => act(() => navigator.clipboard.writeText(m.body), 'The text could not be copied.') }] : []),
      { id: 'copy-link', label: 'Copy message link', onSelect: () => act(() => navigator.clipboard.writeText(api.link(conversation.id, m.id)), 'The link could not be copied.') },
      ...(write ? [
        { id: 'task', label: 'Create Task…', group: 'work', onSelect: () => setModal(toTask(m)) },
        m.linkedProject
          ? { id: 'unlink', label: 'Remove Project link', group: 'work', onSelect: () => act(async () => timeline.replace(await api.linkProject(conversation.id, m.id, null)), 'The link could not be removed.') }
          : { id: 'link', label: 'Link to Project…', group: 'work', onSelect: () => setModal({ kind: 'link', message: m }) },
        { id: 'pin', label: m.pinned ? 'Unpin message' : 'Pin message', group: 'keep', onSelect: () => act(async () => timeline.replace(await api.pin(conversation.id, m.id, !m.pinned)), 'The message could not be pinned.') }
      ] : []),
      ...(capabilities?.aiAvailable ? [{ id: 'select', label: 'Select for AI…', group: 'keep', onSelect: () => setPicking([m.id]) }] : []),
      ...(write && (own || conversation.canManage) ? [{ id: 'delete', label: 'Delete…', danger: true, group: 'delete', onSelect: () => setModal({ kind: 'delete', message: m }) }] : [])
    ];
  };
  const react = (m: ChatMessage, emoji: string) => act(async () => timeline.replace(await api.react(conversation.id, m.id, emoji, !m.reactions.some((r) => r.emoji === emoji && r.mine))), 'The reaction could not be saved.');
  const trigger = useContextTrigger<ChatMessage>((message, x, y) => { if (!message.deletedAt) setMenu({ message, x, y }); });

  const typingNames = timeline.typing.flatMap((id) => names.get(id) ?? []);
  const files = (event: React.DragEvent) => event.dataTransfer.types.includes('Files');

  if (timeline.state === 'unavailable') {
    return (
      <section className="cw-chat-empty">
        <p>This conversation is no longer available to you.</p>
        <Button onClick={() => onSelect(null)}>Back to conversations</Button>
      </section>
    );
  }

  let day = '';
  return (
    <section className="cw-chat-pane" aria-label={conversation.title}
      onDragEnter={(e) => { if (files(e) && canPost) { e.preventDefault(); dragDepth.current += 1; setDragging(true); } }}
      onDragOver={(e) => { if (files(e) && canPost) { e.preventDefault(); e.dataTransfer.dropEffect = capabilities?.uploads.enabled ? 'copy' : 'none'; } }}
      onDragLeave={() => { if (dragging && (dragDepth.current -= 1) <= 0) { dragDepth.current = 0; setDragging(false); } }}
      onDrop={(e) => { if (!files(e) || !canPost) return; e.preventDefault(); dragDepth.current = 0; setDragging(false); setDropped([...e.dataTransfer.files]); }}>
      <header className="cw-chat-header">
        {narrow ? <AntButton type="text" className="cw-icon-button" aria-label="Back to conversations" onClick={() => onSelect(null)}><ArrowLeft size={16} /></AntButton> : null}
        <ChatMark kind={conversation.kind} name={conversation.title} size={32} />
        <button type="button" className="cw-chat-title" onClick={() => setModal({ kind: 'details' })} title="View details">
          <h2>{conversation.title}</h2>
          <small>{typingNames.length ? `${typingNames.slice(0, 2).join(' and ')} ${typingNames.length === 1 ? 'is' : 'are'} typing…`
            : conversation.kind === 'direct' ? ''
              : `${conversation.kind === 'project' ? 'Project' : conversation.kind === 'team' ? 'Team' : 'Group'}${participants.length ? ` · ${participants.length} ${participants.length === 1 ? 'person' : 'people'}` : ''}`}</small>
        </button>
        {conversation.projectId ? <Button onClick={() => onOpenProject(conversation.projectId!)}>Open Project</Button> : null}
        <PopoverMenu triggerLabel="⋯" ariaLabel="Conversation actions" items={[
          { id: 'details', label: conversation.canManage ? 'Manage group' : 'Details', onSelect: () => setModal({ kind: 'details' }) },
          { id: 'pinned', label: 'Pinned messages', onSelect: () => {
            setPinned(null);
            setModal({ kind: 'pinned' });
            act(async () => setPinned((await api.messages(conversation.id, { pinned: true })).messages), 'Pinned messages could not be loaded.');
          } },
          ...listMenu
        ]} />
      </header>
      {notice ? <p role="alert" className="cw-chat-notice">{notice}</p> : null}
      <div ref={scroller} className="cw-chat-messages" role="log" aria-label="Messages" aria-live="polite" tabIndex={0}
        onScroll={(e) => {
          const node = e.currentTarget;
          stuck.current = node.scrollHeight - node.scrollTop - node.clientHeight < 60;
          if (node.scrollTop < 120) void older();
          if (stuck.current) acknowledge();
        }}>
        {timeline.state === 'loading' && messages.length === 0 ? <LoadingRows label="Loading messages" rowHeight={44} /> : null}
        {timeline.state === 'error' ? <ListStatus state={isOffline ? 'offline' : 'error'} label="Messages" onRetry={() => void timeline.reload()} /> : null}
        {timeline.hasMore ? <Button variant="ghost" onClick={() => void older()}>Show earlier messages</Button> : null}
        {timeline.state === 'ready' && messages.length === 0 && outgoing.length === 0 ? <p className="cw-menu-note">No messages yet. Say hello.</p> : null}
        {messages.map((m, i) => {
          const label = dayLabel(m.createdAt);
          const newDay = label !== day;
          day = label;
          const own = m.sender.accountId === currentAccountId;
          const previous = messages[i - 1];
          const first = newDay || previous?.sender.accountId !== m.sender.accountId || Date.parse(m.createdAt) - Date.parse(previous.createdAt) > 5 * 60_000;
          const state = own && !m.deletedAt ? chatDeliveryState(m.seq, others) : null;
          const readers = own && conversation.kind !== 'direct' ? others.filter((p) => p.readSeq !== null && p.readSeq >= m.seq).length : 0;
          return (
            <React.Fragment key={m.id}>
              {newDay ? <div className="cw-chat-day" role="separator"><span>{label}</span></div> : null}
              <div id={`chat-${m.id}`} data-testid="chat-message" className="cw-chat-message" data-own={own} data-first={first} data-focus={m.id === messageId} tabIndex={0}
                aria-label={`${own ? 'You' : m.sender.displayName}, ${timeLabel(m.createdAt)}`}
                onKeyDown={(event) => {
                  const at = contextMenuKeyboardAnchor(event);
                  if (at && !m.deletedAt) { setMenu({ message: m, ...at }); return; }
                  // R replies and E edits the focused message, using the same actions as its menu.
                  if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.repeat) return;
                  const id = event.key === 'r' || event.key === 'R' ? 'reply' : event.key === 'e' || event.key === 'E' ? 'edit' : null;
                  const action = id ? menuItems(m).find((item) => item.id === id && !item.disabled) : undefined;
                  if (action) { event.preventDefault(); action.onSelect(); }
                }} {...trigger(m)}>
                {picking && !m.deletedAt && m.body ? (
                  <Checkbox  aria-label="Select message" checked={picking.includes(m.id)}
                    onChange={(e) => setPicking(e.target.checked ? [...picking, m.id] : picking.filter((id) => id !== m.id))} />
                ) : null}
                <div className="cw-chat-bubble">
                  {first && !own && conversation.kind !== 'direct' ? <strong className="cw-chat-sender">{m.sender.displayName}</strong> : null}
                  {m.deletedAt ? <em>Message deleted</em> : (
                    <>
                      {m.isForwarded ? <small>Forwarded</small> : null}
                      {m.replyTo ? (
                        <button type="button" className="cw-chat-quote" onClick={() => {
                          const target = document.getElementById(`chat-${m.replyTo!.id}`);
                          if (target) target.scrollIntoView({ block: 'center' });
                          else onSelect({ conversationId: conversation.id, messageId: m.replyTo!.id });
                        }}><strong>{m.replyTo.senderName}</strong><span>{m.replyTo.excerpt}</span></button>
                      ) : null}
                      {m.attachments.map((a) => isImageAttachment(a) ? (
                        <a key={a.id} href={api.attachmentUrl(a.id)} target="_blank" rel="noopener noreferrer" download={externalLinks ? undefined : a.label ?? 'image'} className="cw-chat-image">
                          <img src={api.attachmentUrl(a.id)} alt={a.label ?? 'Image'} loading="lazy" />
                        </a>
                      ) : a.kind === 'upload' ? (
                        <a key={a.id} href={api.attachmentUrl(a.id)} download={a.label ?? 'file'} className="cw-chat-file">
                          <AttachmentChip name={a.label ?? 'File'} detail={a.byteSize ? fileSize(a.byteSize) : undefined} />
                        </a>
                      ) : a.accessible ? (
                        <AttachmentChip key={a.id} name={a.label!} detail={referenceLabel(a.refKind!)} onOpen={() => onOpenRecord(a)} />
                      ) : <AttachmentChip key={a.id} name={`${referenceLabel(a.refKind!)} unavailable`} detail="You do not have access to this item" />)}
                      {m.body ? <p><MessageText body={m.body} mentionNames={m.mentions.flatMap((id) => names.get(id) ?? [])} onOpenLink={onOpenLink} /></p> : null}
                      {m.linkedProject ? <AttachmentChip name={m.linkedProject.name} detail="Linked Project" onOpen={() => onOpenProject(m.linkedProject!.id)} /> : null}
                    </>
                  )}
                  <span className="cw-chat-meta">
                    {m.pinned ? <PinnedIcon size={10} /> : null}{m.editedAt && !m.deletedAt ? 'Edited · ' : ''}<time dateTime={m.createdAt}>{timeLabel(m.createdAt)}</time>
                    {state ? <span data-testid="chat-status"> · {readers && state !== 'read' ? `Read by ${readers}` : state === 'read' ? 'Read' : state === 'delivered' ? 'Delivered' : 'Sent'}</span> : null}
                  </span>
                </div>
                {m.reactions.length ? (
                  <div className="cw-chat-reactions">{m.reactions.map((r) => (
                    <AntButton type="text" key={r.emoji} aria-pressed={r.mine} aria-label={`${r.emoji} ${r.count}`} disabled={!canPost || isOffline} onClick={() => react(m, r.emoji)}>{r.emoji} {r.count}</AntButton>
                  ))}</div>
                ) : null}
                {!m.deletedAt && !picking ? (
                  <span className="cw-chat-quick">
                    {/* The menu and the R key do the same, so the Tab key does not stop at these. */}
                    {canPost && !isOffline ? (
                      <>
                        <AntButton type="text" tabIndex={-1} aria-label="React 👍" title="👍" onClick={() => react(m, '👍')}>👍</AntButton>
                        <AntButton type="text" tabIndex={-1} aria-label="Reply" title="Reply (R)" onClick={() => { setEditing(null); setReplyTo(m); }}><ReplyIcon size={14} /></AntButton>
                      </>
                    ) : null}
                    <AntButton type="text" className="cw-chat-more" aria-label="Message actions" aria-haspopup="menu" title="Message actions (Shift+F10)" onClick={(e) => { const at = e.currentTarget.getBoundingClientRect(); setMenu({ message: m, x: at.left, y: at.bottom }); }}>⋯</AntButton>
                  </span>
                ) : null}
              </div>
            </React.Fragment>
          );
        })}
        {timeline.atLatest ? outgoing.map((m) => <OutgoingMessage key={m.id} message={m} api={api} isOffline={isOffline} />) : null}
      </div>
      {!timeline.atLatest ? <div className="cw-chat-bar"><Button onClick={() => { stuck.current = true; focused.current = null; onSelect({ conversationId: conversation.id, messageId: null }); void timeline.reload(); }}>Go to newest messages</Button></div> : null}
      {dragging ? <div className="cw-drop-overlay" aria-hidden="true">{capabilities?.uploads.enabled ? 'Drop files to attach' : 'Uploading to Chat is off'}</div> : null}
      {picking ? (
        <div className="cw-chat-bar">
          <span>{picking.length} selected</span>
          <Button variant="ghost" onClick={() => setPicking(null)}>Cancel</Button>
          <Button variant="primary" disabled={picking.length === 0} onClick={() => setModal({ kind: 'ai', messageIds: picking })}>Use AI…</Button>
        </div>
      ) : canPost ? (
        <ChatComposer api={api} conversationId={conversation.id} capabilities={capabilities} participants={participants} currentAccountId={currentAccountId}
          replyTo={replyTo} editing={editing} references={references} dropped={dropped} onDroppedHandled={() => setDropped(null)}
          onRemoveReference={(item) => setReferences((current) => current.filter((r) => r !== item))}
          onShareRecord={() => setModal({ kind: 'share' })}
          onOpenUploadSettings={onOpenUploadSettings}
          onCancelContext={() => { setReplyTo(null); setEditing(null); }}
          onSend={(draft) => { stuck.current = true; setReferences([]); api.send(conversation.id, draft); }}
          onSaveEdit={async (body, mentions) => timeline.replace(await api.edit(conversation.id, editing!.id, body, mentions))}
          onEditLast={() => { const last = mine.at(-1); if (last) setEditing(last); }} />
      ) : <p className="cw-menu-note">This conversation is read-only.</p>}

      {menu ? (
        <ContextMenu open x={menu.x} y={menu.y} ariaLabel="Message actions" items={menuItems(menu.message)} onClose={() => setMenu(null)}
          header={canPost && !isOffline ? (
            <div className="cw-quick-reactions">{QUICK_REACTIONS.map((emoji) => {
              const active = !menu.message.reactions.some((r) => r.emoji === emoji && r.mine);
              return <button key={emoji} type="button" role="menuitem" aria-label={`React ${emoji}`} aria-pressed={!active} onClick={() => {
                const target = menu.message;
                setMenu(null);
                react(target, emoji);
              }}>{emoji}</button>;
            })}</div>
          ) : undefined} />
      ) : null}
      {modal?.kind === 'details' ? (
        <ConversationDetailsDialog api={api} conversation={conversation} participants={participants} people={people} currentAccountId={currentAccountId}
          onClose={() => setModal(null)} onChanged={timeline.refreshPeople} onLeft={() => { setModal(null); onSelect(null); }} />
      ) : null}
      {modal?.kind === 'share' ? (
        <RecordPickerDialog title="Share a file, Task or Project" api={api} onClose={() => setModal(null)} onPick={(item) => {
          setReferences((current) => (current.some((r) => r.id === item.id) ? current : [...current, item]));
          setModal(null);
        }} />
      ) : null}
      {modal?.kind === 'link' ? (
        <RecordPickerDialog title="Link to Project" kinds={PROJECT_ONLY} api={api} onClose={() => setModal(null)} onPick={(item) => {
          const { message } = modal;
          setModal(null);
          act(async () => timeline.replace(await api.linkProject(conversation.id, message.id, item.id)), 'The message could not be linked.');
        }} />
      ) : null}
      {modal?.kind === 'forward' ? (
        <ForwardDialog api={api} onClose={() => setModal(null)} onForward={async (target) => {
          await api.forward(target.id, modal.message.id);
          setModal(null);
          onSelect({ conversationId: target.id, messageId: null });
        }} />
      ) : null}
      {modal?.kind === 'ai' ? (
        <SummariseDialog api={api} conversationId={conversation.id} messageIds={modal.messageIds} onClose={() => { setModal(null); setPicking(null); }}
          onCreateTask={(title) => { setPicking(null); setModal({ kind: 'task', title, description: '', projectId: conversation.projectId }); }} />
      ) : null}
      <ConfirmDialog open={modal?.kind === 'delete'} title="Delete message?" consequence="The text and attachments are erased for everyone. This cannot be undone." confirmLabel="Delete message" destructive
        onCancel={() => setModal(null)} onConfirm={() => {
          if (modal?.kind === 'delete') act(() => api.remove(conversation.id, modal.message.id), 'The message could not be deleted.');
          setModal(null);
        }} />
      {modal?.kind === 'pinned' ? (
        <div className="cw-chat-side" role="dialog" aria-label="Pinned messages">
          <header><h3>Pinned messages</h3><Button variant="ghost" onClick={() => setModal(null)}>Close</Button></header>
          {pinned === null ? <LoadingRows label="Loading pinned messages" /> : pinned.length === 0 ? <p className="cw-menu-note">No pinned messages.</p> : pinned.map((m) => (
            <AntButton type="text" key={m.id} className="cw-chat-row" onClick={() => { setModal(null); onSelect({ conversationId: conversation.id, messageId: m.id }); }}>
              <span className="cw-chat-row-text"><span className="cw-chat-row-title">{m.sender.displayName}</span><span className="cw-chat-row-preview">{m.body || 'Attachment'}</span></span>
            </AntButton>
          ))}
        </div>
      ) : null}
      {modal?.kind === 'task' ? (
          <CreatePanel scope="my_work" single members={task.members} teams={task.teams} projects={task.projects} onCancel={() => setModal(null)}
            initial={{
              title: modal.title, description: modal.description.slice(0, 10_000),
              projectId: task.projects.some((p) => p.projectId === modal.projectId && p.canEdit) ? modal.projectId : null
            }}
            onCreate={async (input) => {
              await task.create(input);
              setModal(null);
              // The Task identifier is the one the form generated, so it can be offered back to the conversation.
              setReferences((current) => [...current, { kind: 'task', id: input.idempotencyKey, label: input.title }]);
            }} />
      ) : null}
    </section>
  );
};

const PROJECT_ONLY: ChatShareItem['kind'][] = ['project'];

const OutgoingMessage: React.FC<{ message: ChatOutgoing; api: ChatApi; isOffline: boolean }> = ({ message, api, isOffline }) => (
  <div className="cw-chat-message" data-own="true" data-testid="chat-outgoing" data-state={message.state}>
    <div className="cw-chat-bubble">
      {message.attachments.map((a) => <AttachmentChip key={a.id} name={a.label ?? 'File'} />)}
      {message.references.map((r) => <AttachmentChip key={r.id} name={r.label} detail={referenceLabel(r.kind)} />)}
      {message.body ? <p>{message.body}</p> : null}
      <span className="cw-chat-meta" role="status">{message.state === 'failed' ? `Not sent. ${message.error ?? ''}` : isOffline ? 'Waiting for connection' : 'Sending…'}</span>
    </div>
    {message.state === 'failed' ? (
      <div className="cw-chat-reactions">
        <Button onClick={() => api.retry(message.id)}>Try again</Button>
        <Button variant="ghost" onClick={() => api.discard(message.id)}>Discard</Button>
      </div>
    ) : null}
  </div>
);
