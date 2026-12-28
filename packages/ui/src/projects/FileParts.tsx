import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Alert, Breadcrumb, Checkbox, Input, Select, Tooltip, Tree, type InputRef, type TreeDataNode } from 'antd';
import { fileTypeOf } from '@cwos/domain';
import { Button } from '../components/Button';
import { CloseIcon, CloudStorageIcon, ComputerIcon, DropboxIcon, ExternalDriveIcon, FolderIcon, GoogleIcon, LockIcon, NetworkIcon, OneDriveIcon, SearchIcon, StorageIcon } from '../components/Icons';
import { WindowsAccessSwitch } from './FolderAccess';
import { ConfirmDialog, Dialog, PopoverMenu } from '../components/Overlays';
import { formatDateTime } from '../components/dateTime';
import { showToast } from '../components/Toast';
import { useTemporaryOverlay } from '../components/useTemporaryOverlay';

/** Shared by Work Space, Documents, Project Library and Library, so files behave the same in each (UX-103 to 111). */
export const STORAGE_NAMES: Record<string, string> = {
  local_fs: 'Local Disk',
  local_disk: 'Local Disk',
  nas_smb: 'NAS',
  nas: 'NAS',
  network_folder: 'Network Folder',
  cloud: 'Cloud Storage',
  google_drive: 'Google Drive',
  onedrive: 'OneDrive',
  dropbox: 'Dropbox',
  external_drive: 'External Drive'
};

export const StorageProviderIcon: React.FC<{ kind: string; size?: number }> = ({ kind, size = 14 }) => {
  switch (kind) {
    case 'local_fs':
    case 'local_disk':
      return <ComputerIcon size={size} />;
    case 'nas_smb':
    case 'nas':
    case 'network_folder':
      return <NetworkIcon size={size} />;
    case 'google_drive':
      return <GoogleIcon size={size} />;
    case 'onedrive':
      return <OneDriveIcon size={size} />;
    case 'dropbox':
      return <DropboxIcon size={size} />;
    case 'cloud':
      return <CloudStorageIcon size={size} />;
    case 'external_drive':
      return <ExternalDriveIcon size={size} />;
    default:
      return <StorageIcon size={size} />;
  }
};

export const StorageProviderBadge: React.FC<{
  kind: string;
  label?: string;
  size?: number;
  tooltip?: string;
  ready?: boolean;
}> = ({ kind, label, size = 14, tooltip, ready = true }) => {
  const text = label ?? STORAGE_NAMES[kind] ?? kind;
  const tip = tooltip ?? `${text}${ready ? '' : ' (currently unavailable)'}`;
  return (
    <Tooltip title={tip}>
      <span className="cw-storage-badge" data-storage-kind={kind} data-storage-ready={ready ? 'true' : 'false'}>
        <StorageProviderIcon kind={kind} size={size} />
        <span>{text}</span>
      </span>
    </Tooltip>
  );
};
const STATE_NAMES: Record<string, string> = { connected: 'Connected', disconnected: 'Disconnected', reauth_required: 'Sign in again', unavailable: 'Cannot be reached' };

export interface FileSource { connectionId: string; providerKind: string; displayName: string; state: string; isFolderRoot: boolean; disconnectedAt: string | null;
  /** On this computer, in the desktop app only. */
  storageLocationLabel?: string | null; connectedAt?: string }
interface FolderLike { connectionId: string; isDirectory: boolean; relativePath: string; displayName: string; availability: string }
export interface FilePlace { connectionId: string; /** Missing for the top folder of a source. */ identityId?: string; path: string; name: string }

/** The file is there and can be changed. Search cannot read inside a DWG, for example, but that does not make it unavailable. */
/** For a file in a folder that a colleague added on their computer. */
export const LockMark: React.FC = () => <Tooltip title="Only chosen people open this folder"><span className="cw-file-icon" role="img" aria-label="Only chosen people open this folder"><LockIcon size={12} /></span></Tooltip>;
export const ELSEWHERE = 'On another computer';
export const isReachable = (item: { availability: string }) => item.availability === 'available' || item.availability === 'unindexed_unsupported';

export const cleanPath = (path: string | null | undefined) => (path ?? '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
const placeKey = (place: Pick<FilePlace, 'connectionId' | 'path'>) => `${place.connectionId}::${place.path}`;
const parentOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

/** Every real folder a file can go to. A file that was added on its own has no folder, so it gives no place. */
export function folderPlaces<T extends FolderLike>(entries: T[], sources: FileSource[], identityOf: (entry: T) => string): FilePlace[] {
  const open = new Set(sources.filter((s) => s.isFolderRoot && !s.disconnectedAt && s.state !== 'disconnected').map((s) => s.connectionId));
  const places = new Map<string, FilePlace>();
  for (const source of sources) if (open.has(source.connectionId)) places.set(`${source.connectionId}::`, { connectionId: source.connectionId, path: '', name: source.displayName });
  for (const entry of entries) {
    if (!entry.isDirectory || !open.has(entry.connectionId) || !isReachable(entry)) continue;
    const place = { connectionId: entry.connectionId, identityId: identityOf(entry), path: cleanPath(entry.relativePath), name: entry.displayName };
    places.set(placeKey(place), place);
  }
  return [...places.values()].sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: 'base' }));
}

