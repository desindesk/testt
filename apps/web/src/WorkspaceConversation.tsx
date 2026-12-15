import React, { useState } from 'react';
import { Button, SemanticBanner, Sparkle, TextField } from '@cwos/ui';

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
  status: 'history' | 'loading' | 'ready' | 'offline' | 'restricted_ai' | 'error';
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
  onOpenProjectSource?: (projectId: string) => void;
  onOpenTask?: (taskId: string, projectId: string | null) => void;
}) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  return (
    <section className="cw-conversation" aria-label="Personal conversation" data-testid="ask-search-conversation">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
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
            marginBottom: '16px'
          }}
        >
          Ask a question or search your accessible Creative Work OS workspace using the search bar. Conversations stay private to your signed-in account.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '16px' }}>
          {activeThread.turns.map((turn) => (
            <article
              key={turn.id}
              className="cw-answer-card"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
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
                    background: 'var(--cw-user-bubble, #F0F1F4)',
                    padding: '6px 12px',
                    borderRadius: 'var(--cw-radius-md)'
                  }}
                >
                  {turn.query}
                </div>
              </div>

              <div role="status" style={{ fontSize: '13.5px', color: 'var(--cw-text-secondary)' }}>
                {turn.status === 'history' ? <span>Submit your search again for current results.</span> : turn.status === 'offline' ? (
                  <SemanticBanner tone="warning" title="Offline search boundary">
                    Workspace search needs a connection for live server retrieval; offline access remains scoped to permitted local records only.
                  </SemanticBanner>
                ) : turn.status === 'loading' ? (
                  <span style={{ color: 'var(--cw-ai)' }}>Searching…</span>
                ) : turn.status === 'error' ? (
                  <SemanticBanner tone="error" title={turn.errorMessage ?? 'Workspace search is unavailable right now.'} />
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {turn.status === 'restricted_ai' ? (
                      <SemanticBanner
                        tone="advisory"
                        title="AI processing is unavailable while this organisation is read-only. Existing search results remain accessible below."
                      />
                    ) : null}
                    {turn.answer ? <p style={{ margin: 0, color: 'var(--cw-text-primary)' }}>{turn.answer}</p> : null}
                    {turn.evidence.length > 0 ? (
                      <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {turn.evidence.map((item) => (
                          <li key={item.sourceRecordId}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                              <span>{item.citableExcerptOrField ?? item.sourceTitle ?? item.sourceRecordId}</span>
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
                            </div>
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

              <div>
                <button
                  type="button"
                  className="cw-ai-chip"
                  disabled={turn.askRequested || offline || turn.status === 'loading'}
                  onClick={() => onAskTurnAi(activeThread.id, turn.id, turn.query, projectId)}
                >
                  <Sparkle size={13} style={{ color: 'var(--cw-ai)' }} />
                  {restricted && turn.status === 'restricted_ai'
                    ? 'AI unavailable (read-only)'
                    : 'Ask about these results'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {threads.length > 0 ? (
        <details data-testid="previous-conversations-panel">
          <summary style={{ cursor: 'pointer', fontSize: '13px', fontWeight: 500, color: 'var(--cw-text-secondary)' }}>
            Previous conversations ({threads.length})
          </summary>
          <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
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
                  gap: '8px'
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
