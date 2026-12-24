import React, { useEffect, useState } from 'react';
import { listAllSourceEntries } from '../api/sourceEntries';
import { Button, Dialog, ListStatus, type ComposerFile, type ListLoadState, type TaskProjectOption } from '@cwos/ui';
import type { CreativeWorkDesktopApi, DesktopSourceEntrySummary } from '@cwos/desktop-contracts';
import { Input, Select, Checkbox } from 'antd';

export interface WorkspaceFileRequest {
  resolve: (files: ComposerFile[]) => void;
  reject: (error: unknown) => void;
  /** Where the picker opens: the current Project's files, or the Organisation Library. */
  source: 'project' | 'library';
}

const PROJECT_SECTIONS = ['work_space', 'project_documents', 'project_library'] as const;
const LIBRARY = 'library';

/** Lists files the desktop app may already open, and reads only the ones chosen here. */
export function WorkspaceFilePicker({
  bridge, orgId, projects, initialProjectId, accept, request, onClose
}: {
  bridge: CreativeWorkDesktopApi;
  orgId: string;
  projects: TaskProjectOption[];
  initialProjectId: string | null;
  accept: string[];
  request: WorkspaceFileRequest;
  onClose: () => void;
}) {
  const [place, setPlace] = useState(request.source === 'library' ? LIBRARY : initialProjectId ?? projects[0]?.projectId ?? LIBRARY);
  const [filter, setFilter] = useState('');
  const [entries, setEntries] = useState<DesktopSourceEntrySummary[]>([]);
  const [state, setState] = useState<ListLoadState>('loading');
  const [chosen, setChosen] = useState<Map<string, DesktopSourceEntrySummary>>(new Map());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const contextId = place === LIBRARY ? orgId : place;

  useEffect(() => {
    let alive = true;
    setState('loading');
    setChosen(new Map());
    const sections = place === LIBRARY ? (['organisation_library'] as const) : PROJECT_SECTIONS;
    Promise.all(sections.map((sectionScope) => listAllSourceEntries(bridge, { contextId, sectionScope }))).then(
      (lists) => {
        if (!alive) return;
        const files = lists.flatMap((l) => l.entries).filter((e) => !e.isDirectory && e.availability === 'available' &&
          accept.includes(`.${e.displayName.split('.').pop()?.toLowerCase()}`));
        setEntries([...new Map(files.map((e) => [e.sourceIdentityId, e])).values()]);
        setState('ready');
      },
      () => { if (alive) setState('error'); });
    return () => { alive = false; };
  }, [bridge, contextId, place, accept]);

  const cancel = () => { request.resolve([]); onClose(); };
  const attach = async () => {
    setBusy(true);
    setError('');
    try {
      const files: ComposerFile[] = [];
      for (const entry of chosen.values()) {
        const { name, bytes } = await bridge.readSourceForAttachment({ sourceIdentityId: entry.sourceIdentityId, contextId });
        files.push({ key: entry.sourceIdentityId, file: new File([new Uint8Array(bytes)], name) });
      }
      request.resolve(files);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message.replace(/^Error invoking remote method '[^']+': (\w+: )?/, '') : 'The file could not be read.');
      setBusy(false);
    }
  };
  const visible = entries.filter((e) => `${e.relativePath} ${e.displayName}`.toLowerCase().includes(filter.trim().toLowerCase())).slice(0, 200);

  return (
    <Dialog open title="Attach from Creative Work OS" onClose={cancel}>
      <div className="cw-chat-picker">
        <Select style={{ minWidth: 120 }} className="cw-chat-search" aria-label="Project or Library" value={place} onChange={(value: string) => setPlace(value)}>
          {projects.map((p) => <Select.Option key={p.projectId} value={p.projectId}>{p.name}</Select.Option>)}
          <Select.Option value={LIBRARY}>Organisation Library</Select.Option>
        </Select>
        <Input type="search" className="cw-chat-search" aria-label="Filter files" placeholder="Filter files" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <div className="cw-chat-picker-list">
          {state !== 'ready' ? <ListStatus state={state} label="Files" /> : visible.length === 0 ? <p className="cw-menu-note">No readable files here.</p> : visible.map((entry) => (
            <Checkbox checked={chosen.has(entry.sourceIdentityId)} onChange={(e) => {
                const next = new Map(chosen);
                if (e.target.checked) next.set(entry.sourceIdentityId, entry);
                else next.delete(entry.sourceIdentityId);
                setChosen(next);
              }} key={entry.sourceIdentityId}><span>{entry.displayName}{entry.parentRelativePath ? <small>{entry.parentRelativePath}</small> : null}</span></Checkbox>
          ))}
        </div>
      </div>
      {error ? <p role="alert" className="cw-chat-notice">{error}</p> : null}
      <div className="cw-dialog-actions">
        <Button variant="secondary" onClick={cancel}>Cancel</Button>
        <Button variant="primary" disabled={chosen.size === 0 || busy} onClick={() => void attach()}>{busy ? 'Reading…' : 'Attach'}</Button>
      </div>
    </Dialog>
  );
}
