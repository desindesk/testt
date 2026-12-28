import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Checkbox, Input, Progress, Radio } from 'antd';
import {
  Button,
  Dialog,
  ProjectMark,
  SearchIcon,
  SectionIcon,
  SemanticBanner,
  type ProjectBrowserItem,
  type ProjectSectionModel,
  type ProjectSubsectionModel
} from '@cwos/ui';
import type { ExportManifest } from '@cwos/api-contracts';
import type { CwosInspectResponse } from '@cwos/domain';
import { webApiClient } from '../api/client';

export interface ExportTarget {
  scope: ExportManifest['scope'];
  label: string;
  projectId?: string;
  /** Pre-selected Project IDs for multi-project export (§15). */
  projectIds?: string[];
  /** When true, displays the multi-project selection list. */
  multiSelect?: boolean;
}

const TITLES = { project: 'Export Project Data', organisation: 'Export Organisation Data', personal: 'Export My Data' };
const INCLUDED = {
  project: 'Project details, descriptions, covers, Sections and Subsections, file and folder references (with Stages and Progress), Tasks and comments, Notes, Documents, Meetings with agenda and minutes, Project Schedule, Boards, Project Contacts and Project Team.',
  organisation: 'Organisation details, Members, Teams, Contacts, a list of Library files, and every Project. Private Boards, private Tasks, reminders and AI conversations of other people are left out.',
  personal: 'Your profile and preferences, pins, private Boards, reminders, and saved AI conversations. Shared records that a Board or pin points to are not copied.'
};
const KIND_LABELS: Record<string, string> = {
  source_references: 'file references',
  ai_conversations: 'AI conversations',
  profile: 'profile',
  project_notes: 'Notes',
  note_categories: 'Note categories',
  project_contacts: 'Contacts',
  task_comments: 'Task comments'
};
const kindLabel = (kind: string) => KIND_LABELS[kind] ?? kind.replaceAll('_', ' ');

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'Under 10 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Native `.cwos` Project Export & Multi-Project Export Dialog (§14 & §15), plus Organisation / Personal portability exports.
 */
