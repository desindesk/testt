import React, { useEffect, useRef, useState } from 'react';
import { Button } from '../components/Button';
import { ChevronDown, ChevronUp, DragHandleIcon, EditIcon } from '../components/Icons';
import { useTemporaryOverlay } from '../components/useTemporaryOverlay';
import { LoadingRows, LoadingSpinner } from '../components/Loading';
import type { OrgStageConfigItem } from './OrgSettingsPanels';
import { Input } from 'antd';

export interface InlineStageConfiguration {
  load: () => Promise<OrgStageConfigItem[]>;
  save: (stages: OrgStageConfigItem[]) => Promise<void>;
  rename: (id: string, expectedLabel: string, label: string) => Promise<OrgStageConfigItem[]>;
}

export function InlineStageEditor({ mode, configuration, onClose, onDraftChange }: {
  mode: 'add' | 'configure';
  configuration: InlineStageConfiguration;
  onClose: () => void;
  /** Reports unsaved work so the surrounding picker does not dismiss it on an outside click. */
  onDraftChange?: (hasDraft: boolean) => void;
}) {
  const [stages, setStages] = useState<OrgStageConfigItem[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; expectedLabel: string; label: string } | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const draggedStage = useRef<number | null>(null);
  const inFlight = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const load = useRef(configuration.load);
  const [attempt, setAttempt] = useState(0);
  const loaded = loadState === 'ready';

  useEffect(() => {
    let alive = true;
    void load.current().then((data) => {
      if (!alive) return;
      setStages(data);
      setLoadState('ready');
    }).catch(() => { if (alive) setLoadState('error'); });
    return () => { alive = false; };
  }, [attempt]);
  useEffect(() => {
    if (loaded) input.current?.focus();
  }, [loaded]);

  const hasDraft = saving || dirty || Boolean(label.trim()) || Boolean(renaming && renaming.label !== renaming.expectedLabel);
  useEffect(() => { onDraftChange?.(hasDraft); }, [hasDraft, onDraftChange]);

  const labelProblem = (name: string, ownId?: string) => {
    if (!name) return 'Enter a Stage name.';
    return stages.some((stage) => (!ownId || stage.id !== ownId) && stage.label.trim().toLowerCase() === name.toLowerCase())
      ? 'A Stage with that name already exists.'
      : '';
  };
  const withNewStage = () => {
    const trimmed = label.trim();
    const problem = labelProblem(trimmed);
    setError(problem);
    return problem ? null : [...stages, { label: trimmed, sortOrder: stages.length, isActive: true }];
  };
  const submit = async (run: () => Promise<void>, failure: string) => {
    if (inFlight.current || !loaded) return;
    inFlight.current = true;
    setSaving(true);
    setError('');
    try {
      await run();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : failure);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };
  const save = (next: OrgStageConfigItem[]) => submit(async () => {
    await configuration.save(next.map((stage, sortOrder) => ({ ...stage, sortOrder })));
    onClose();
  }, 'Could not save Organisation Stages.');
  const add = () => {
    const next = withNewStage();
    if (!next) return;
    if (mode === 'add') void save(next);
    else { setStages(next); setDirty(true); setLabel(''); }
  };
  const move = (index: number, delta: number) => {
    const next = [...stages];
    const target = index + delta;
    if (delta === 0 || target < 0 || target >= next.length) return;
    const [stage] = next.splice(index, 1);
    if (!stage) return;
    next.splice(target, 0, stage);
    setStages(next);
    setDirty(true);
  };
  const rename = () => {
    if (!renaming) return;
    const next = renaming.label.trim();
    const problem = labelProblem(next, renaming.id);
    if (problem) {
      setError(problem);
      return;
    }
    void submit(async () => {
      setStages(await configuration.rename(renaming.id, renaming.expectedLabel, next));
      setRenaming(null);
    }, 'Could not rename the Stage.');
  };
  // Topmost overlay while open, so Escape steps back here first. The picker handles outside clicks.
  const root = useRef<HTMLElement>(null);
  useTemporaryOverlay(true, {
    contains: (path) => root.current !== null && path.includes(root.current),
    dismiss: (reason) => {
      if (reason !== 'escape' || inFlight.current) return;
      if (renaming) { setRenaming(null); setError(''); }
      else onClose();
    }
  });
  const renameBlocked = dirty || Boolean(label.trim());

  return (
    <section ref={root} aria-label={mode === 'add' ? 'Add Stage' : 'Configure Stages'} aria-busy={loadState === 'loading' || saving}
      className="cw-inline-stage-editor"
    >
      {loadState === 'loading' ? <LoadingRows label="Loading Stages" rowHeight={24} /> : null}
      {loadState === 'error' ? (
        <>
          <p role="alert">Stages could not be loaded.</p>
          <Button size="sm" onClick={() => { setLoadState('loading'); setAttempt((n) => n + 1); }}>Try again</Button>
        </>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
      {mode === 'configure' && loaded && !renaming ? (
        <ul>
          {stages.map((stage, index) => (
            <li key={stage.id ?? stage.label} draggable={!saving} data-drag-over={dragOver === index}
              onDragStart={(event) => {
                draggedStage.current = index;
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', stage.label);
              }}
              onDragEnd={() => { draggedStage.current = null; setDragOver(null); }}
              onDragOver={(event) => {
                if (draggedStage.current === null || saving) return;
                event.preventDefault();
                setDragOver(index);
              }}
              onDrop={(event) => {
                if (draggedStage.current === null || saving) return;
                event.preventDefault();
                const from = draggedStage.current;
                draggedStage.current = null;
                setDragOver(null);
                move(from, index - from);
              }}
            >
              <span title="Drag to reorder"><DragHandleIcon /></span>
              <span className="cw-inline-stage-name" data-inactive={!stage.isActive}>{stage.label}{stage.isActive ? '' : ' (Inactive)'}</span>
              <Button size="sm" variant="ghost" aria-label={`Move ${stage.label} up`} title="Move up" disabled={saving || index === 0} onClick={() => move(index, -1)}><ChevronUp size={12} /></Button>
              <Button size="sm" variant="ghost" aria-label={`Move ${stage.label} down`} title="Move down" disabled={saving || index === stages.length - 1} onClick={() => move(index, 1)}><ChevronDown size={12} /></Button>
              {stage.id ? (
                <Button size="sm" variant="ghost" aria-label={`Rename Stage ${stage.label}`} disabled={saving || renameBlocked}
                  title={renameBlocked ? 'Save or cancel your other changes first' : 'Rename'}
                  onClick={() => { setError(''); setRenaming({ id: stage.id!, expectedLabel: stage.label, label: stage.label }); }}>
                  <EditIcon />
                </Button>
              ) : null}
              <Button size="sm" variant="ghost" disabled={saving} aria-label={`${stage.isActive ? 'Deactivate' : 'Reactivate'} ${stage.label}`}
                title={stage.isActive ? 'Stop offering this Stage. Files that use it keep it.' : 'Offer this Stage again'}
                onClick={() => {
                  setDirty(true);
                  setStages((current) => current.map((item, at) => at === index ? { ...item, isActive: !item.isActive } : item));
                }}>{stage.isActive ? 'Deactivate' : 'Reactivate'}</Button>
            </li>
          ))}
        </ul>
      ) : null}
      {renaming ? (
        <form onSubmit={(event) => { event.preventDefault(); rename(); }}>
          <Input autoFocus aria-label="New Stage name" maxLength={80} value={renaming.label} disabled={saving}
            onChange={(event) => setRenaming({ ...renaming, label: event.target.value })} />
          <Button type="submit" size="sm" disabled={saving}>{saving ? <LoadingSpinner size={12} label="Saving" /> : 'Rename'}</Button>
          <Button size="sm" variant="ghost" disabled={saving} onClick={() => { setRenaming(null); setError(''); }}>Cancel</Button>
        </form>
      ) : null}
      {loaded && !renaming ? (
        <form onSubmit={(event) => { event.preventDefault(); add(); }}>
          <Input ref={(field) => { input.current = field?.input ?? null; }} aria-label="Stage name" maxLength={80} value={label} disabled={saving}
            aria-invalid={Boolean(error)} onChange={(event) => { setLabel(event.target.value); setError(''); }} placeholder="Stage name" />
          <Button type="submit" size="sm" variant={mode === 'add' ? 'primary' : 'secondary'} disabled={saving}>
            {saving && mode === 'add' ? <LoadingSpinner size={12} label="Saving" /> : 'Add'}
          </Button>
          {mode === 'add' ? <Button size="sm" variant="ghost" disabled={saving} onClick={onClose}>Cancel</Button> : null}
        </form>
      ) : null}
      {!renaming && (mode === 'configure' || !loaded) ? <div className="cw-inline-stage-actions">
        <Button size="sm" variant="ghost" disabled={saving} onClick={onClose}>Cancel</Button>
        {mode === 'configure' ? (
          <Button variant="primary" size="sm" disabled={!loaded || saving}
            onClick={() => {
              const next = label.trim() ? withNewStage() : stages;
              if (next) void save(next);
            }}>{saving ? <LoadingSpinner size={12} label="Saving" /> : 'Save'}</Button>
        ) : null}
      </div> : null}
    </section>
  );
}
