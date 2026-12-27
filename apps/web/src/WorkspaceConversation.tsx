import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button, CopyIcon, formatDate, formatDateTime, LoadingSpinner, PinIcon, PinnedIcon, RetryIcon, SemanticBanner, showToast, Sparkle } from '@cwos/ui';
import { Avatar, Button as AntButton, Tooltip } from 'antd';
import { stripRichTextToPlainText } from '@cwos/domain';
import { AnswerText, citedIds, withoutCitations } from './ask/AnswerText';
import { arrangeResults, ResultIcon } from './ask/searchResults';
import type { StarterPrompt } from './ask/starterPrompts';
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

export function WorkspaceConversation({ thread, about, offline, onPin, onAskTurnAi, onRetryTurn, onOpenSource, onSubmit, onOpenHelp, onGo, aiReady, onShowInProject, projectName, starters }: {
  thread: ConversationThread | null;
  /** The Project a conversation is limited to. */
  about?: string;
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
  /** Ways to begin, for a conversation without a question yet. */
  starters: StarterPrompt[];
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

  return (
    <div ref={list} className="cw-conversation" role="region" tabIndex={0} aria-label={thread?.title ?? 'New chat'} data-testid="ask-search-conversation">
      {!thread?.turns.length ? (
        <div className="cw-conversation-empty" data-testid="ai-welcome">
          <Avatar size={40} className="cw-ai-avatar" icon={<Sparkle size={20} />} />
          <h2>How can I help you today?</h2>
          {about ? <p>This conversation is about {about} only.</p> : null}
          <ul aria-label="Ways to begin">{starters.map(({ label, query }) => <li key={label}><AntButton block disabled={offline} data-testid="ai-starter" onClick={() => onSubmit(query ?? label)}>{label}</AntButton></li>)}</ul>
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
