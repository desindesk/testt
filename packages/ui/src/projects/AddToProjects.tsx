import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Breadcrumb, Checkbox, Input, Radio, Tree, type TreeDataNode } from 'antd';
import { Button } from '../components/Button';
import { FolderIcon, SearchIcon } from '../components/Icons';
import { StatusPill } from '../components/InputsAndPills';
import { LoadingRows } from '../components/Loading';
import { Dialog, PopoverMenu } from '../components/Overlays';
import { FileTypeIcon, FolderMark } from '../explorer/Explorer';
import { ProjectMark } from '../explorer/ProjectMark';
import type { CloudProviderId, StorageLocationItem, StorageOverviewData, ExternalStorageProviderId } from '../storage/StorageConnectionsPanel';
import { cleanPath, FolderTree, STORAGE_NAMES, type FileFailure, type FilePlace, type TransferOptions } from './FileParts';
import type { WorkSpaceEntryItem } from './WorkSpaceTypes';

const names = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

export interface ProjectChoice {
  id: string;
  name: string;
  thumbnailUrl?: string | null;
  /** Section and Subsection. */
  place: string;
  /** Why nothing can be added here. Missing when it can. */
  reason?: string;
  pinned: boolean;
  recent: boolean;
}

/** What the dialog needs to know about a file, from any section. */
export type AddableItem = Pick<WorkSpaceEntryItem, 'inclusionId' | 'sourceIdentityId' | 'displayName' | 'isDirectory' | 'providerKind'>;

/** Why an item did not arrive, for each item and Project. */
export interface AddProblem extends FileFailure { project: string }

/**
 * Add to Projects. The file stays where it is and the Project shows it too. A real copy is a second, separate choice, and
 * it goes to one real folder of one Project.
 */
