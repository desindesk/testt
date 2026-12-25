import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BoardsIcon, Button, ChatIcon, CopyIcon, FolderIcon, formatDate, formatDateTime, LoadingSpinner, PdfFileIcon, PinIcon, PinnedIcon, ProfileSettingsIcon, RetryIcon, ScheduleIcon, SearchIcon, SemanticBanner, showToast, Sparkle, TasksIcon } from '@cwos/ui';
import { Button as AntButton, Tooltip } from 'antd';
import { stripRichTextToPlainText } from '@cwos/domain';
import { AnswerText, citedIds, withoutCitations } from './ask/AnswerText';
import { arrangeResults, ResultIcon } from './ask/searchResults';
import type { SearchEvidence } from './api/client';

/** Notes are stored as rich text. The API keeps their markup so the AI boundary can escape it; people read plain text. */
const readableExcerpt = (excerpt: string) => stripRichTextToPlainText(excerpt.replace(/<[^>]*$/, '')).replace(/\s+/g, ' ');

export type ConversationEvidenceItem = SearchEvidence;
const OPENABLE = new Set(['task', 'project', 'project_about', 'project_note', 'note_attachment', 'meeting', 'event', 'reminder', 'file_metadata', 'file_content', 'member', 'team', 'person_contact', 'company_contact', 'personal_board']);
const SECTION_NAMES = { work_space: 'Files', project_documents: 'Documents', project_library: 'Library', organisation_library: 'Library' };
/** The words after "Kind: name" say why a Note, Task or Meeting was found. The name itself is already shown. */
const foundText = (item: ConversationEvidenceItem) => {
  const text = item.citableExcerptOrField ? readableExcerpt(item.citableExcerptOrField) : '';
  const at = item.sourceTitle ? text.indexOf(item.sourceTitle) : -1;
  return (at < 0 ? text : text.slice(at + item.sourceTitle!.length)).replace(/^[\s:—()-]+/, '').trim();
};
const startText = (startsAt: string) => (startsAt.length === 10 ? formatDate(startsAt) : formatDateTime(startsAt));

export interface ConversationTurn {
  id: string;
  query: string;
  askRequested: boolean;
  /** Names only. The files themselves are never kept with the conversation. */
  fileNames?: string[];
  /** Records of the workspace that were attached. The server reads them again each time. */
  attached?: ConversationEvidenceItem[];
  /** `saved` is an answer from an earlier visit. It is a snapshot, never presented as current. */
  status: 'saved' | 'loading' | 'ready' | 'offline' | 'restricted_ai' | 'error' | 'cancelled';
  answer?: string;
  askedAt?: string;
  /** When this answer was asked for, for the seconds beside Thinking. */
  startedAt?: number;
  /** The server left out this answer, because access to something it used has ended. */
  redacted?: boolean;
  evidence: ConversationEvidenceItem[];
  /** Answered by fixed rules or by opening a form, so there are no results to ask about. */
  direct?: boolean;
  offerBrief?: boolean;
  /** Answered from Help & Guides, which opens at this topic. */
  helpTopic?: string;
  /** Asked from the menu of one record. Trying again asks the same. */
  related?: { kind: string; id: string };
  /** Brief Me and What Needs Attention? show the same records in groups. */
  sections?: Array<{ label: string; total: number; items: ConversationEvidenceItem[] }>;
  /** What the search could not read. */
  notes?: string[];
  /** Words found inside files of this computer. Kept in this window only: it is never saved or sent. */
  inside?: { reading: boolean; items: ConversationEvidenceItem[]; read: number; unread: number };
  errorMessage?: string;
}

export interface ConversationThread {
  id: string;
  title: string;
  /** Where it began. `project:<id>` keeps every question of it about that Project. */
  scopeKey: string;
  pinned: boolean;
  updatedAt: string;
  turns: ConversationTurn[];
}