export const FolderTree: React.FC<{ places: FilePlace[]; value: string; onChange: (key: string) => void }> = ({ places, value, onChange }) => {
  const [search, setSearch] = useState('');
  const chain = (key: string) => {
    const at = key.indexOf('::');
    const keys = [`${key.slice(0, at)}::`];
    for (let path = key.slice(at + 2); path; path = parentOf(path)) keys.push(`${key.slice(0, at)}::${path}`);
    return keys;
  };
  const [expanded, setExpanded] = useState<string[]>(() => [...places.filter((p) => !p.path).map(placeKey), ...chain(value)]);
  useEffect(() => { if (value) setExpanded((prev) => [...new Set([...prev, ...chain(value).slice(1), `${value.slice(0, value.indexOf('::'))}::`])]); }, [value]);
  const needle = search.trim().toLowerCase();
  const { nodes, keys } = useMemo(() => {
    const found = needle ? new Set(places.filter((p) => p.name.toLowerCase().includes(needle)).flatMap((p) => chain(placeKey(p)))) : null;
    const byKey = new Map<string, TreeDataNode>();
    const top: TreeDataNode[] = [];
    for (const place of places) {
      const key = placeKey(place);
      if (found && !found.has(key)) continue;
      const node: TreeDataNode = { key, title: place.name, icon: <FolderIcon size={14} />, children: [] };
      byKey.set(key, node);
      const parent = place.path ? byKey.get(`${place.connectionId}::${parentOf(place.path)}`) : undefined;
      if (parent) parent.children!.push(node); else top.push(node);
    }
    return { nodes: top, keys: [...byKey.keys()] };
  }, [places, needle]);
  return (
    <div className="cw-folder-tree">
      <Input allowClear prefix={<SearchIcon size={14} />} aria-label="Search folders" placeholder="Search folders" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="cw-folder-tree-list">
        {nodes.length ? (
          <Tree treeData={nodes} showIcon blockNode selectedKeys={value ? [value] : []} expandedKeys={needle ? keys : expanded} onExpand={(next) => setExpanded(next.map(String))}
            onSelect={(next) => { if (next[0]) onChange(String(next[0])); }} aria-label="Folders" />
        ) : <p>{needle ? 'No folder has this name.' : 'There is no folder to choose yet. Add a folder first.'}</p>}
      </div>
    </div>
  );
};

const trailOf = (places: FilePlace[], place: FilePlace): FilePlace[] => {
  const trail = [place];
  for (let path = place.path; path;) {
    path = parentOf(path);
    const above = places.find((p) => p.connectionId === place.connectionId && p.path === path);
    if (above) trail.unshift(above);
  }
  return trail;
};

export interface TransferOptions { collisionPolicy: 'keep_both' | 'skip' | 'replace'; confirmReplace?: boolean; crossProviderApproved?: boolean }

/** Says so when a folder is too large to list to the end. A list that just stops would look complete. */
export const PartlyReadNote: React.FC<{ sources: Array<{ connectionId: string; displayName: string; entryCount: number; state: string; partlyRead?: boolean }> }> = ({ sources }) => {
  const large = sources.filter((source) => source.partlyRead && source.state !== 'disconnected');
  return large.length ? (
    <Alert type="info" showIcon data-testid="partly-read-note" title={`${large.map((source) => `“${source.displayName}”`).join(', ')} is too large to list to the end`}
      description={`${large.map((source) => source.entryCount.toLocaleString()).join(' and ')} files and folders of it are listed. To see others, add the folder inside it that you work in.`} />
  ) : null;
};

interface MovedFile { displayName: string; connectionId: string; relativePath: string; isDirectory?: boolean }

/**
 * Says that real files were moved, with Undo that moves them back to where they were.
 * Between two storages the original is gone, so there is no way back to offer.
 */
export function toastMoved<T extends MovedFile>(files: T[], to: Pick<FilePlace, 'connectionId' | 'name'>, places: FilePlace[], move: (file: T, place: FilePlace) => Promise<unknown>, done?: () => unknown) {
  const what = files.length === 1 ? `“${files[0]!.displayName}”` : `${files.length} ${files.some((f) => f.isDirectory) ? 'items' : 'files'}`;
  const homes = new Map(files.map((f) => [f, places.find((p) => placeKey(p) === `${f.connectionId}::${parentOf(cleanPath(f.relativePath))}`)]));
  const undo = async () => {
    const failed = await eachFile(files, (file) => move(file, homes.get(file)!));
    await done?.();
    showToast(failed.length ? `Not moved back: ${failed.map((f) => f.name).join(', ')}. ${failed[0]!.reason}` : `${what} moved back`);
  };
  showToast(`${what} moved to ${to.name}`, files.every((f) => homes.get(f) && f.connectionId === to.connectionId) ? undo : undefined);
}

