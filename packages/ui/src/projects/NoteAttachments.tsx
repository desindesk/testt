import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Checkbox, Input } from 'antd';
import { Button } from '../components/Button';
import { SearchIcon } from '../components/Icons';
import { StatusPill } from '../components/InputsAndPills';
import { LearnMore } from '../components/LearnMore';
import { LoadingRows } from '../components/Loading';
import { Dialog, PopoverMenu, type MenuItem } from '../components/Overlays';
import { showToast } from '../components/Toast';
import { FileTypeIcon } from '../explorer/Explorer';
import { FileProblems, TransferDialog, type FileFailure, type FilePlace, type TransferOptions } from './FileParts';
import type { OverviewNoteAttachmentItem } from './OverviewTypes';

/** A file that is already in this Project or in the Library. */
export interface AttachableFile { inclusionId: string; displayName: string; where: string }
/** A file the person just chose on this computer. */
export interface PickedFile { selectionToken: string; displayName: string }

/** What the app can do with the files of a Note. A browser cannot reach files on a computer, so it has only the first part. */
export interface NoteAttachmentActions {
  loadFiles: () => Promise<AttachableFile[]>;
  attach: (noteId: string, files: AttachableFile[]) => Promise<FileFailure[]>;
  remove: (noteId: string, attachmentId: string) => Promise<void>;
  open: (attachment: OverviewNoteAttachmentItem) => Promise<void> | void;
  onThisComputer?: {
    /** The system's file dialog. Null when the person cancels it. */
    pick: () => Promise<PickedFile[] | null>;
    link: (noteId: string, files: PickedFile[]) => Promise<FileFailure[]>;
    /** The real folders of this Project, and the one used last for its Notes. */
    loadPlaces: () => Promise<{ places: FilePlace[]; last: { connectionId: string; path: string } | null }>;
    newFolder: (parent: FilePlace, name: string) => Promise<void>;
    /** Copies each file into the folder, checks the copy, and only then attaches it. */
    saveCopies: (noteId: string, files: PickedFile[], place: FilePlace, options: TransferOptions) => Promise<FileFailure[]>;
  };
}

const reasonOf = (cause: unknown) => (cause instanceof Error ? cause.message : 'That did not work. Try again.');
/** The folder a file is in. A file that was added on its own has no folder to name. */
const whereOf = (file: OverviewNoteAttachmentItem) => [file.connectionDisplayName, ...file.relativePath.split(/[\\/]/).slice(0, -1)].filter((part) => part && part !== file.displayName).join(' / ') || 'Added on its own';
const counted = (n: number) => (n === 1 ? '1 file' : `${n} files`);

const ChooseFilesDialog: React.FC<{ load: () => Promise<AttachableFile[]>; attached: ReadonlySet<string>; onAttach: (files: AttachableFile[]) => Promise<void>; onClose: () => void }> = ({ load, attached, onAttach, onClose }) => {
  const [files, setFiles] = useState<AttachableFile[] | null>(null);
  const [failed, setFailed] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    setFailed('');
    load().then((found) => { if (current) setFiles(found); }, (cause: unknown) => { if (current) setFailed(reasonOf(cause)); });
    return () => { current = false; };
  }, [attempt]);
  const needle = search.trim().toLowerCase();
  const found = useMemo(() => (files ?? []).filter((file) => !needle || `${file.displayName} ${file.where}`.toLowerCase().includes(needle)), [files, needle]);
  return (
    <Dialog open title="Attach files of this Project" onClose={() => { if (!busy) onClose(); }}>
      <Input autoFocus allowClear prefix={<SearchIcon size={14} />} aria-label="Search files" placeholder="Search files" value={search} onChange={(event) => setSearch(event.target.value)} />
      {failed ? <p role="alert" className="cw-error-text">{failed} <Button variant="ghost" onClick={() => setAttempt(attempt + 1)}>Try again</Button></p>
        : !files ? <LoadingRows label="Reading the files" rowHeight={36} />
          : !found.length ? <p className="cw-note">{files.length ? 'No file has this name.' : 'This Project has no files yet. Add a folder in Project Work Space first.'}</p>
            : (
              <div className="cw-project-choices" role="group" aria-label="Files">
                {found.slice(0, 200).map((file) => (
                  <Checkbox key={file.inclusionId} disabled={busy || attached.has(file.inclusionId)} checked={attached.has(file.inclusionId) || chosen.includes(file.inclusionId)}
                    onChange={(event) => setChosen(event.target.checked ? [...chosen, file.inclusionId] : chosen.filter((id) => id !== file.inclusionId))}>
                    <span className="cw-project-choice"><FileTypeIcon name={file.displayName} /><span><strong title={file.displayName}>{file.displayName}</strong><span className="cw-quiet">{attached.has(file.inclusionId) ? 'Already attached' : file.where}</span></span></span>
                  </Checkbox>
                ))}
                {found.length > 200 ? <p className="cw-note">The first 200 of {found.length}. Search to find the others.</p> : null}
              </div>
            )}
      <p className="cw-note">The files stay where they are. The Note only points to them.</p>
      <div className="cw-dialog-actions">
        <Button disabled={busy} onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={!chosen.length || busy} onClick={() => {
          setBusy(true);
          void onAttach((files ?? []).filter((file) => chosen.includes(file.inclusionId))).finally(() => setBusy(false));
        }}>{busy ? 'Attaching…' : chosen.length ? `Attach ${counted(chosen.length)}` : 'Attach'}</Button>
      </div>
    </Dialog>
  );
};

