import React, { useState } from 'react';
import { Button, LoadingSpinner, SemanticBanner, Sparkle, TextField, formatDate, formatDateTime } from '@cwos/ui';
import { Button as AntButton } from 'antd';
import { stripRichTextToPlainText } from '@cwos/domain';
import type { SearchEvidence } from './api/client';

/** Notes are stored as rich text. The API keeps their markup so the AI boundary can escape it; people read plain text. */
const readableExcerpt = (excerpt: string) =>
  stripRichTextToPlainText(excerpt.replace(/<[^>]*$/, '')).replace(/\s+/g, ' ');

export type ConversationEvidenceItem = SearchEvidence;
const OPEN_LABEL: Record<string, string> = {
  task: 'Open Task', project: 'Open Project', project_about: 'Open Project', project_note: 'Open Project Notes', note_attachment: 'Open Project Notes', meeting: 'Open Meeting', event: 'Open Event',
  file_metadata: 'Open File', file_content: 'Open File', member: 'Open People', team: 'Open People', person_contact: 'Open Contacts', company_contact: 'Open Contacts', personal_board: 'Open Board'
};
const startText = (at: string) => (at.length === 10 ? `${formatDate(at)}, all day` : formatDateTime(at));

export interface ConversationTurn {
  id: string;
  query: string;
  askRequested: boolean;
  /** Names only. The files themselves are never kept with the conversation. */
  fileNames?: string[];
  /** `saved` is an answer from an earlier visit. It is a snapshot, never presented as current. */
  status: 'saved' | 'loading' | 'ready' | 'offline' | 'restricted_ai' | 'error' | 'cancelled';
  answer?: string;
  askedAt?: string;
  /** The server left out this answer, because access to something it used has ended. */
  redacted?: boolean;
  evidence: ConversationEvidenceItem[];
  /** Answered by fixed rules or by opening a form, so there are no results to ask about. */
  direct?: boolean;
  offerBrief?: boolean;
  /** Brief Me and What Needs Attention? show the same records in groups. */
  sections?: Array<{ label: string; total: number; items: ConversationEvidenceItem[] }>;
  nasDefaultPolicy?: string;
  errorMessage?: string;
}

export interface ConversationThread {
  id: string;
  title: string;
  scopeKey: string;
  updatedAt: string;
  turns: ConversationTurn[];
}