/** Move to and Copy to: the real folder tree, with the button naming the chosen folder (UX-103). */
interface TransferDialogProps<T extends MovedFile> {
  operation: 'move' | 'copy';
  files: T[];
  places: FilePlace[];
  onNewFolder: (parent: FilePlace, name: string) => Promise<void>;
  /** Resolves with the files that failed and why. */
  onSubmit: (place: FilePlace, options: TransferOptions) => Promise<FileFailure[]>;
  /** Moves one file, for Undo. */
  onMoveBack?: (file: T, place: FilePlace) => Promise<unknown>;
  onMovedBack?: () => unknown;
  onClose: () => void;
}
export const TransferDialog = <T extends MovedFile>({ operation, files, places, onNewFolder, onSubmit, onMoveBack, onMovedBack, onClose }: TransferDialogProps<T>) => {
  const first = files[0]!;
  const home = `${first.connectionId}::${parentOf(cleanPath(first.relativePath))}`;
  const [target, setTarget] = useState(() => (places.some((p) => placeKey(p) === home) ? home : ''));
  const [collision, setCollision] = useState<TransferOptions['collisionPolicy']>('keep_both');
  const [confirmed, setConfirmed] = useState(false);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const place = places.find((p) => placeKey(p) === target);
  const folder = files.some((file) => file.isDirectory);
  const what = files.length === 1 ? `“${first.displayName}”` : `${files.length} ${folder ? 'items' : 'files'}`;
  /** A folder cannot go into itself or a folder inside it. */
  const inside = Boolean(place && files.some((f) => f.isDirectory && f.connectionId === place.connectionId && `${place.path}/`.startsWith(`${cleanPath(f.relativePath)}/`)));
  const verb = operation === 'move' ? 'Move' : 'Copy';
  const other = Boolean(place && files.some((f) => f.connectionId !== place.connectionId));
  const already = operation === 'move' && files.every((f) => `${f.connectionId}::${parentOf(cleanPath(f.relativePath))}` === target);
  const fail = (cause: unknown) => setError(cause instanceof Error ? cause.message : 'That did not work. Try again.');

  return (
    <Dialog open title={`${verb} ${what}`} onClose={() => { if (!busy) onClose(); }}>
      <FolderTree places={places} value={target} onChange={(key) => { setTarget(key); setError(''); }} />
      {place ? <Breadcrumb aria-label="Chosen folder" items={trailOf(places, place).map((step, index, all) => ({ key: placeKey(step), title: index < all.length - 1 ? <button type="button" className="cw-crumb" onClick={() => setTarget(placeKey(step))}>{step.name}</button> : <span className="cw-crumb" aria-current="true">{step.name}</span> }))} /> : null}
      {folderName === null ? (
        <div><Button disabled={!place || busy} onClick={() => setFolderName('')}>New Folder{place ? ` in ${place.name}` : ''}</Button></div>
      ) : (
        <form style={{ display: 'flex', gap: 8 }} onSubmit={(event) => {
          event.preventDefault();
          const name = folderName.trim();
          if (!name || !place) return;
          setBusy(true);
          onNewFolder(place, name).then(() => { setTarget(`${place.connectionId}::${place.path ? `${place.path}/` : ''}${name}`); setFolderName(null); }, fail).finally(() => setBusy(false));
        }}>
          <Input autoFocus aria-label="New folder name" placeholder="Folder name" value={folderName} onChange={(e) => setFolderName(e.target.value)} />
          <Button type="submit" variant="primary" disabled={!folderName.trim() || busy}>Create</Button>
          <Button onClick={() => setFolderName(null)}>Cancel</Button>
        </form>
      )}
      <label className="cw-field">
        <span>If the name is already used there</span>
        <Select aria-label="If the name is already used there" value={collision} onChange={(next) => { setCollision(next); setConfirmed(false); }}
          options={[{ value: 'keep_both', label: 'Keep both' }, { value: 'skip', label: folder ? 'Skip it' : 'Skip this file' }, ...(folder ? [] : [{ value: 'replace' as const, label: 'Replace the file that is there' }])]} />
      </label>
      {collision === 'replace' ? <Checkbox checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)}>Replace it. The old file cannot be brought back from here.</Checkbox> : null}
      {other ? <p className="cw-note">These folders are on different storage. {operation === 'move' ? `The app copies the ${folder ? 'folder' : 'file'}, checks it, then deletes the original.` : `The app copies the ${folder ? 'folder' : 'file'} and checks it.`}</p> : null}
      {error ? <p role="alert" className="cw-error-text">{error}</p> : null}
      <div className="cw-dialog-actions">
        <Button disabled={busy} onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={!place || already || inside || busy || folderName !== null || (collision === 'replace' && !confirmed)} onClick={() => {
          setBusy(true);
          setError('');
          onSubmit(place!, { collisionPolicy: collision, confirmReplace: collision === 'replace' ? confirmed : undefined, crossProviderApproved: other || undefined }).then((failed) => {
            onClose();
            // A file that was replaced cannot come back, so that move has no Undo.
            if (operation === 'move' && onMoveBack && !failed.length && collision !== 'replace') toastMoved(files, place!, places, onMoveBack, onMovedBack);
            else if (failed.length < files.length) showToast(`${files.length - failed.length === 1 && files.length === 1 ? what : `${files.length - failed.length} ${folder ? 'items' : 'files'}`} ${operation === 'move' ? 'moved' : 'copied'} to ${place!.name}`);
          }, fail).finally(() => setBusy(false));
        }}>{busy ? 'Working…' : already ? 'Already in this folder' : inside ? 'Not into itself' : place ? `${verb} to ${place.name}` : verb}</Button>
      </div>
    </Dialog>
  );
};