export const ExportDialog: React.FC<{
  target: ExportTarget | null;
  projects?: ProjectBrowserItem[];
  sections?: ProjectSectionModel[];
  subsections?: ProjectSubsectionModel[];
  orgName?: string;
  onOpenViewer?: (snapshot: CwosInspectResponse, fileName: string) => void;
  onOpenViewerPicker?: () => void;
  onClose: () => void;
}> = ({ target, projects = [], sections = [], subsections = [], orgName = 'Creative Work OS', onOpenViewer, onOpenViewerPicker, onClose }) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [format, setFormat] = useState<'cwos' | 'zip'>('cwos');
  const [job, setJob] = useState<{ id: string; manifest: ExportManifest } | null>(null);
  const [busy, setBusy] = useState<'prepare' | 'download' | 'verify' | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [savedFileName, setSavedFileName] = useState<string | null>(null);
  const [lastBlob, setLastBlob] = useState<Blob | null>(null);
  const cancelledRef = useRef(false);

  const eligibleProjects = useMemo(
    () => projects.filter((p) => (p.lifecycle ?? 'active') !== 'trashed' && p.effectiveAccess === 'full'),
    [projects]
  );

  useEffect(() => {
    cancelledRef.current = false;
    setJob(null);
    setBusy(null);
    setProgress(0);
    setError(null);
    setSavedFileName(null);
    setLastBlob(null);
    setSearch('');
    if (!target) return;
    if (target.scope === 'project') {
      setFormat('cwos');
      if (target.projectIds && target.projectIds.length > 0) {
        setSelectedIds(target.projectIds.filter((id) => eligibleProjects.some((p) => p.id === id)));
      } else if (target.projectId) {
        setSelectedIds([target.projectId]);
      } else {
        setSelectedIds(eligibleProjects.map((p) => p.id));
      }
    } else {
      setFormat('zip');
      setSelectedIds([]);
    }
  }, [target, eligibleProjects]);

  const needle = search.trim().toLowerCase();
  const filteredProjects = useMemo(
    () => eligibleProjects.filter((p) => !needle || p.name.toLowerCase().includes(needle)),
    [eligibleProjects, needle]
  );
  const groupedProjects = useMemo(() => {
    const groups: Array<{ id: string; heading: string; items: ProjectBrowserItem[] }> = [];
    const sortedSecs = [...sections].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    for (const sec of sortedSecs) {
      const inSec = filteredProjects.filter((p) => p.sectionId === sec.id);
      if (inSec.length > 0) groups.push({ id: sec.id, heading: sec.name, items: inSec });
    }
    const ungrouped = filteredProjects.filter((p) => !p.sectionId || !sections.some((s) => s.id === p.sectionId));
    if (ungrouped.length > 0) groups.push({ id: '__ungrouped__', heading: sortedSecs.length ? 'Ungrouped Projects' : 'Projects', items: ungrouped });
    return groups;
  }, [filteredProjects, sections]);

  if (!target) return null;

  const isMultiProject = target.scope === 'project' && (target.multiSelect || (target.projectIds && target.projectIds.length > 1));

  const effectiveProjectIds = target.scope === 'project'
    ? (isMultiProject ? selectedIds : target.projectId ? [target.projectId] : selectedIds)
    : [];
  const allEligibleSelected = eligibleProjects.length > 0 && eligibleProjects.every((p) => selectedIds.includes(p.id));
  const exportFormat: 'cwos' | 'zip' = target.scope === 'project' ? format : 'zip';

  const resolveFileName = (manifest: ExportManifest) => {
    if (exportFormat === 'cwos') {
      if (effectiveProjectIds.length === 1) {
        const proj = projects.find((p) => p.id === effectiveProjectIds[0]);
        return `${(proj?.name ?? target.label).replace(/[<>:"/\\|?*]+/g, ' ').trim() || 'Project'}.cwos`;
      }
      return `${orgName.replace(/[<>:"/\\|?*]+/g, ' ').trim() || 'Creative Work OS'} Projects.cwos`;
    }
    return `creative-work-os-${target.scope}-${manifest.created_at.slice(0, 10)}.zip`;
  };

  const handleClose = () => {
    cancelledRef.current = true;
    onClose();
  };

  const runExport = async () => {
    if (target.scope === 'project' && effectiveProjectIds.length === 0) {
      setError('Select at least one Project to export.');
      return;
    }
    cancelledRef.current = false;
    setBusy('prepare');
    setProgress(20);
    setError(null);
    try {
      const prepared = await webApiClient.prepareExport(
        target.scope,
        effectiveProjectIds.length === 1 ? effectiveProjectIds[0] : undefined,
        {
          projectIds: effectiveProjectIds.length > 0 ? effectiveProjectIds : undefined,
          format: exportFormat
        }
      );
      if (cancelledRef.current) return;
      setJob({ id: prepared.exportJobId, manifest: prepared.manifest });
      setProgress(65);
      setBusy('download');

      const blob = await webApiClient.downloadExport(prepared.exportJobId);
      if (cancelledRef.current) return;
      setProgress(100);
      setLastBlob(blob);

      const fileName = resolveFileName(prepared.manifest);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      setSavedFileName(fileName);
    } catch (cause) {
      if (!cancelledRef.current) {
        setError(cause instanceof Error ? cause.message : 'The export could not be prepared. Try again.');
      }
    } finally {
      if (!cancelledRef.current) setBusy(null);
    }
  };

  const handleInspectGenerated = async () => {
    if (!lastBlob || !onOpenViewer || !savedFileName) return;
    setBusy('verify');
    setError(null);
    try {
      const buf = new Uint8Array(await lastBlob.arrayBuffer());
      let binary = '';
      for (let i = 0; i < buf.length; i += 0x8000) {
        binary += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      }
      const snapshot = await webApiClient.inspectCwosPackage(btoa(binary));
      onOpenViewer(snapshot, savedFileName);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not open the generated .cwos package.');
    } finally {
      setBusy(null);
    }
  };

  const missing = job?.manifest.source_unavailable.length ?? 0;
  const subName = (id?: string | null) => (id ? subsections.find((s) => s.id === id)?.name : undefined);

  return (
    <Dialog open width={isMultiProject ? 720 : 480} title={TITLES[target.scope]} onClose={handleClose}>
      <div data-testid="export-dialog" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)', fontSize: '13px' }}>
        {!isMultiProject ? <div><strong>{target.label}</strong></div> : null}

        {isMultiProject ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <Input
                allowClear
                prefix={<SearchIcon size={14} />}
                placeholder="Search Projects"
                aria-label="Search Projects to export"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ flex: '1 1 220px' }}
              />
              <Button
                variant="secondary"
                size="row"
                data-testid="export-select-all"
                onClick={() => setSelectedIds(allEligibleSelected ? [] : eligibleProjects.map((p) => p.id))}
              >
                {allEligibleSelected ? 'Deselect All' : `Select All (${eligibleProjects.length})`}
              </Button>
            </div>
            <div className="cw-project-choices" data-testid="export-project-list">
              {groupedProjects.length === 0 ? (
                <p className="cw-note" style={{ margin: 0 }}>No eligible Projects found (Full Access is required to export).</p>
              ) : (
                groupedProjects.map((grp) => (
                  <div key={grp.id}>
                    <h3><SectionIcon size={12} /> {grp.heading}</h3>
                    {grp.items.map((proj) => {
                      const sub = subName(proj.subsectionId);
                      return (
                        <Checkbox
                          key={proj.id}
                          data-testid={`export-project-check-${proj.id}`}
                          checked={selectedIds.includes(proj.id)}
                          onChange={(e) => {
                            const on = e.target.checked;
                            setSelectedIds((prev) => (on ? [...new Set([...prev, proj.id])] : prev.filter((id) => id !== proj.id)));
                            setJob(null);
                            setSavedFileName(null);
                          }}
                        >
                          <span className="cw-project-choice">
                            <ProjectMark name={proj.name} url={proj.thumbnailUrl} />
                            <span>
                              <strong>{proj.name}</strong>
                              {sub ? <span className="cw-quiet">{sub}</span> : null}
                            </span>
                          </span>
                        </Checkbox>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
              <strong data-testid="export-selected-count">
                {effectiveProjectIds.length} {effectiveProjectIds.length === 1 ? 'Project' : 'Projects'} selected
              </strong>
              <span style={{ color: 'var(--cw-text-secondary)' }}>
                Format — Creative Work OS (<code>.cwos</code>)
              </span>
            </div>
          </div>
        ) : null}

        {target.scope === 'project' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--cw-text-secondary)' }}>Package Format</span>
            <Radio.Group
              value={format}
              onChange={(e) => { setFormat(e.target.value as 'cwos' | 'zip'); setJob(null); setSavedFileName(null); }}
              options={[
                { value: 'cwos', label: 'Creative Work OS (.cwos) — Encrypted native package' },
                { value: 'zip', label: 'Portable Archive (.zip) — JSON, CSV & Markdown' }
              ]}
            />
          </div>
        ) : null}

        <div style={{ color: 'var(--cw-text-secondary)' }}>{INCLUDED[target.scope]}</div>
        <div style={{ fontSize: 12, color: 'var(--cw-text-secondary)' }}>
          Original customer files in your storage are referenced only and never embedded or modified. Credentials, tokens and private keys are never exported.
        </div>

        {busy ? (
          <div data-testid="export-progress">
            <Progress percent={progress} size="small" status="active" />
            <div style={{ fontSize: 12, color: 'var(--cw-text-secondary)' }}>
              {busy === 'prepare' ? 'Validating permissions and collecting authorised Project data…' : busy === 'verify' ? 'Verifying encrypted .cwos package…' : 'Encrypting and verifying package…'}
            </div>
          </div>
        ) : null}

        {error ? <SemanticBanner tone="error" announce title={error} /> : null}

        {job ? (
          <div role="status" data-testid="export-ready" style={{ padding: '10px 12px', borderRadius: 'var(--cw-radius-md)', border: '1px solid var(--cw-border-subtle)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <strong>{savedFileName ? `Export verified: ${savedFileName}` : job.manifest.partial_or_complete_status === 'complete' ? 'Ready to download' : 'Ready, with some parts left out'}</strong>
            <span>
              {Object.entries(job.manifest.counts).filter(([, n]) => n > 0).map(([kind, n]) => `${n} ${kindLabel(kind)}`).join(' · ') || 'Project metadata ready.'}
            </span>
            {job.manifest.estimated_bytes ? (
              <span style={{ fontSize: 12, color: 'var(--cw-text-secondary)' }}>Package size: {formatBytes(job.manifest.estimated_bytes)}</span>
            ) : null}
            {missing ? <span>{missing === 1 ? '1 file reference could' : `${missing} file references could`} not be verified right now, so {missing === 1 ? 'its name is' : 'their names are'} redacted.</span> : null}
          </div>
        ) : null}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
          <div>
            {onOpenViewerPicker && target.scope === 'project' ? (
              <Button variant="ghost" data-testid="open-cwos-package-btn" onClick={() => { onClose(); onOpenViewerPicker(); }}>
                Open .cwos Package…
              </Button>
            ) : null}
          </div>
          <div style={{ display: 'flex', gap: 'var(--cw-space-2)' }}>
            <Button variant="secondary" onClick={handleClose}>{savedFileName ? 'Close' : 'Cancel'}</Button>
            {savedFileName && lastBlob && exportFormat === 'cwos' && onOpenViewer ? (
              <Button variant="secondary" data-testid="export-open-in-viewer" disabled={busy !== null} onClick={() => void handleInspectGenerated()}>
                Open in CWOS Viewer
              </Button>
            ) : null}
            <Button
              variant="primary"
              data-testid="export-confirm-btn"
              loading={busy !== null}
              disabled={busy !== null || (target.scope === 'project' && effectiveProjectIds.length === 0)}
              onClick={() => void runExport()}
            >
              {busy ? 'Exporting…' : savedFileName ? 'Export Again' : 'Export'}
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
};