export const AddToProjectsDialog = <T extends AddableItem>({ items, projects, canCopy, copyTo, copyInto, loadPlaces, onAdd, onCopy, onClose }: {
  items: T[];
  /** Library files are only ever copied. Names the part of the Project the copy goes to. */
  copyTo?: string;
  /** Lets the person choose that part of the Project. */
  copyInto?: { options: string[]; onChange: (part: string) => void };
  projects: ProjectChoice[];
  /** Real copies need the desktop app and storage that can be reached. */
  canCopy: boolean;
  loadPlaces: (projectId: string) => Promise<FilePlace[]>;
  /** Resolves with what did not arrive. */
  onAdd: (items: T[], projectIds: string[]) => Promise<AddProblem[]>;
  onCopy: (items: T[], projectId: string, place: FilePlace, options: TransferOptions) => Promise<AddProblem[]>;
  onClose: () => void;
}) => {
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [mode, setMode] = useState<'show' | 'copy'>(copyTo ? 'copy' : 'show');
  const [places, setPlaces] = useState<FilePlace[] | 'loading' | { failed: string }>('loading');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<AddProblem[]>([]);
  const [error, setError] = useState('');
  const folders = items.filter((item) => item.isDirectory).length;
  const one = items.length === 1 ? items[0]! : null;
  const needle = search.trim().toLowerCase();
  const copyProject = mode === 'copy' ? chosen[0] : undefined;

  const groups = useMemo(() => {
    const left = [...projects].sort((a, b) => names.compare(a.name, b.name));
    if (needle) return [{ title: 'Found Projects', list: left.filter((p) => p.name.toLowerCase().includes(needle) || p.place.toLowerCase().includes(needle)) }];
    const pinned = left.filter((p) => p.pinned);
    const recent = left.filter((p) => p.recent && !p.pinned);
    return [{ title: 'Pin', list: pinned }, { title: 'Recent', list: recent }, { title: 'All Projects', list: left.filter((p) => !p.pinned && !p.recent) }].filter((group) => group.list.length);
  }, [projects, needle]);

  useEffect(() => {
    if (!copyProject) return;
    let current = true;
    setPlaces('loading');
    setTarget('');
    loadPlaces(copyProject).then((found) => { if (current) { setPlaces(found); if (found[0]) setTarget(`${found[0].connectionId}::${found[0].path}`); } },
      (cause: unknown) => { if (current) setPlaces({ failed: cause instanceof Error ? cause.message : 'The folders could not be read.' }); });
    return () => { current = false; };
  }, [copyProject, copyTo]);

  const place = Array.isArray(places) ? places.find((p) => `${p.connectionId}::${p.path}` === target) : undefined;
  const ready = chosen.length > 0 && (mode === 'show' || Boolean(place));
  const nameOf = (id: string) => projects.find((p) => p.id === id)?.name ?? 'the Project';
  const submit = () => {
    if (busy || !ready) return;
    setBusy(true);
    setError('');
    const left = problems.length ? items.filter((item) => problems.some((p) => p.name === item.displayName)) : items;
    (mode === 'show' ? onAdd(left, chosen) : onCopy(left, chosen[0]!, place!, { collisionPolicy: 'keep_both' }))
      .then((failed) => { if (failed.length) setProblems(failed); else onClose(); }, (cause: unknown) => setError(cause instanceof Error ? cause.message : 'That did not work. Try again.'))
      .finally(() => setBusy(false));
  };

  return (
    <Dialog open title={copyTo ? `Copy ${one ? `“${one.displayName}”` : `${items.length} items`} to a Project` : one ? `Add “${one.displayName}” to Projects` : `Add ${items.length} items to Projects`} onClose={() => { if (!busy) onClose(); }}>
      <Input autoFocus allowClear prefix={<SearchIcon size={14} />} aria-label="Search Projects" placeholder="Search Projects" value={search} onChange={(event) => setSearch(event.target.value)} />
      <div className="cw-project-choices" role="group" aria-label="Projects">
        {groups.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h3>{group.title}</h3>
            {group.list.map((project) => (
              <Checkbox key={project.id} data-testid={`add-to-${project.id}`} disabled={Boolean(project.reason) || busy} checked={chosen.includes(project.id)}
                onChange={(event) => { setProblems([]); setChosen(event.target.checked ? (mode === 'copy' ? [project.id] : [...chosen, project.id]) : chosen.filter((id) => id !== project.id)); }}>
                <span className="cw-project-choice"><ProjectMark name={project.name} url={project.thumbnailUrl} /><span><strong title={project.name}>{project.name}</strong><span className="cw-quiet">{project.reason ?? project.place}</span></span></span>
              </Checkbox>
            ))}
          </section>
        ))}
        {!groups.some((group) => group.list.length) ? <p className="cw-note">{needle ? 'No Project has this name.' : 'You have no Project yet.'}</p> : null}
      </div>
      {copyInto ? (
        <Radio.Group aria-label="Where in the Project" value={copyTo} disabled={busy} onChange={(event) => { setProblems([]); copyInto.onChange(event.target.value as string); }}>
          {copyInto.options.map((part) => <Radio key={part} value={part}>In {part}{part === 'Files' ? ', to work on it' : ', to keep as a reference'}</Radio>)}
        </Radio.Group>
      ) : null}
      {copyTo ? null : <Radio.Group aria-label="How to add" value={mode} disabled={busy} onChange={(event) => { setMode(event.target.value as 'show' | 'copy'); setChosen((ids) => ids.slice(0, event.target.value === 'copy' ? 1 : undefined)); setProblems([]); }} className="cw-add-modes">
        <Radio value="show">Show {items.length === 1 ? 'it' : 'them'} in the Project. {items.length === 1 ? 'The original stays' : 'The originals stay'} where {items.length === 1 ? 'it is' : 'they are'}.</Radio>
        <Radio value="copy" disabled={!canCopy}>Make a real copy in a Project folder{canCopy ? '' : ' (desktop app only)'}</Radio>
      </Radio.Group>}
      {mode === 'copy' && copyProject ? (
        places === 'loading' ? <LoadingRows label="Reading the folders of the Project" rowHeight={28} />
          : Array.isArray(places) ? (places.length ? <FolderTree places={places} value={target} onChange={setTarget} /> : <p className="cw-note">This Project has no folder that can be reached. Open the Project, go to {copyTo ?? 'Files'} and choose Add Folder first.</p>)
            : <p role="alert" className="cw-error-text">{places.failed}</p>
      ) : null}
      <p className="cw-note" data-testid="add-review">
        {!chosen.length ? `${items.length} selected${one ? `, on ${STORAGE_NAMES[one.providerKind]}` : ''}. Choose where to add ${items.length === 1 ? 'it' : 'them'}.`
          : mode === 'copy' ? place ? `A second ${!folders ? 'file' : one ? 'folder, with everything in it,' : 'copy of each'} is made in ${nameOf(chosen[0]!)} / ${place.name}. Changes to one do not reach the other.` : 'Choose a folder of this Project.'
            : `${chosen.map(nameOf).join(', ')}: people in ${chosen.length === 1 ? 'this Project' : 'these Projects'} see the name${folders ? ' and everything inside the folder' : ''}. They open ${items.length === 1 ? 'it' : 'them'} only with their own access to the storage. Your description, Stage and Progress stay with you.`}
      </p>
      {problems.length ? (
        <div role="alert" className="cw-file-problems"><div><strong>Some items could not be added.</strong><ul>{problems.map((p, i) => <li key={i}>{p.name} → {p.project}: {p.reason}</li>)}</ul></div></div>
      ) : null}
      {error ? <p role="alert" className="cw-error-text">{error}</p> : null}
      <div className="cw-dialog-actions">
        <Button disabled={busy} onClick={onClose}>{problems.length ? 'Close' : 'Cancel'}</Button>
        <Button variant="primary" data-testid="add-to-project-confirm" disabled={!ready || busy} onClick={submit}>{busy ? 'Working…' : problems.length ? 'Try again' : mode === 'copy' ? 'Copy to Project' : chosen.length > 1 ? `Add to ${chosen.length} Projects` : 'Add to Project'}</Button>
      </div>
    </Dialog>
  );
};