export interface FileFailure { name: string; reason: string }
/** Runs one change after the other and collects what failed, so one bad file never stops the rest. */
export async function eachFile<T extends { displayName: string }>(files: T[], change: (file: T) => Promise<unknown>): Promise<FileFailure[]> {
  const failed: FileFailure[] = [];
  for (const file of files) {
    try { await change(file); } catch (cause) { failed.push({ name: file.displayName, reason: cause instanceof Error ? cause.message : 'Not completed.' }); }
  }
  return failed;
}

/** One problem in the same words everywhere, or every file that did not change, by name (UX-108). */
export const FileProblems: React.FC<{ message?: string | null; failures?: { total: number; list: FileFailure[] } | null; onDismiss: () => void; testId?: string }> = ({ message, failures, onDismiss, testId }) =>
  message || failures?.list.length ? (
    <div role="alert" className="cw-file-problems" data-testid={testId}>
      <div>
        {message ? <span>{message}</span> : null}
        {failures?.list.length ? (
          <>
            <strong>{failures.total === 1 ? 'Not done' : `${failures.list.length} of ${failures.total} files were not changed`}</strong>
            <ul>{failures.list.map((f, i) => <li key={i}>{f.name}: {f.reason}</li>)}</ul>
          </>
        ) : null}
      </div>
      <Button size="row" variant="ghost" aria-label="Dismiss" onClick={onDismiss}><CloseIcon size={14} /></Button>
    </div>
  ) : null;

