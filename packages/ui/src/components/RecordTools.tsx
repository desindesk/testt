import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Button } from './Button';
import { LoadingRows } from './Loading';
import { Dialog, type MenuItem } from './Overlays';
import { showToast } from './Toast';

export interface RecordRef { kind: 'note' | 'meeting' | 'task' | 'file'; id: string; title: string }

/** What AI & Search can do with one open record. Left out where it is not available, so no menu offers something that cannot work. */
export interface RecordTools { findRelated?: (record: RecordRef) => void; summarise?: (record: RecordRef) => void }
const Tools = createContext<RecordTools>({});
export const RecordToolsProvider = Tools.Provider;

export const useRecordTools = () => {
  const { findRelated, summarise } = useContext(Tools);
  return (record: RecordRef): MenuItem[] => [
    ...(summarise && (record.kind === 'note' || record.kind === 'meeting') ? [{ id: 'summarise', label: 'Summarise with AI…', onSelect: () => summarise(record) }] : []),
    ...(findRelated ? [{ id: 'find-related', label: 'Find related', onSelect: () => findRelated(record) }] : [])
  ];
};

/** A short summary of one Note or Meeting. Nothing is sent before the person says so, and the text itself is not changed. */
export const SummariseRecordDialog: React.FC<{ record: RecordRef; run: (requestId: string) => Promise<{ answer: string; note: string | null }>; onClose: () => void }> = ({ record, run, onClose }) => {
  const [result, setResult] = useState<{ answer: string; note: string | null } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** Kept while a request is tried again, so it counts once. */
  const requestId = useRef(crypto.randomUUID());
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const start = () => {
    setBusy(true);
    setError('');
    run(requestId.current).then((done) => { requestId.current = crypto.randomUUID(); if (alive.current) setResult(done); }, (cause: unknown) => { if (alive.current) setError(cause instanceof Error ? cause.message : 'The AI service is not available. Try again.'); })
      .finally(() => { if (alive.current) setBusy(false); });
  };
  return (
    <Dialog open title={`Summarise “${record.title}”`} onClose={onClose} description={`The text of this ${record.kind === 'note' ? 'Note' : 'Meeting, its Agenda and Minutes,'} is sent to OpenAI. Attached files are not sent.`}>
      {busy ? <LoadingRows label="Writing the summary" rowHeight={16} /> : null}
      {error ? <p role="alert" className="cw-error-text">{error}</p> : null}
      {result && !busy ? <><p style={{ whiteSpace: 'pre-wrap', margin: 0 }} data-testid="record-summary">{result.answer}</p><p className="cw-note">{result.note ? `${result.note} ` : ''}AI can be wrong. Check it against the text.</p></> : null}
      <div className="cw-dialog-actions">
        <Button onClick={onClose}>Close</Button>
        {result && !busy ? <Button onClick={() => navigator.clipboard.writeText(result.answer).then(() => showToast('Summary copied'), () => setError('It could not be copied.'))}>Copy</Button> : null}
        <Button variant="primary" disabled={busy} onClick={start}>{result ? 'Write again' : 'Summarise'}</Button>
      </div>
    </Dialog>
  );
};