export const projectOfThread = (thread: Pick<ConversationThread, 'scopeKey'>) => (thread.scopeKey.startsWith('project:') ? thread.scopeKey.slice(8) : undefined);

/** Whole seconds since the question was sent. Gone as soon as the answer is there. */
const Seconds: React.FC<{ since: number }> = ({ since }) => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  return <span aria-hidden="true" data-testid="thinking-seconds">{Math.max(0, Math.floor((now - since) / 1000))}s</span>;
};

const ActionIcon: React.FC<{ label: string; icon: React.ReactNode; pressed?: boolean; disabled?: boolean; onClick: () => void }> = ({ label, icon, pressed, disabled, onClick }) => (
  <Tooltip title={label}><AntButton type="text" size="small" className="cw-icon-button" aria-label={label} aria-pressed={pressed} disabled={disabled} icon={icon} onClick={onClick} /></Tooltip>
);

export interface AiWelcomeContext {
  area: 'home' | 'workspace' | 'others' | 'projects' | 'project' | 'tasks' | 'schedule' | 'meetings' | 'boards' | 'chat' | 'library' | 'other';
  projectName?: string;
  activeProjectsCount?: number;
}

interface StarterPrompt {
  id: string;
  label: string;
  badge?: string;
  icon: React.ReactNode;
  action: 'submit' | 'focus' | 'attach';
  query?: string;
}