export function validateNewFolderName(raw: string): string | null {
  const name = raw.trim();
  if (!name) return 'Enter a folder name.';
  if (name.length > 120) return 'Folder name is too long.';
  if (/[<>:"/\\|?*]/.test(name) || [...name].some((c) => c.charCodeAt(0) < 32)) {
    return 'Folder names cannot contain / \\ : * ? " < > | characters.';
  }
  if (/[. ]$/.test(name) || /^\.+$/.test(name)) {
    return 'Folder names cannot end with a dot or space.';
  }
  return null;
}

export const NewFolderDialog: React.FC<{
  places: FilePlace[];
  parent?: FilePlace | null;
  sourcePathByConnection?: ReadonlyMap<string, { providerKind: string; label?: string | null; displayName: string }>;
  onCreate: (parent: FilePlace, name: string) => Promise<void>;
  onPickElsewhere?: (name: string) => Promise<void>;
  onClose: () => void;
}> = ({ places, parent, sourcePathByConnection, onCreate, onPickElsewhere, onClose }) => {
  const [name, setName] = useState('');
  const [target, setTarget] = useState(parent ? placeKey(parent) : places.length === 1 ? placeKey(places[0]!) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const place = parent ?? places.find((p) => placeKey(p) === target);
  const nameProblem = name ? validateNewFolderName(name) : null;
  const connInfo = place ? sourcePathByConnection?.get(place.connectionId) : undefined;
  const previewPath = place
    ? [connInfo?.label ?? connInfo?.displayName ?? place.name, place.path, name.trim()].filter(Boolean).join(connInfo?.label?.includes('\\') ? '\\' : '/')
    : null;

  const run = (work: Promise<void>) => {
    setBusy(true);
    setError('');
    work.then(onClose, (cause: unknown) => setError(cause instanceof Error ? cause.message : 'The folder could not be made. Try again.')).finally(() => setBusy(false));
  };
  return (
    <Dialog open title={parent ? `New Folder in “${parent.name}”` : 'New Folder'} onClose={() => { if (!busy) onClose(); }}>
      <form
        data-testid="new-folder-dialog"
        style={{ display: 'contents' }}
        onSubmit={(event) => {
          event.preventDefault();
          const problem = validateNewFolderName(name);
          if (problem) { setError(problem); return; }
          if (!place) { setError('Choose a destination folder first.'); return; }
          run(onCreate(place, name.trim()));
        }}
      >
        <label className="cw-field">
          <span>Folder name</span>
          <Input autoFocus aria-label="Folder name" placeholder="e.g. Design Development" value={name} onChange={(e) => { setName(e.target.value); setError(''); }} />
        </label>
        {!parent ? (
          <div className="cw-field">
            <span>Location</span>
            {places.length ? (
              <FolderTree places={places} value={target} onChange={(k) => { setTarget(k); setError(''); }} />
            ) : (
              <p className="cw-note" style={{ margin: 0 }}>No registered storage folder is open yet. Choose a physical location on your storage.</p>
            )}
          </div>
        ) : null}
        {previewPath ? (
          <div style={{ fontSize: 12, color: 'var(--cw-text-secondary)', overflowWrap: 'anywhere' }} data-testid="new-folder-destination-preview">
            <strong>Destination:</strong> {previewPath}
          </div>
        ) : null}
        {error || nameProblem ? <p role="alert" className="cw-error-text">{error || nameProblem}</p> : null}
        <div className="cw-dialog-actions">
          {!parent && onPickElsewhere ? (
            <Button disabled={!name.trim() || Boolean(nameProblem) || busy} onClick={() => run(onPickElsewhere(name.trim()))}>
              Choose Location…
            </Button>
          ) : null}
          <Button disabled={busy} onClick={onClose}>Cancel</Button>
          {place ? (
            <Button type="submit" variant="primary" loading={busy} data-testid="new-folder-create-btn" disabled={!name.trim() || Boolean(nameProblem) || busy}>
              Create
            </Button>
          ) : null}
        </div>
      </form>
    </Dialog>
  );
};

/** "New Folder", or "New Folder (2)" when that name is taken, as a file manager does it. */
export const freeName = (taken: (name: string) => boolean, first = 'New Folder') => {
  let name = first;
  for (let n = 2; taken(name); n += 1) name = `${first} (${n})`;
  return name;
};

/** A name that is written in its place in the list. Enter or a click elsewhere keeps it, Escape does not. */
export const NameEditor: React.FC<{ label: string; name: string; folder: boolean; isTaken: (name: string) => boolean; /** The unchanged name counts as well: a new folder has none yet. */ always?: boolean; onSave: (name: string) => Promise<void>; onDone: () => void }> = ({ label, name, folder, isTaken, always, onSave, onDone }) => {
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const over = useRef(false);
  const field = useRef<InputRef>(null);
  const next = value.trim();
  const problem = !next ? 'Type a name.' : isTaken(next) ? `“${next}” is already used here. Choose another name.` : '';
  const end = () => { over.current = true; onDone(); };
  const save = (leaving: boolean) => {
    if (over.current || busy) return;
    if ((!always && next === name) || (leaving && problem)) { end(); return; }
    if (problem) { setError(problem); return; }
    setBusy(true);
    onSave(next).then(end, (cause: unknown) => { setBusy(false); setError(cause instanceof Error ? cause.message : 'The name could not be saved. Try again.'); field.current?.focus(); });
  };
  const stop = (event: React.SyntheticEvent) => event.stopPropagation();
  return (
    <span className="cw-name-editor" onClick={stop} onDoubleClick={stop} onContextMenu={stop}>
      <Input ref={field} size="small" autoFocus aria-label={label} data-escape="self" data-testid="name-editor" value={value} readOnly={busy} status={error ? 'error' : undefined} aria-invalid={Boolean(error)}
        // The ending of a file name is not marked, so typing does not lose it.
        onFocus={(event) => { const dot = folder ? -1 : name.lastIndexOf('.'); event.target.setSelectionRange(0, dot > 0 ? dot : name.length); }}
        onChange={(event) => { setValue(event.target.value); setError(''); }} onBlur={() => save(true)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter') { event.preventDefault(); save(false); }
          else if (event.key === 'Escape') { event.preventDefault(); if (!busy) end(); }
        }} />
      {error ? <span role="alert" className="cw-name-error">{error}</span> : null}
    </span>
  );
};

export const RenameDialog: React.FC<{ name: string; onRename: (next: string) => Promise<void>; onClose: () => void }> = ({ name, onRename, onClose }) => {
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Dialog open title={`Rename “${name}”`} onClose={() => { if (!busy) onClose(); }}>
      <form style={{ display: 'contents' }} onSubmit={(event) => {
        event.preventDefault();
        if (!value.trim() || value.trim() === name) { onClose(); return; }
        setBusy(true);
        onRename(value.trim()).then(onClose, (cause: unknown) => setError(cause instanceof Error ? cause.message : 'The name could not be changed. Try again.')).finally(() => setBusy(false));
      }}>
        <label className="cw-field"><span>Name in your storage</span><Input autoFocus aria-label="New name" value={value} onChange={(e) => setValue(e.target.value)} /></label>
        {error ? <p role="alert" className="cw-error-text">{error}</p> : null}
        <div className="cw-dialog-actions">
          <Button disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!value.trim() || busy}>Rename</Button>
        </div>
      </form>
    </Dialog>
  );
};

/** The one file action that cannot be undone here, so it is red and asks first (UX-152). */
export const DeleteFileDialog: React.FC<{ file: { displayName: string; isDirectory: boolean } | null; onCancel: () => void; onConfirm: () => void | Promise<void> }> = ({ file, onCancel, onConfirm }) => (
  <ConfirmDialog open={Boolean(file)} title={`Delete “${file?.displayName ?? ''}” from Storage?`} destructive confirmLabel="Confirm" onCancel={onCancel} onConfirm={onConfirm}
    consequence={`This deletes the real ${file?.isDirectory ? 'folder and everything in it' : 'file'} from your storage. It goes to the Trash or Recycle Bin of that storage where there is one. Other places in Creative Work OS that show it lose it too. This operation cannot be undone from Creative Work OS.`} />
);

export const LocateDialog: React.FC<{ name: string; onLocate: (replace: boolean) => Promise<void>; onClose: () => void }> = ({ name, onLocate, onClose }) => {
  const [replace, setReplace] = useState(false);
  return (
    <Dialog open title={`Find “${name}”`} onClose={onClose}>
      <p style={{ margin: 0 }}>It is no longer where it was. Choose it in your storage. A file with the same name is not taken without asking.</p>
      <Checkbox checked={replace} onChange={(e) => setReplace(e.target.checked)}>Use the one I choose even if it is a different file</Checkbox>
      <div className="cw-dialog-actions"><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => void onLocate(replace).then(onClose)}>Choose…</Button></div>
    </Dialog>
  );
};

