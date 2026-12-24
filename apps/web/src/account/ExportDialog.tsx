import React, { useEffect, useState } from 'react';
import { Button, Dialog, SemanticBanner } from '@cwos/ui';
import type { ExportManifest } from '@cwos/api-contracts';
import { webApiClient } from '../api/client';

export interface ExportTarget {
  scope: ExportManifest['scope'];
  label: string;
  projectId?: string;
}

const TITLES = { project: 'Export Project Data', organisation: 'Export Organisation Data', personal: 'Export My Data' };
const INCLUDED = {
  project: 'Project details, About, Notes, Tasks and comments, Events, Meetings with agenda and minutes, Project Contacts, Project Team, and a list of the files used in the Project.',
  organisation: 'Organisation details, Members, Teams, Contacts, a list of Library files, and every Project. Private Boards, private Tasks, reminders and AI conversations of other people are left out.',
  personal: 'Your profile and preferences, pins, private Boards, reminders, and saved AI conversations. Shared records that a Board or pin points to are not copied.'
};
const KIND_LABELS: Record<string, string> = { source_references: 'file references', ai_conversations: 'AI conversations', profile: 'profile' };
const kindLabel = (kind: string) => KIND_LABELS[kind] ?? kind.replaceAll('_', ' ');

/** Review, prepare, then download (UX §45). A package is offered only after the server has really built it. */
export const ExportDialog: React.FC<{ target: ExportTarget | null; onClose: () => void }> = ({ target, onClose }) => {
  const [job, setJob] = useState<{ id: string; manifest: ExportManifest } | null>(null);
  const [busy, setBusy] = useState<'prepare' | 'download' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { setJob(null); setBusy(null); setError(null); setSaved(false); }, [target]);
  if (!target) return null;

  const run = async (step: 'prepare' | 'download', work: () => Promise<void>) => {
    setBusy(step);
    setError(null);
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The export could not be prepared. Try again.');
    } finally {
      setBusy(null);
    }
  };
  const prepare = () => run('prepare', async () => {
    const { exportJobId, manifest } = await webApiClient.prepareExport(target.scope, target.projectId);
    setJob({ id: exportJobId, manifest });
  });
  const download = () => run('download', async () => {
    const file = await webApiClient.downloadExport(job!.id);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = `creative-work-os-${target.scope}-${job!.manifest.created_at.slice(0, 10)}.zip`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    setSaved(true);
  });

  const missing = job?.manifest.source_unavailable.length ?? 0;
  return (
    <Dialog open title={TITLES[target.scope]} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', fontSize: '13px' }}>
        <div><strong>{target.label}</strong></div>
        <div>{INCLUDED[target.scope]}</div>
        <div>One ZIP file with JSON, CSV and Markdown inside. Your own files stay in your storage and are not copied. It can contain private or sensitive details, so keep it safe.</div>
        {error ? <SemanticBanner tone="error" announce title={error} /> : null}
        {job ? (
          <div role="status" data-testid="export-ready" style={{ padding: '10px 12px', borderRadius: 'var(--cw-radius-md)', border: '1px solid var(--cw-border-subtle)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <strong>{job.manifest.partial_or_complete_status === 'complete' ? 'Ready to download' : 'Ready, with some parts left out'}</strong>
            <span>{Object.entries(job.manifest.counts).filter(([, n]) => n > 0).map(([kind, n]) => `${n} ${kindLabel(kind)}`).join(' · ') || 'There is nothing to export yet.'}</span>
            {missing ? <span>{missing === 1 ? '1 file could' : `${missing} files could`} not be checked right now, so {missing === 1 ? 'its name is' : 'their names are'} left out.</span> : null}
            {job.manifest.partial_or_complete_status === 'partial' && !missing ? <span>Names of items you can no longer open are left out.</span> : null}
            <span style={{ color: 'var(--cw-text-secondary)' }}>The download works for 24 hours, and only for you.</span>
          </div>
        ) : null}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--cw-space-2)' }}>
          <Button variant="secondary" onClick={onClose}>Close</Button>
          {job ? (
            <Button variant="primary" disabled={busy !== null} onClick={() => void download()}>{busy ? 'Downloading…' : saved ? 'Download again' : 'Download'}</Button>
          ) : (
            <Button variant="primary" disabled={busy !== null} onClick={() => void prepare()}>{busy ? 'Preparing…' : 'Prepare Export'}</Button>
          )}
        </div>
      </div>
    </Dialog>
  );
};