function buildContextualStarters(ctx?: AiWelcomeContext): StarterPrompt[] {
  const area = ctx?.area ?? 'other';
  const project = ctx?.projectName?.trim();
  const count = ctx?.activeProjectsCount ?? 0;

  if (area === 'project' && project) {
    return [
      { id: 'proj-summary', label: `Summarise ${project}`, badge: 'Live', icon: <FolderIcon size={16} />, action: 'submit', query: `Brief me on ${project}` },
      { id: 'proj-attention', label: `What needs attention in ${project}?`, icon: <TasksIcon size={16} />, action: 'submit', query: `What needs attention in ${project}?` },
      { id: 'proj-files', label: `Analyze PDFs or drawings`, icon: <PdfFileIcon size={16} />, action: 'attach' },
      { id: 'proj-search', label: `Search inside ${project}`, icon: <SearchIcon size={16} />, action: 'focus' }
    ];
  }
  if (area === 'projects') {
    return [
      { id: 'projects-brief', label: count > 0 ? `Brief me on ${count} active ${count === 1 ? 'project' : 'projects'}` : 'Brief me on my workspace', badge: count > 0 ? String(count) : undefined, icon: <FolderIcon size={16} />, action: 'submit', query: 'Brief Me' },
      { id: 'projects-attention', label: 'What needs attention across projects?', icon: <TasksIcon size={16} />, action: 'submit', query: 'What needs attention?' },
      { id: 'projects-search', label: 'Search projects and folders', icon: <SearchIcon size={16} />, action: 'focus' },
      { id: 'projects-files', label: 'Analyze PDFs or images', icon: <PdfFileIcon size={16} />, action: 'attach' }
    ];
  }
  if (area === 'tasks') {
    return [
      { id: 'tasks-today', label: 'Show tasks due today & overdue', badge: 'Live', icon: <TasksIcon size={16} />, action: 'submit', query: 'What needs attention?' },
      { id: 'tasks-schedule', label: 'Schedule a task', badge: 'New', icon: <ScheduleIcon size={16} />, action: 'submit', query: 'Schedule a task' },
      { id: 'tasks-brief', label: 'Brief me on my workload', icon: <ProfileSettingsIcon size={16} />, action: 'submit', query: 'Brief Me' },
      { id: 'tasks-search', label: 'Search tasks', icon: <SearchIcon size={16} />, action: 'focus' }
    ];
  }
  if (area === 'schedule' || area === 'meetings') {
    return [
      { id: 'sched-week', label: "Summarise this week's meetings", badge: 'Live', icon: <ScheduleIcon size={16} />, action: 'submit', query: "This week's meetings" },
      { id: 'sched-remind', label: 'Set a reminder', badge: 'New', icon: <TasksIcon size={16} />, action: 'submit', query: 'Remind me tomorrow' },
      { id: 'sched-brief', label: 'Brief me for today', icon: <ProfileSettingsIcon size={16} />, action: 'submit', query: 'Brief Me' },
      { id: 'sched-search', label: 'Search events & agendas', icon: <SearchIcon size={16} />, action: 'focus' }
    ];
  }
  if (area === 'boards') {
    return [
      { id: 'boards-brief', label: 'Brief me on active work', icon: <BoardsIcon size={16} />, action: 'submit', query: 'Brief Me' },
      { id: 'boards-task', label: 'Schedule a task', badge: 'New', icon: <ScheduleIcon size={16} />, action: 'submit', query: 'Schedule a task' },
      { id: 'boards-attach', label: 'Analyze PDFs or images', icon: <PdfFileIcon size={16} />, action: 'attach' },
      { id: 'boards-search', label: 'Search boards & pins', icon: <SearchIcon size={16} />, action: 'focus' }
    ];
  }
  if (area === 'chat') {
    return [
      { id: 'chat-attention', label: 'What needs my attention?', badge: 'Live', icon: <ChatIcon size={16} />, action: 'submit', query: 'What needs attention?' },
      { id: 'chat-brief', label: 'Brief me on today', icon: <ProfileSettingsIcon size={16} />, action: 'submit', query: 'Brief Me' },
      { id: 'chat-task', label: 'Schedule a follow-up task', badge: 'New', icon: <ScheduleIcon size={16} />, action: 'submit', query: 'Schedule a task' },
      { id: 'chat-search', label: 'Search messages & files', icon: <SearchIcon size={16} />, action: 'focus' }
    ];
  }
  if (area === 'library') {
    return [
      { id: 'lib-search', label: 'Search library standards & files', icon: <SearchIcon size={16} />, action: 'focus' },
      { id: 'lib-pdf', label: 'Analyze PDFs or images', icon: <PdfFileIcon size={16} />, action: 'attach' },
      { id: 'lib-brief', label: 'Brief me on my workspace', icon: <ProfileSettingsIcon size={16} />, action: 'submit', query: 'Brief Me' },
      { id: 'lib-attention', label: 'What needs my attention?', icon: <TasksIcon size={16} />, action: 'submit', query: 'What needs attention?' }
    ];
  }
  return [
    { id: 'ws-task', label: 'Schedule a task', badge: 'New', icon: <ScheduleIcon size={16} />, action: 'submit', query: 'Schedule a task' },
    { id: 'ws-search', label: 'Search for anything', icon: <SearchIcon size={16} />, action: 'focus' },
    { id: 'ws-pdf', label: 'Analyze PDFs or images', icon: <PdfFileIcon size={16} />, action: 'attach' },
    { id: 'ws-attention', label: 'What needs my attention?', icon: <ProfileSettingsIcon size={16} />, action: 'submit', query: 'What needs attention?' }
  ];
}