/** The other way round: choose from Workspace while a Project is open. It ends in the same Add to Projects. */
export const AddFromWorkspaceDialog: React.FC<{
  projectName: string;
  load: () => Promise<WorkSpaceEntryItem[]>;
  onAdd: (items: WorkSpaceEntryItem[]) => Promise<AddProblem[]>;
  onOpenWorkspace: () => void;
  onClose: () => void;
}> = ({ projectName, load, onAdd, onOpenWorkspace, onClose }) => {
  const [entries, setEntries] = useState<WorkSpaceEntryItem[] | null>(null);
  const [failed, setFailed] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<AddProblem[]>([]);
  const needle = useDeferredValue(search.trim().toLowerCase());
  useEffect(() => {
    let current = true;
    setFailed('');
    load().then((list) => { if (current) setEntries(list); }, (cause: unknown) => { if (current) setFailed(cause instanceof Error ? cause.message : 'Workspace could not be read.'); });
    return () => { current = false; };
  }, [attempt]);
  const { nodes, keys } = useMemo(() => {
    const top: TreeDataNode[] = [];
    const byKey = new Map<string, TreeDataNode>();
    const depth = (entry: WorkSpaceEntryItem) => (cleanPath(entry.relativePath) ? cleanPath(entry.relativePath).split('/').length : 0);
    const sorted = [...(entries ?? [])].sort((a, b) => depth(a) - depth(b) || Number(b.isDirectory) - Number(a.isDirectory) || names.compare(a.displayName, b.displayName));
    for (const entry of sorted) {
      if (needle && !entry.displayName.toLowerCase().includes(needle)) continue;
      const path = cleanPath(entry.relativePath);
      const node: TreeDataNode = { key: entry.inclusionId, title: <span title={entry.storageLocationLabel ?? undefined}>{entry.displayName}{needle ? <span className="cw-quiet"> {path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : entry.connectionDisplayName}</span> : null}</span>, icon: entry.isDirectory ? <FolderMark size={14} /> : <FileTypeIcon name={entry.displayName} size={14} />, children: [] };
      if (entry.isDirectory) byKey.set(`${entry.connectionId}::${path}`, node);
      const parent = needle || !path ? undefined : byKey.get(`${entry.connectionId}::${path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''}`);
      (parent ? parent.children! : top).push(node);
    }
    return { nodes: top, keys: [...byKey.values()].map((node) => node.key) };
  }, [entries, needle]);
  const picked = (entries ?? []).filter((entry) => chosen.includes(entry.inclusionId));
  return (
    <Dialog open title={`Add from Workspace to ${projectName}`} onClose={() => { if (!busy) onClose(); }}>
      <Input autoFocus allowClear prefix={<SearchIcon size={14} />} aria-label="Search Workspace" placeholder="Search your files and folders" value={search} onChange={(event) => setSearch(event.target.value)} />
      {failed ? <p role="alert" className="cw-error-text">{failed} <Button variant="ghost" onClick={() => setAttempt(attempt + 1)}>Try again</Button></p>
        : !entries ? <LoadingRows label="Reading Workspace" rowHeight={28} />
          : !entries.length ? <p className="cw-note">Nothing is in your Workspace yet. <Button variant="ghost" onClick={onOpenWorkspace}>Open Workspace</Button></p>
            : <div className="cw-folder-tree-list" data-testid="workspace-picker">
                {nodes.length ? <Tree key={needle ? 'found' : 'all'} treeData={nodes} showIcon blockNode checkable checkStrictly selectable={false} height={260} defaultExpandedKeys={keys.length < 200 ? keys : []} aria-label="Workspace files and folders"
                  checkedKeys={{ checked: chosen, halfChecked: [] }} onCheck={(next) => { setProblems([]); setChosen((Array.isArray(next) ? next : next.checked).map(String)); }} /> : <p>No file or folder has this name.</p>}
              </div>}
      <p className="cw-note">{chosen.length} selected. {picked.some((entry) => entry.isDirectory) ? 'A folder brings everything inside it. ' : ''}The originals stay where they are, and people in this Project see their names{picked.some((entry) => entry.isDirectory) ? ' and the names of everything inside' : ''}.</p>
      {problems.length ? <div role="alert" className="cw-file-problems"><div><strong>Some items could not be added.</strong><ul>{problems.map((p, i) => <li key={i}>{p.name}: {p.reason}</li>)}</ul></div></div> : null}
      <div className="cw-dialog-actions">
        <Button disabled={busy} onClick={onClose}>{problems.length ? 'Close' : 'Cancel'}</Button>
        <Button variant="primary" data-testid="add-from-workspace-confirm" disabled={!picked.length || busy} onClick={() => {
          setBusy(true);
          onAdd(problems.length ? picked.filter((entry) => problems.some((p) => p.name === entry.displayName)) : picked)
            .then((left) => { if (left.length) setProblems(left); else onClose(); }, (cause: unknown) => setProblems([{ name: projectName, project: projectName, reason: cause instanceof Error ? cause.message : 'Not completed.' }])).finally(() => setBusy(false));
        }}>{busy ? 'Adding…' : problems.length ? 'Try again' : 'Add to Project'}</Button>
      </div>
    </Dialog>
  );
};