/** The folders and files a section shows. Storage itself is connected in Organisation Settings, Connections. */
export const SourcesDialog: React.FC<{
  section: string;
  /** The person's own folders. Nobody else is affected. */
  personal?: boolean;
  sources: FileSource[];
  canEdit: boolean;
  canForget: (source: FileSource) => boolean;
  onDisconnect: (source: FileSource) => Promise<void>;
  onReconnect: (source: FileSource) => Promise<void>;
  onForget?: (source: FileSource) => Promise<void>;
  onClose: () => void;
}> = ({ section, personal, sources, canEdit, canForget, onDisconnect, onReconnect, onForget, onClose }) => {
  const [asking, setAsking] = useState<{ kind: 'disconnect' | 'forget'; source: FileSource } | null>(null);
  return (
    <>
      <Dialog open title={`Folders shown in ${section}`} onClose={onClose}>
        {section === 'Library' && canEdit ? <p className="cw-note">Members can only open these files here. Whether they can change them on their computer is set in your storage: give Members the right to read this folder, not to write.</p> : null}
        {sources.length === 0 ? <p style={{ margin: 0 }}>No folder or file has been added yet.</p> : (
          <ul className="cw-source-list">
            {sources.map((source) => {
              const off = Boolean(source.disconnectedAt) || source.state === 'disconnected';
              return (
                <li key={source.connectionId}>
                  <div><strong>{source.displayName}</strong><span>{STORAGE_NAMES[source.providerKind] ?? 'Storage'} · {off ? 'Disconnected' : STATE_NAMES[source.state] ?? 'Cannot be reached'}</span>
                    {source.storageLocationLabel ? <span className="cw-source-place">{source.storageLocationLabel}</span> : null}
                    {source.connectedAt ? <span>Last connected {formatDateTime(source.connectedAt)}</span> : null}</div>
                  {!canEdit ? null : off ? (
                    <>
                      <Button onClick={() => void onReconnect(source)}>Reconnect</Button>
                      {onForget && canForget(source) ? <Button onClick={() => setAsking({ kind: 'forget', source })}>Delete its details…</Button> : null}
                    </>
                  ) : <Button onClick={() => setAsking({ kind: 'disconnect', source })}>Disconnect…</Button>}
                  {!off && !personal && canEdit && canForget(source) && source.isFolderRoot && source.storageLocationLabel && ['local_fs', 'nas_smb'].includes(source.providerKind) ? <WindowsAccessSwitch connectionId={source.connectionId} name={source.displayName} /> : null}
                </li>
              );
            })}
          </ul>
        )}
        <div className="cw-dialog-actions"><Button variant="primary" onClick={onClose}>Close</Button></div>
      </Dialog>
      <ConfirmDialog open={asking?.kind === 'disconnect'} title={`Disconnect “${asking?.source.displayName ?? ''}” from ${section}?`} confirmLabel="Disconnect"
        consequence={`Its files no longer show in ${section}${personal ? '' : ' or in Search, for everyone'}. The files stay in your storage, and their details come back when you reconnect.`}
        onCancel={() => setAsking(null)} onConfirm={() => { const { source } = asking!; setAsking(null); void onDisconnect(source); }} />
      <ConfirmDialog open={asking?.kind === 'forget'} title={`Delete the details of “${asking?.source.displayName ?? ''}”?`} confirmLabel="Delete details" destructive
        consequence="The app forgets this folder and everything written about its files: descriptions, Stages, Progress and reference numbers. Pins, Board places and attachments that point to them go too. You cannot undo this. The folder and its files stay in your storage."
        onCancel={() => setAsking(null)} onConfirm={() => { const { source } = asking!; setAsking(null); void onForget?.(source); }} />
    </>
  );
};

/**
 * Details beside the row, not over the list (UX-107). It takes the focus, Up and Down show the next file, and Space or
 * Escape closes it and goes back to the row.
 */