export function WorkspaceConversation({ thread, about, context, offline, onPin, onAskTurnAi, onRetryTurn, onOpenSource, onSubmit, onOpenHelp, onGo, aiReady, onShowInProject, projectName }: {
  thread: ConversationThread | null;
  /** The Project a conversation is limited to. */
  about?: string;
  /** Current page context so empty-state suggestions automatically update as you navigate. */
  context?: AiWelcomeContext;
  offline: boolean;
  onPin: (pinned: boolean) => void;
  onAskTurnAi: (turn: ConversationTurn) => void;
  onRetryTurn: (turn: ConversationTurn) => void;
  onOpenSource: (item: ConversationEvidenceItem) => void;
  onSubmit: (query: string) => void;
  onOpenHelp: (topic: string) => void;
  /** Everyday lists, offered when nothing was found. */
  onGo: (place: 'tasks_today' | 'meetings_week') => void;
  /** Without an AI service there is nothing to ask, so the button is left out. */
  aiReady: boolean;
  onShowInProject: (item: ConversationEvidenceItem) => void;
  projectName: (projectId: string) => string | undefined;
}) {
  const [shownGroups, setShownGroups] = useState<string[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const last = thread?.turns.at(-1);
  const length = thread?.turns.length ?? 0;
  const before = useRef<{ id?: string; length: number }>({ length: 0 });
  // A new question comes into view. Opening a conversation starts at its end, without a ride through all of it.
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const same = before.current.id === thread?.id;
    const near = element.scrollHeight - element.scrollTop - element.clientHeight < 400;
    if (!same || before.current.length !== length || near) {
      element.scrollTo({ top: element.scrollHeight, behavior: same && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
    }
    before.current = { id: thread?.id, length };
  }, [thread?.id, length, last?.status]);

  const results = (items: ConversationEvidenceItem[]) => (
    <ul className="cw-results">
      {items.map((item) => {
        const project = item.projectId && item.sourceType !== 'project' ? projectName(item.projectId) : undefined;
        const folder = item.path?.includes('/') ? item.path.slice(0, item.path.lastIndexOf('/')) : undefined;
        const place = [project, item.section ? SECTION_NAMES[item.section] : undefined, folder, item.startsAt ? startText(item.startsAt) : undefined].filter(Boolean).join(' / ');
        const found = item.section && item.sourceType !== 'file_content' ? '' : foundText(item);
        return (
          <li key={item.sourceRecordId}>
            <ResultIcon item={item} />
            <div>
              {OPENABLE.has(item.sourceType ?? '')
                ? <button type="button" className="cw-result-title" onClick={() => onOpenSource(item)}>{item.sourceTitle ?? 'Untitled'}</button>
                : <span className="cw-result-title">{item.sourceTitle ?? 'Untitled'}</span>}
              {place ? <div className="cw-result-place">{place}</div> : null}
              {found ? <div className="cw-result-place">{found}</div> : null}
            </div>
            {item.section && item.projectId && item.sourceType !== 'file_content' ? <Button size="row" variant="ghost" onClick={() => onShowInProject(item)}>Show in Project</Button> : null}
          </li>
        );
      })}
    </ul>
  );
  const grouped = (turn: ConversationTurn) => {
    const { best, groups } = arrangeResults(turn.evidence, turn.query);
    return (
      <div data-testid="search-results">
        {best ? <section aria-label="Best match"><h3>Best match</h3>{results([best])}</section> : null}
        {groups.map((group) => {
          const key = `${turn.id}:${group.label}`;
          const all = shownGroups.includes(key) || group.items.length <= 3;
          return (
            <section key={group.label} aria-label={group.label}>
              <h3>{group.label} <span>{group.items.length}</span></h3>
              {results(all ? group.items : group.items.slice(0, 3))}
              {all ? null : <Button variant="ghost" onClick={() => setShownGroups((prev) => [...prev, key])}>Show all {group.items.length} {group.label}</Button>}
            </section>
          );
        })}
      </div>
    );
  };
  const found = (turn: ConversationTurn) => {
    if (turn.sections) return turn.sections.map((section) => (
      <section key={section.label} aria-label={section.label}>
        <h3>{section.label} <span>{section.total}</span></h3>
        {results(section.items)}
        {section.total > section.items.length ? <span style={{ fontSize: 12 }}>And {section.total - section.items.length} more.</span> : null}
      </section>
    ));
    const cited = new Set(citedIds(turn.answer ?? ''));
    const sources = turn.evidence.filter((item) => cited.has(item.sourceRecordId));
    if (sources.length) return <section aria-label="Sources" data-testid="answer-sources"><h3>Sources</h3>{results(sources)}</section>;
    if (turn.evidence.length) return grouped(turn);
    if (turn.redacted || turn.answer || turn.inside?.items.length || turn.inside?.reading) return null;
    return (
      <div>
        <p style={{ margin: '0 0 8px' }}>Nothing matched these words in what you can open. Try a name or part of one. Search does not read Gmail or Outlook.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--cw-space-2)' }}>
          <Button onClick={() => onGo('tasks_today')}>Tasks due today</Button>
          <Button onClick={() => onGo('meetings_week')}>This week’s Meetings</Button>
        </div>
      </div>
    );
  };
  const insideFiles = ({ inside, askRequested }: ConversationTurn) => {
    if (!inside || (!inside.reading && !inside.items.length && (askRequested || inside.read + inside.unread === 0))) return null;
    return (
      <section aria-label="Inside files" data-testid="inside-files">
        {inside.items.length ? <><h3>Inside files <span>{inside.items.length}</span></h3>{results(inside.items)}</> : null}
        <p className="cw-note" style={{ margin: 0 }}>
          {inside.reading ? <><LoadingSpinner size={12} label="" /> Looking inside the files on this computer…</>
            : `${inside.items.length ? '' : 'The words stand in no file. '}Read on this computer: ${inside.read} ${inside.read === 1 ? 'file' : 'files'} with text.${inside.unread ? ` Not read: ${inside.unread}, because they are too large, locked or there was no time.` : ''} Drawings, pictures and files on network or cloud storage are found by name only.`}
        </p>
      </section>
    );
  };
  const copy = async (turn: ConversationTurn) => {
    const names = (turn.sections ?? []).flatMap((section) => section.items).concat(turn.sections ? [] : turn.evidence).map((item) => `- ${item.sourceTitle ?? 'Untitled'}`);
    const text = turn.answer && !turn.sections ? withoutCitations(turn.answer) : [turn.answer, ...names].filter(Boolean).join('\n');
    try { await navigator.clipboard.writeText(text || 'Nothing was found.'); showToast('Copied'); } catch { showToast('This could not be copied. Mark the text and copy it.'); }
  };
  const busy = Boolean(thread?.turns.some((turn) => turn.status === 'loading'));
  const starters = buildContextualStarters(context);

  const runStarter = (item: StarterPrompt) => {
    if (item.action === 'submit' && item.query) {
      onSubmit(item.query);
    } else if (item.action === 'attach') {
      const attachBtn = document.querySelector<HTMLButtonElement>('.cw-ai-window [data-testid="composer-attach"]');
      if (attachBtn) attachBtn.click();
      else document.querySelector<HTMLTextAreaElement>('.cw-ai-window textarea')?.focus();
    } else {
      document.querySelector<HTMLTextAreaElement>('.cw-ai-window textarea')?.focus();
    }
  };

  return (
    <div ref={list} className="cw-conversation" role="region" tabIndex={0} aria-label={thread?.title ?? 'New chat'} data-testid="ask-search-conversation">
      {!thread?.turns.length ? (
        <div className="cw-ai-welcome" data-testid="ai-welcome" key={context?.area ?? 'default'}>
          <div className="cw-ai-welcome-avatar" aria-hidden="true"><Sparkle size={22} /></div>
          <h3 className="cw-ai-welcome-title">How can I help you today?</h3>
          {about ? <p className="cw-turn-note" style={{ margin: 0 }}>Scoped to {about}</p> : null}
          <div className="cw-ai-starter-list">
            {starters.map((item) => (
              <button key={item.id} type="button" className="cw-ai-starter-btn" onClick={() => runStarter(item)}>
                <span className="cw-ai-starter-icon" aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
                {item.badge ? <span className="cw-ai-new-badge">{item.badge}</span> : null}
              </button>
            ))}
          </div>
        </div>
      ) : <>{about ? <p className="cw-turn-note">Only about {about}</p> : null}{thread.turns.map((turn) => (
        <article key={turn.id} className="cw-turn">
          <div className="cw-turn-question">
            {turn.query}
            {turn.fileNames?.length || turn.attached?.length ? <small>{[...(turn.fileNames ?? []), ...(turn.attached ?? []).map((item) => item.sourceTitle)].join(', ')}</small> : null}
          </div>
          <div className="cw-turn-answer" role="status">
            <p className="cw-turn-who"><Sparkle size={13} />{turn.askRequested && turn.answer && !turn.direct ? 'CWOS AI' : 'AI & Search'}</p>
            {turn.status === 'loading' ? (
              <div className="cw-thinking" data-testid="ai-thinking"><LoadingSpinner size={12} label="" />{turn.askRequested ? 'Thinking…' : 'Searching…'} <Seconds since={turn.startedAt ?? Date.now()} /></div>
            ) : turn.status === 'offline' ? (
              <SemanticBanner tone="warning" title="Search needs a connection">You can still open what is saved on this device.</SemanticBanner>
            ) : turn.status === 'cancelled' ? (
              <p>Stopped before an answer arrived. <Button disabled={offline || busy} onClick={() => onRetryTurn(turn)}>Try again</Button></p>
            ) : turn.status === 'error' ? (
              <div><SemanticBanner tone="error" title={turn.errorMessage ?? 'Workspace search is unavailable right now.'} /><Button disabled={offline || busy} onClick={() => onRetryTurn(turn)}>Try again</Button></div>
            ) : (
              <>
                {turn.status === 'restricted_ai' ? <SemanticBanner tone="advisory" title="AI cannot be used while this organisation is read-only. The search results stay below." /> : null}
                {turn.status === 'saved' ? <p className="cw-turn-note" data-testid="saved-answer-note">{turn.redacted ? 'This answer was removed, because you no longer have access to something it used.' : `Answer from ${turn.askedAt ? formatDateTime(turn.askedAt) : 'an earlier visit'}. It may be out of date.`}</p> : null}
                {turn.answer ? <AnswerText answer={turn.answer} sourceName={(id) => turn.evidence.find((item) => item.sourceRecordId === id)?.sourceTitle} onOpenSource={(id) => { const item = turn.evidence.find((known) => known.sourceRecordId === id); if (item) onOpenSource(item); }} /> : null}
                {found(turn)}
                {insideFiles(turn)}
                {turn.notes?.map((note) => <p key={note} className="cw-note" data-testid="search-note" style={{ margin: 0 }}>{note}</p>)}
                {turn.offerBrief ? <div><Button variant="secondary" disabled={offline || busy} onClick={() => onSubmit('Brief Me')}>Brief Me</Button></div> : null}
                {turn.helpTopic ? <div><Button variant="secondary" onClick={() => onOpenHelp(turn.helpTopic!)}>Open in Help & Guides</Button></div> : null}
                {aiReady && !turn.direct && !turn.askRequested ? <div><Button variant="secondary" disabled={offline || busy} onClick={() => onAskTurnAi(turn)}>Ask AI about these results</Button></div> : null}
                <div className="cw-turn-actions" data-testid="response-actions">
                  <ActionIcon label="Copy response" icon={<CopyIcon size={14} />} onClick={() => void copy(turn)} />
                  <ActionIcon label={thread.pinned ? 'Unpin chat' : 'Pin chat'} pressed={thread.pinned} icon={thread.pinned ? <PinnedIcon size={14} /> : <PinIcon size={14} />} onClick={() => onPin(!thread.pinned)} />
                  <ActionIcon label="Retry response" disabled={offline || busy} icon={<RetryIcon size={14} />} onClick={() => onRetryTurn(turn)} />
                </div>
              </>
            )}
          </div>
        </article>
      ))}</>}
    </div>
  );
}
