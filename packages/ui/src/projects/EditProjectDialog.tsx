import React, { useRef, useState } from 'react';
import { Input } from 'antd';
import { Button } from '../components/Button';
import { validateAndPrepareImageFile } from '../components/ImageAssetPicker';
import { Dialog } from '../components/Overlays';
import { ProjectMark } from '../explorer/ProjectMark';

/** The name and the cover of a Project. Its real folder keeps its own name. */
export const EditProjectDialog: React.FC<{
  project: { name: string; thumbnailUrl?: string | null };
  part: 'name' | 'cover';
  onSave: (patch: { name?: string; coverUrl?: string | null }) => Promise<void>;
  onClose: () => void;
}> = ({ project, part, onSave, onClose }) => {
  const [name, setName] = useState(project.name);
  const [cover, setCover] = useState(project.thumbnailUrl ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement | null>(null);
  const patch = part === 'name' ? (name.trim() && name.trim() !== project.name ? { name: name.trim() } : null) : cover !== (project.thumbnailUrl ?? null) ? { coverUrl: cover } : null;
  const fail = (cause: unknown) => setError(cause instanceof Error ? cause.message : 'The change could not be saved. Try again.');
  return (
    <Dialog open title={part === 'name' ? `Rename “${project.name}”` : `Cover of “${project.name}”`} onClose={() => { if (!busy) onClose(); }}>
      <form style={{ display: 'contents' }} onSubmit={(event) => {
        event.preventDefault();
        if (!patch) { onClose(); return; }
        setBusy(true);
        setError('');
        onSave(patch).then(onClose, fail).finally(() => setBusy(false));
      }}>
        {part === 'name' ? (
          <>
            <label className="cw-field"><span>Project name</span><Input autoFocus maxLength={200} aria-label="Project name" value={name} onChange={(event) => setName(event.target.value)} /></label>
            <p className="cw-note">The folder in your storage keeps its name.</p>
          </>
        ) : (
          <div className="cw-cover-edit">
            <ProjectMark name={project.name} url={cover} large />
            <input ref={file} type="file" hidden accept="image/png,image/jpeg,image/webp" data-testid="project-cover-file" onChange={(event) => {
              const chosen = event.target.files?.[0];
              event.target.value = '';
              if (chosen) { setError(''); validateAndPrepareImageFile(chosen, true).then(setCover, fail); }
            }} />
            <Button onClick={() => file.current?.click()}>Choose picture…</Button>
            {cover ? <Button variant="ghost" onClick={() => setCover(null)}>Remove cover</Button> : null}
          </div>
        )}
        {error ? <p role="alert" className="cw-error-text">{error}</p> : null}
        <div className="cw-dialog-actions"><Button disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={!patch || busy}>{busy ? 'Saving…' : 'Save'}</Button></div>
      </form>
    </Dialog>
  );
};