const PROVIDERS: Array<[ExternalStorageProviderId, string]> = [['nas', 'Network Storage'], ['google_drive', 'Google Drive'], ['onedrive', 'OneDrive'], ['dropbox', 'Dropbox']];
const STATES = { connected: ['success', 'Connected'], read_only: ['warning', 'Read-only'], unavailable: ['warning', 'Not reachable'] } as const;

/** The folders of a signed-in cloud account, one level at a time. */
const CloudFolderDialog: React.FC<{ account: StorageLocationItem; load: (folderId: string) => Promise<Array<{ id: string; name: string }>>; onChoose: (folder: { id: string; name: string }) => Promise<void>; onBack: () => void; onClose: () => void }> = ({ account, load, onChoose, onBack, onClose }) => {
  const [trail, setTrail] = useState<Array<{ id: string; name: string }>>([{ id: '', name: account.name }]);
  const [folders, setFolders] = useState<Array<{ id: string; name: string }> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const here = trail.at(-1)!;
  useEffect(() => {
    let current = true;
    setFolders(null);
    setError('');
    load(here.id).then((found) => { if (current) setFolders(found); }, (cause: unknown) => { if (current) { setFolders([]); setError(cause instanceof Error ? cause.message : 'The folders could not be read.'); } });
    return () => { current = false; };
  }, [here.id]);
  return (
    <Dialog open title={`Choose a folder in ${account.name}`} onClose={() => { if (!busy) onClose(); }}>
      <Breadcrumb aria-label="Folder" items={trail.map((step, index) => ({ key: step.id || 'top', title: index < trail.length - 1 ? <button type="button" className="cw-crumb" onClick={() => setTrail(trail.slice(0, index + 1))}>{step.name}</button> : <span className="cw-crumb" aria-current="true">{step.name}</span> }))} />
      {!folders ? <LoadingRows label="Reading the folders" rowHeight={32} /> : (
        <ul className="cw-source-list" aria-label="Folders">
          {folders.map((folder) => <li key={folder.id}><Button variant="ghost" disabled={busy} onClick={() => setTrail([...trail, folder])}><FolderIcon size={16} /> {folder.name}</Button></li>)}
          {!folders.length && !error ? <li>There is no folder inside.</li> : null}
        </ul>
      )}
      {error ? <p role="alert" className="cw-error-text">{error}</p> : null}
      <p className="cw-note">The files stay in {account.name}. People here see their names, and open them there with their own access.</p>
      <div className="cw-dialog-actions">
        <Button disabled={busy} onClick={onBack}>Back</Button>
        <Button variant="primary" disabled={!here.id || busy} title={here.id ? undefined : 'Open the folder you want to add'} onClick={() => {
          setBusy(true);
          onChoose(here).catch((cause: unknown) => { setError(cause instanceof Error ? cause.message : 'It could not be added. Try again.'); setBusy(false); });
        }}>{busy ? 'Adding…' : here.id ? `Add “${here.name}”` : 'Add'}</Button>
      </div>
    </Dialog>
  );
};

