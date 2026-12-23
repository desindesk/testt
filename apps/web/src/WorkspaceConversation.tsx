import React, { useState } from 'react';
import { Button, LoadingSpinner, SemanticBanner, Sparkle, TextField } from '@cwos/ui';
import { Button as AntButton } from 'antd';
import { stripRichTextToPlainText } from '@cwos/domain';

/** Notes are stored as rich text. The API keeps their markup so the AI boundary can escape it; people read plain text. */
const readableExcerpt = (excerpt: string) =>
  stripRichTextToPlainText(excerpt.replace(/<[^>]*$/, '')).replace(/\s+/g, ' ');

export interface ConversationEvidenceItem {
  sourceType?: string;
  sourceRecordId: string;
  projectId?: string;
  sourceTitle?: string;
  citableExcerptOrField?: string | null;
}

export interface ConversationTurn {
  id: string;
  query: string;
  askRequested: boolean;
  /** Names only. The files themselves are never kept with the conversation. */
  fileNames?: string[];
  status: 'history' | 'loading' | 'ready' | 'offline' | 'restricted_ai' | 'error' | 'cancelled';
  answer?: string;
  evidence: ConversationEvidenceItem[];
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
  onOpenProjectSource,
  onOpenTask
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
  onOpenProjectSource?: (projectId: string) => void;
  onOpenTask?: (taskId: string, projectId: string | null) => void;
}) {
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
                {turn.status === 'history' ? <span>Submit your search again for current results.</span> : turn.status === 'offline' ? (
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
                    {turn.answer ? <p style={{ margin: 0, color: 'var(--cw-text-primary)' }}>{turn.answer}</p> : null}
                    {turn.evidence.length > 0 ? (
                      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {turn.evidence.map((item) => (
                          <li key={item.sourceRecordId} className="cw-search-result-card">
                            <span style={{ color: 'var(--cw-text-primary)', fontWeight: 500 }}>
                              {item.citableExcerptOrField ? readableExcerpt(item.citableExcerptOrField) : (item.sourceTitle ?? item.sourceRecordId)}
                            </span>
                            {item.sourceType === 'task' && onOpenTask ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => onOpenTask(item.sourceRecordId, item.projectId ?? null)}
                              >
                                Open Task
                              </Button>
                            ) : item.projectId && onOpenProjectSource ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => onOpenProjectSource(item.projectId!)}
                              >
                                Open Project
                              </Button>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p style={{ margin: 0 }}>
                        No matching project notes. Ask / Search checks only accessible Creative Work OS records and does not search external Gmail or Outlook mailboxes.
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

              {turn.status === 'loading' || turn.status === 'error' || turn.status === 'cancelled' ? null : (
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