export function WorkspaceConversation({
  activeThread,
  threads,
  projectId,
  offline,
  restricted,
  backLabel,
  onBack,
  onNew,
  onResumeThread,
  onRenameThread,
  onDeleteThread,
  onAskTurnAi,
  onCancelTurn,
  onRetryTurn,
  onOpenSource,
  onSubmit
}: {
  activeThread: ConversationThread | null;
  threads: ConversationThread[];
  projectId?: string;
  offline: boolean;
  restricted: boolean;
  backLabel: string;
  onBack: () => void;
  onNew: () => void;
  onResumeThread: (threadId: string) => void;
  onRenameThread: (threadId: string, nextTitle: string) => void;
  onDeleteThread: (threadId: string) => void;
  onAskTurnAi: (threadId: string, turnId: string, query: string, scopeProjectId?: string) => void;
  onCancelTurn: () => void;
  onRetryTurn: (threadId: string, turn: ConversationTurn) => void;
  onOpenSource: (item: ConversationEvidenceItem) => void;
  onSubmit: (query: string) => void;
}) {
  const results = (items: ConversationEvidenceItem[]) => (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {items.map((item) => (
        <li key={item.sourceRecordId} className="cw-search-result-card">
          <span style={{ color: 'var(--cw-text-primary)', fontWeight: 500 }}>
            {item.citableExcerptOrField ? readableExcerpt(item.citableExcerptOrField) : (item.sourceTitle ?? 'Untitled')}{item.startsAt ? ` · ${startText(item.startsAt)}` : ''}
          </span>
          {OPEN_LABEL[item.sourceType ?? ''] ? <Button variant="ghost" size="sm" onClick={() => onOpenSource(item)}>{OPEN_LABEL[item.sourceType!]}</Button> : null}
        </li>
      ))}
    </ul>
  );
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  return (
    <section className="cw-conversation" aria-label="Personal conversation" data-testid="ask-search-conversation">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--cw-space-2)', marginBottom: 'var(--cw-space-4)' }}>
        <Button variant="ghost" size="sm" onClick={onBack}>
          {backLabel}
        </Button>
        <Button variant="ghost" size="sm" onClick={onNew}>
          New conversation
        </Button>
        {activeThread ? (
          <span style={{ fontSize: '12px', color: 'var(--cw-text-muted)', marginLeft: 'auto' }}>
            Private to your account · {activeThread.title}
          </span>
        ) : null}
      </div>

      {!activeThread || activeThread.turns.length === 0 ? (
        <div
          style={{
            padding: '14px 16px',
            borderRadius: 'var(--cw-radius-md)',
            border: '1px solid var(--cw-border-subtle)',
            background: 'var(--cw-bg-surface)',
            fontSize: '13px',
            color: 'var(--cw-text-secondary)',
            marginBottom: 'var(--cw-space-4)'
          }}
        >
          Ask a question or search your accessible Creative Work OS workspace using the search bar. Conversations stay private to your signed-in account.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)', marginBottom: 'var(--cw-space-4)' }}>
          {activeThread.turns.map((turn) => (
            <article
              key={turn.id}
              className="cw-answer-card"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--cw-space-3)'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px'
                }}
              >
                <span className="cw-ai-badge" aria-hidden="true">
                  <Sparkle size={15} />
                </span>
                <div
                  style={{
                    fontWeight: 600,
                    fontSize: '14px',
                    color: 'var(--cw-text-primary)',
                    background: 'var(--cw-user-bubble)',
                    padding: '6px 12px',
                    borderRadius: 'var(--cw-radius-md)'
                  }}
                >
                  {turn.query}
                  {turn.fileNames?.length ? <div style={{ fontWeight: 400, fontSize: '12px', color: 'var(--cw-text-secondary)' }}>{turn.fileNames.join(', ')}</div> : null}
                </div>
              </div>

              <div role="status" style={{ fontSize: '13.5px', color: 'var(--cw-text-secondary)' }}>
                {turn.status === 'offline' ? (
                  <SemanticBanner tone="warning" title="Offline search boundary">
                    Workspace search needs a connection for live server retrieval; offline access remains scoped to permitted local records only.
                  </SemanticBanner>
                ) : turn.status === 'loading' ? (
                  <span aria-live="polite" style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--cw-space-2)', color: 'var(--cw-ai)' }}>
                    <LoadingSpinner size={13} label="Processing" />
                    {turn.fileNames?.length ? 'Reading your files and preparing a response…' : turn.askRequested ? 'Preparing your response…' : projectId ? 'Searching this Project…' : 'Searching your workspace…'}
                    <Button variant="ghost" size="sm" onClick={onCancelTurn}>Cancel</Button>
                  </span>
                ) : turn.status === 'cancelled' ? (
                  <span style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
                    Stopped before results arrived.
                    <Button size="sm" disabled={offline} onClick={() => onRetryTurn(activeThread.id, turn)}>Search again</Button>
                  </span>
                ) : turn.status === 'error' ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
                    <SemanticBanner tone="error" title={turn.errorMessage ?? 'Workspace search is unavailable right now.'} />
                    <Button size="sm" disabled={offline} onClick={() => onRetryTurn(activeThread.id, turn)}>Try again</Button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
                    {turn.status === 'restricted_ai' ? (
                      <SemanticBanner
                        tone="advisory"
                        title="AI processing is unavailable while this organisation is read-only. Existing search results remain accessible below."
                      />
                    ) : null}
                    {turn.status === 'saved' ? (
                      <span data-testid="saved-answer-note" style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--cw-space-2)', fontSize: '12px' }}>
                        {turn.redacted ? 'This answer was removed, because you no longer have access to something it used.' : `Answer from ${turn.askedAt ? formatDateTime(turn.askedAt) : 'an earlier visit'}. It may be out of date.`}
                        <Button size="sm" variant="secondary" disabled={offline} onClick={() => onRetryTurn(activeThread.id, turn)}>Search again</Button>
                      </span>
                    ) : null}
                    {turn.answer ? <p style={{ margin: 0, color: 'var(--cw-text-primary)' }}>{turn.answer}</p> : null}
                    {turn.sections ? turn.sections.map((section) => (
                      <section key={section.label} aria-label={section.label}>
                        <h3 style={{ margin: '4px 0', fontSize: '13px', color: 'var(--cw-text-primary)' }}>{section.label} ({section.total})</h3>
                        {results(section.items)}
                        {section.total > section.items.length ? <span style={{ fontSize: '12px' }}>And {section.total - section.items.length} more.</span> : null}
                      </section>
                    )) : turn.evidence.length > 0 ? (
                      results(turn.evidence)
                    ) : turn.redacted || turn.answer ? null : (
                      <p style={{ margin: 0 }}>
                        Nothing matched these words in the records you can open. Search matches words in names, notes, Tasks, Meetings and files. It does not read Gmail or Outlook.
                      </p>
                    )}
                    {turn.nasDefaultPolicy ? (
                      <p style={{ margin: 0, fontSize: '12px', color: 'var(--cw-text-muted)' }}>
                        Coverage note: {turn.nasDefaultPolicy}
                      </p>
                    ) : null}
                  </div>
                )}
              </div>

              {turn.offerBrief ? <div><Button size="sm" variant="secondary" disabled={offline} onClick={() => onSubmit('Brief Me')}>Brief Me</Button></div> : null}
              {turn.direct || turn.status === 'loading' || turn.status === 'error' || turn.status === 'cancelled' ? null : (
              <div>
                <AntButton type="text" className="cw-ai-chip" disabled={turn.askRequested || offline} onClick={() => onAskTurnAi(activeThread.id, turn.id, turn.query, projectId)}>
                  <Sparkle size={13} style={{ color: 'var(--cw-ai)' }} />
                  {restricted && turn.status === 'restricted_ai'
                    ? 'AI unavailable (read-only)'
                    : 'Ask about these results'}
                </AntButton>
              </div>
              )}
            </article>
          ))}
        </div>
      )}

      {threads.length > 0 ? (
        <details data-testid="previous-conversations-panel">
          <summary style={{ cursor: 'pointer', fontSize: '13px', fontWeight: 500, color: 'var(--cw-text-secondary)' }}>
            Previous conversations ({threads.length})
          </summary>
          <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
            {threads.map((thread) => (
              <li
                key={thread.id}
                style={{
                  padding: '8px 10px',
                  borderRadius: 'var(--cw-radius-md)',
                  border: '1px solid var(--cw-border-subtle)',
                  background: thread.id === activeThread?.id ? 'var(--cw-bg-active-soft)' : 'var(--cw-bg-surface)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 'var(--cw-space-2)'
                }}
              >
                {renamingId === thread.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (renameDraft.trim()) {
                        onRenameThread(thread.id, renameDraft.trim());
                      }
                      setRenamingId(null);
                    }}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1 }}
                  >
                    <TextField
                      label="Conversation title"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                    />
                    <Button type="submit" size="sm" variant="primary">
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setRenamingId(null)}>
                      Cancel
                    </Button>
                  </form>
                ) : (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onResumeThread(thread.id)}
                    >
                      {thread.id === activeThread?.id ? `Active: ${thread.title}` : `Resume: ${thread.title}`}
                    </Button>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setRenamingId(thread.id);
                          setRenameDraft(thread.title);
                        }}
                      >
                        Rename
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onDeleteThread(thread.id)}
                      >
                        Delete
                      </Button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