export const FileDetails: React.FC<{ rowId: string; name: string; rows: Array<readonly [string, React.ReactNode]>; preview?: React.ReactNode; actions?: React.ReactNode; onStep: (by: 1 | -1) => void; onClose: () => void; testId?: string }> = ({ rowId, name, rows, preview, actions, onStep, onClose, testId }) => {
  const panel = useRef<HTMLDivElement>(null);
  const rowElement = () => document.querySelector<HTMLElement>(`[data-row="${CSS.escape(rowId)}"]`);
  const [place, setPlace] = useState<React.CSSProperties>({ opacity: 0 });
  const close = (toRow: boolean) => { onClose(); if (toRow) rowElement()?.focus(); };
  useTemporaryOverlay(true, {
    contains: (path) => Boolean(panel.current && path.includes(panel.current)),
    dismiss: (reason) => close(reason === 'escape')
  });
  useLayoutEffect(() => {
    const row = rowElement();
    const box = panel.current;
    if (!box) return;
    row?.scrollIntoView({ block: 'nearest' });
    const at = row?.getBoundingClientRect();
    const height = box.offsetHeight;
    const width = box.offsetWidth;
    // Below the row when there is room. Otherwise at its far end, so the name in the row and the head of the page stay in view.
    const below = (at?.bottom ?? 80) + 4;
    const fits = below + height <= window.innerHeight - 8;
    const left = fits ? (at?.left ?? 0) + 40 : (at?.right ?? window.innerWidth) - width - 84;
    setPlace({ top: fits ? below : Math.max(8, window.innerHeight - height - 8), left: Math.max(8, Math.min(left, window.innerWidth - width - 8)) });
    box.focus({ preventScroll: true });
    // A preview arrives later and makes the card taller. It moves up then, so its end stays on the screen.
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(() => setPlace((now) => ({ ...now, top: Math.max(8, Math.min(Number(now.top ?? 8), window.innerHeight - box.offsetHeight - 8)) })));
    watch.observe(box);
    return () => watch.disconnect();
  }, [rowId]);
  return createPortal(
    <div ref={panel} role="dialog" aria-label={`Details of ${name}`} tabIndex={-1} className="cw-file-details" style={place} data-testid={testId}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); onStep(event.key === 'ArrowDown' ? 1 : -1); }
        else if (event.key === ' ') { event.preventDefault(); close(true); }
      }}>
      <div className="cw-file-details-head"><strong>{name}</strong><Button size="row" variant="ghost" aria-label="Close" onClick={() => close(true)}><CloseIcon size={14} /></Button></div>
      {preview}
      <dl>{rows.map(([label, value]) => <React.Fragment key={label}><dt>{label}</dt><dd>{value || 'Not set'}</dd></React.Fragment>)}</dl>
      {actions ? <div className="cw-dialog-actions">{actions}</div> : null}
    </div>, document.body);
};

const PICTURES: Record<string, string> = { PNG: 'image/png', JPG: 'image/jpeg', JPEG: 'image/jpeg', WEBP: 'image/webp', GIF: 'image/gif' };
const TEXTS = new Set(['TXT', 'MD', 'CSV', 'JSON']);
const DOCUMENTS = new Set(['PDF', 'DOCX', 'XLSX', 'PPTX', 'DWG', 'DOC', 'XLS', 'PPT', 'RVT', 'SKP', 'PSD', 'AI', 'INDD', 'HEIC', 'TIF', 'TIFF']);
/** Types that can be shown without opening another program, some of them only when their program is installed. */
export const canPreview = (name: string) => fileTypeOf(name) in PICTURES || TEXTS.has(fileTypeOf(name)) || DOCUMENTS.has(fileTypeOf(name));

/** A look at the file, read on this device only. Nothing is sent anywhere. */
export const FilePreview: React.FC<{ name: string; read?: () => Promise<{ bytes?: Uint8Array; picture?: string; text?: string; note?: string }> }> = ({ name, read }) => {
  const [seen, setSeen] = useState<{ picture?: string; text?: string; note?: string; problem?: string } | null>(null);
  const possible = Boolean(read) && canPreview(name);
  const reader = useRef(read);
  useEffect(() => {
    if (!possible) return;
    let current = true;
    reader.current!().then(({ bytes, ...ready }) => {
      if (!current) return;
      const type = fileTypeOf(name);
      if (!bytes) { setSeen(ready); return; }
      if (!(type in PICTURES)) { setSeen({ text: new TextDecoder().decode(bytes.subarray(0, 4000)) }); return; }
      const load = new FileReader();
      load.onload = () => { if (current) setSeen({ picture: String(load.result) }); };
      load.readAsDataURL(new Blob([bytes as BlobPart], { type: PICTURES[type] }));
    }, (cause: unknown) => { if (current) setSeen({ problem: cause instanceof Error ? cause.message : 'The file could not be read.' }); });
    return () => { current = false; };
  }, [name, possible]);
  if (!possible) return <p className="cw-note cw-file-preview-none">{canPreview(name) ? 'A preview shows in the desktop app, where the file is.' : `There is no preview for ${fileTypeOf(name) || 'this type'}. Open the file to see it.`}</p>;
  return (
    <div className="cw-file-preview" data-testid="file-preview">
      {!seen ? <span className="cw-quiet" role="status">Reading the file…</span> : seen.picture ? <img src={seen.picture} alt={`Preview of ${name}`} /> : seen.problem ? <span role="alert">{seen.problem}</span> : seen.text || !seen.note ? <pre>{seen.text || 'This file is empty.'}</pre> : null}
      {seen?.note ? <span className="cw-quiet">{seen.note}</span> : null}
    </div>
  );
};

