import React, { useEffect, useState } from 'react';
import { Button } from '@cwos/ui';
import { webApiClient } from './api/client';

export function WorkspaceConversation({ questions, projectId, offline, restricted, backLabel, onBack, onNew }: {
  questions: string[]; projectId?: string; offline: boolean; restricted: boolean;
  backLabel: string; onBack: () => void; onNew: () => void;
}) {
  const [ask, setAsk] = useState(false);
  const [feedback, setFeedback] = useState<React.ReactNode>(null);
  const query = questions.at(-1);
  useEffect(() => {
    setFeedback(null);
    if (!query || offline || (restricted && ask)) return;
    const controller = new AbortController();
    void webApiClient.queryWorkspace(query, projectId, ask, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setFeedback(<>{result.answer && <p>{result.answer}</p>}
        {result.evidence.length ? <ul>{result.evidence.map(item =>
          <li key={item.sourceRecordId}>{item.citableExcerptOrField}</li>)}</ul> : <p>No matching project notes.</p>}</>);
    }).catch(() => { if (!controller.signal.aborted) setFeedback('Workspace search is unavailable.'); });
    return () => controller.abort();
  }, [query, projectId, offline, restricted, ask]);
  return <section className="cw-conversation" aria-label="Personal conversation">
    <Button variant="ghost" onClick={onBack}>{backLabel}</Button>
    <Button variant="ghost" onClick={onNew}>New conversation</Button>
    {questions.map((q, i) => <p key={i}>{q}</p>)}
    {query && <><div role="status">{offline ? 'Workspace search needs a connection.' :
      restricted && ask ? 'AI processing is unavailable while this organisation is read-only.' : feedback ?? 'Searching…'}</div>
      <Button variant="secondary" onClick={() => setAsk(true)} disabled={ask || offline}>Ask about these results</Button></>}
  </section>;
}