/** The files of a Note. A file is attached only once it really is where the Note says. */
export const NoteAttachments: React.FC<{
  noteId: string | null;
  attachments: OverviewNoteAttachmentItem[];
  canEdit: boolean;
  isOffline: boolean;
  actions: NoteAttachmentActions;
  /** The Note is saved once it has a title. Without one there is nothing to attach to yet. */
  onNeedsTitle: () => void;
}> = ({ noteId, attachments, canEdit, isOffline, actions, onNeedsTitle }) => {
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState<{ files: PickedFile[]; places: FilePlace[]; last: { connectionId: string; path: string } | null } | null>(null);
  const [problem, setProblem] = useState<{ message?: string; failures?: { total: number; list: FileFailure[] } } | null>(null);
  const [busy, setBusy] = useState(false);
  const open = useRef(noteId);
  open.current = noteId;
  const here = actions.onThisComputer;

  const settle = (failed: FileFailure[], total: number, note: string) => {
    if (failed.length < total) showToast(`${counted(total - failed.length)} attached`);
    if (failed.length && open.current === note) setProblem({ failures: { total, list: failed } });
  };
  /** One thing at a time, and every failure is said here. */
  const run = (work: (note: string) => Promise<void>) => () => {
    setProblem(null);
    if (!noteId) { onNeedsTitle(); return; }
    setBusy(true);
    work(noteId).catch((cause: unknown) => setProblem({ message: reasonOf(cause) })).finally(() => setBusy(false));
  };
  const items: MenuItem[] = [
    { id: 'attach-project-file', label: 'File of this Project…', onSelect: run(async () => setChoosing(true)) },
    ...(here ? [
      { id: 'attach-computer-file', label: 'File on this computer…', onSelect: run(async (note) => { const picked = await here.pick(); if (picked?.length) settle(await here.link(note, picked), picked.length, note); }) },
      { id: 'attach-copy', label: 'Save a copy in the Project…', onSelect: run(async () => {
        const { places, last } = await here.loadPlaces();
        if (!places.length) throw new Error('This Project has no folder that can be reached. Add one in Project Work Space first.');
        const files = await here.pick();
        if (files?.length) setSaving({ files, places, last });
      }) }
    ] : [])
  ];

  return (
    <section aria-label="Attachments" data-testid="note-attachments-section" className="cw-note-files">
      <div className="cw-note-files-head">
        <h3>Attachments</h3>
        {canEdit ? <PopoverMenu triggerLabel="+ Add Attachment" triggerVariant="secondary" triggerTestId="add-attachment-btn" ariaLabel="Add attachment" menuWidth={260} disabled={isOffline || busy} items={items}
          header={here ? undefined : 'Files on your computer are attached in the desktop app.'} /> : null}
      </div>
      <FileProblems message={problem?.message} failures={problem?.failures} onDismiss={() => setProblem(null)} testId="attachment-status-message" />
      {busy ? <p role="status" className="cw-note">Working…</p> : null}
      {!attachments.length ? <p className="cw-note">No files attached. <LearnMore topic="note_files" about="the files of a Note" /></p> : (
        <ul>
          {attachments.map((file) => (
            <li key={file.id} data-testid={`note-attachment-${file.id}`}>
              <FileTypeIcon name={file.displayName} />
              <div><strong title={file.displayName}>{file.displayName}</strong><span className="cw-quiet">{whereOf(file)}</span>
                {file.collaboratorWarning ? <span className="cw-quiet">{file.collaboratorWarning}</span> : null}</div>
              {file.availability !== 'available' ? <StatusPill tone="warning">{file.availability === 'permission_revoked' ? 'No storage access' : 'Cannot be reached'}</StatusPill>
                : <Button variant="ghost" aria-label={`Open ${file.displayName}`} onClick={() => void actions.open(file)}>Open</Button>}
              {canEdit && noteId ? <Button variant="ghost" disabled={isOffline} aria-label={`Remove ${file.displayName}`} title="The file itself stays in your storage" onClick={() => {
                actions.remove(noteId, file.id).then(() => showToast(`${file.displayName} is no longer attached. The file stays in your storage.`), (cause: unknown) => setProblem({ message: reasonOf(cause) }));
              }}>Remove</Button> : null}
            </li>
          ))}
        </ul>
      )}
      {choosing && noteId ? <ChooseFilesDialog load={actions.loadFiles} attached={new Set(attachments.flatMap((file) => (file.fileInclusionId ? [file.fileInclusionId] : [])))} onClose={() => setChoosing(false)}
        onAttach={async (files) => { try { settle(await actions.attach(noteId, files), files.length, noteId); } catch (cause) { setProblem({ message: reasonOf(cause) }); } setChoosing(false); }} /> : null}
      {saving && noteId && here ? (
        <TransferDialog operation="copy" places={saving.places} files={saving.files.map((file) => ({ displayName: file.displayName, connectionId: saving.last?.connectionId ?? '', relativePath: `${saving.last?.path ? `${saving.last.path}/` : ''}${file.displayName}` }))}
          onNewFolder={async (parent, name) => { await here.newFolder(parent, name); setSaving({ ...saving, places: (await here.loadPlaces()).places }); }}
          onSubmit={async (place, options) => { const failed = await here.saveCopies(noteId, saving.files, place, options); if (failed.length) setProblem({ failures: { total: saving.files.length, list: failed } }); return failed; }}
          onClose={() => setSaving(null)} />
      ) : null}
    </section>
  );
};