/** Choose a folder on network or cloud storage that is connected on this computer, or connect one. */
export const ConnectedStorageDialog: React.FC<{
  load: () => Promise<StorageOverviewData>;
  onConnect: (provider: ExternalStorageProviderId) => Promise<void>;
  /** Opens the system's folder dialog in that storage. Resolves with false when the person cancels it. */
  onChoose: (locationId: string) => Promise<boolean>;
  onSignIn: (provider: CloudProviderId) => Promise<void>;
  /** A cloud account has no folder on this computer, so its folders are read and shown here. */
  loadFolders: (locationId: string, folderId: string) => Promise<Array<{ id: string; name: string }>>;
  onChooseCloud: (locationId: string, folder: { id: string; name: string }) => Promise<void>;
  onClose: () => void;
}> = ({ load, onConnect, onChoose, onSignIn, loadFolders, onChooseCloud, onClose }) => {
  const [browsing, setBrowsing] = useState<StorageLocationItem | null>(null);
  const [overview, setOverview] = useState<StorageOverviewData | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = (work: () => Promise<unknown>) => { setBusy(true); setError(''); work().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'That did not work. Try again.')).finally(() => setBusy(false)); };
  const read = async () => setOverview(await load());
  useEffect(() => run(read), []);
  if (browsing) return <CloudFolderDialog account={browsing} load={(folderId) => loadFolders(browsing.locationId, folderId)} onChoose={(folder) => onChooseCloud(browsing.locationId, folder).then(onClose)} onBack={() => setBrowsing(null)} onClose={onClose} />;
  return (
    <Dialog open title="Add from Connected Storage" onClose={() => { if (!busy) onClose(); }}>
      {!overview ? error ? null : <LoadingRows label="Reading connected storage" rowHeight={40} /> : overview.connections.length ? (
        <ul className="cw-source-list">
          {overview.connections.map((item) => (
            <li key={item.locationId}>
              <div><strong>{item.name}</strong><span>{PROVIDERS.find(([id]) => id === item.provider)?.[1] ?? 'Storage'} · {item.path}</span></div>
              <StatusPill tone={STATES[item.state][0]}>{item.account && item.state === 'unavailable' ? 'Sign in again' : STATES[item.state][1]}</StatusPill>
              <Button disabled={busy || item.state === 'unavailable'} onClick={() => { if (item.account) setBrowsing(item); else run(async () => { if (await onChoose(item.locationId)) onClose(); }); }}>Choose folder…</Button>
            </li>
          ))}
        </ul>
      ) : <p style={{ margin: 0 }}>No network or cloud storage is connected on this computer. Local Disk needs no connection.</p>}
      <div className="cw-connect-row"><span className="cw-quiet">Connect Storage</span>{PROVIDERS.map(([id, label]) => id !== 'nas' && overview?.signInTo?.includes(id) ? (
        <PopoverMenu key={id} triggerLabel={label} triggerVariant="secondary" ariaLabel={`Connect ${label}`} disabled={busy} menuWidth={260} items={[
          { id: 'sign-in', label: `Sign in to ${label}`, onSelect: () => run(async () => { await onSignIn(id); await read(); }) },
          { id: 'folder', label: 'Use its folder on this computer', onSelect: () => run(async () => { await onConnect(id); await read(); }) }
        ]} />
      ) : <Button key={id} disabled={busy} onClick={() => run(async () => { await onConnect(id); await read(); })}>{label}</Button>)}</div>
      {busy && overview ? <p role="status" className="cw-note">Working. If a sign-in page opened in your browser, finish it there.</p> : null}
      {error ? <p role="alert" className="cw-error-text">{error}</p> : null}
      <div className="cw-dialog-actions"><Button disabled={busy} onClick={onClose}>Close</Button></div>
    </Dialog>
  );
};