/** One picture at a time, so a folder of photos does not fill the memory at once. */
let readingPictures: Promise<unknown> = Promise.resolve();
/** The photo itself, read on this device when it comes into view. Anything else shows what is given for its type. */
export const FilePicture: React.FC<{ name: string; read?: () => Promise<{ bytes?: Uint8Array; picture?: string }>; children: React.ReactNode }> = ({ name, read, children }) => {
  const [picture, setPicture] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const type = PICTURES[fileTypeOf(name)];
  const reader = useRef(read);
  reader.current = read;
  const possible = Boolean(read && type);
  useEffect(() => {
    if (!possible || !box.current) return;
    let current = true;
    const watch = new IntersectionObserver((seen) => {
      if (!seen.some((one) => one.isIntersecting)) return;
      watch.disconnect();
      // A photo that cannot be read keeps the sign of its type. Opening it says why.
      readingPictures = readingPictures.then(async () => {
        const answer = current ? await reader.current?.() : undefined;
        if (!answer || !current) return;
        if (answer.picture || !answer.bytes) { setPicture(answer.picture ?? ''); return; }
        const load = new FileReader();
        load.onload = () => { if (current) setPicture(String(load.result)); };
        load.readAsDataURL(new Blob([answer.bytes as BlobPart], { type }));
      }).catch(() => undefined);
    }, { rootMargin: '200px' });
    watch.observe(box.current);
    return () => { current = false; watch.disconnect(); };
  }, [possible, type, name]);
  return <div ref={box} className="cw-lib-picture">{picture ? <img src={picture} alt="" decoding="async" data-testid="file-picture" /> : children}</div>;
};

export function fileSizeText(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return 'Not known';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const step = bytes < 1 ? 0 : Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** step).toFixed(step ? 1 : 0)} ${units[step]}`;
}

/** This page in the desktop app, and where to get the app. A browser has it instead of the app itself. */
export interface DesktopApp { link: string; download: string | null }

/** What Documents are, beside the files people work on. */
export const ABOUT_DOCUMENTS = 'Final papers: contracts, permits and approvals. Working drawings stay in Project Files.';

/** Add files or a folder. In a browser it leads to the desktop app, so nobody meets a button that is off without a reason. */
export const AddFilesButton: React.FC<{ testId: string; primary?: boolean; disabled?: boolean; onAddFiles: () => Promise<void>; onAddFolder: () => Promise<void>; more?: React.ComponentProps<typeof PopoverMenu>['items']; desktopApp?: DesktopApp }> = ({ testId, primary, disabled, onAddFiles, onAddFolder, more = [], desktopApp }) => {
  const [asking, setAsking] = useState(false);
  if (desktopApp) return (
    <>
      <Button variant={primary ? 'primary' : 'secondary'} data-testid={testId} onClick={() => setAsking(true)}>+ Add</Button>
      {asking ? <DesktopOnlyDialog title="Add files in the desktop app" app={desktopApp} onClose={() => setAsking(false)}
        text="A browser cannot reach the folders on your computer. Add them in the desktop app, and they show here too. Your files stay where they are." /> : null}
    </>
  );
  return (
    <PopoverMenu triggerLabel="+ Add" {...(primary ? { triggerVariant: 'primary' as const } : {})} triggerTestId={testId} align={primary ? 'start' : 'end'} disabled={disabled} ariaLabel="Add files or a folder" items={[
      { id: 'add-files', label: 'Add Files', onSelect: () => void onAddFiles(), testId: 'documents-add-files-option' },
      { id: 'add-folder', label: 'Add Folder', onSelect: () => void onAddFolder(), testId: 'documents-add-folder-option' },
      ...more
    ]} />
  );
};

/** For what only the desktop app can do. It opens the same page there, and says what to do when nothing opens. */
export const DesktopOnlyDialog: React.FC<{ title: string; text: string; app: DesktopApp; onClose: () => void }> = ({ title, text, app, onClose }) => (
  <Dialog open title={title} onClose={onClose}>
    <p style={{ margin: 0 }}>{text}</p>
    <p className="cw-note">Nothing opens? Then the desktop app is not on this computer yet.{app.download ? '' : ' Ask the person who set up Creative Work OS for it.'}</p>
    <div className="cw-dialog-actions">
      {app.download ? <Button onClick={() => window.open(app.download!, '_blank', 'noopener')}>Get the desktop app</Button> : null}
      <Button variant="primary" onClick={() => { window.location.assign(app.link); }}>Open the desktop app</Button>
    </div>
  </Dialog>
);

/** In a browser a file cannot open. This says where it is and gives two ways on (UX-111). */
export const OpenElsewhereDialog: React.FC<{ file: { displayName: string; storageLocationLabel: string | null; connectionDisplayName: string }; appLink: string; onClose: () => void }> = ({ file, appLink, onClose }) => {
  const place = file.storageLocationLabel ?? file.connectionDisplayName;
  // A file that was added on its own is listed under its source, without its name.
  const path = place.endsWith(file.displayName) ? place : `${place}/${file.displayName}`;
  return (
    <Dialog open title={`Open “${file.displayName}”`} onClose={onClose}>
      <p style={{ margin: 0 }}>A browser cannot open files in your own storage. This file is here:</p>
      <code className="cw-path">{path}</code>
      <p className="cw-note">The link needs Creative Work OS for desktop on this computer.</p>
      <div className="cw-dialog-actions">
        <Button onClick={() => { navigator.clipboard.writeText(path).then(() => showToast('Path copied'), () => showToast('The path could not be copied. Select it and copy it yourself.')); }}>Copy path</Button>
        <Button variant="primary" onClick={() => { window.location.assign(appLink); }}>Open in the desktop app</Button>
      </div>
    </Dialog>
  );
};
