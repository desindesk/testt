import React, { useEffect, useState } from 'react';
import { Select, Tooltip } from 'antd';
import { Button } from '../components/Button';
import {
  ArchiveIcon,
  CopyIcon,
  DeleteIcon,
  EditIcon,
  ExternalSquare,
  MeetingsIcon,
  OpenFolderIcon,
  PictureIcon,
  RefreshIcon,
  RestoreRecordIcon,
  SectionIcon,
  SettingsIcon,
  StorageIcon
} from '../components/Icons';
import { StatusPill, TextField } from '../components/InputsAndPills';
import { ConfirmDialog } from '../components/Overlays';
import { PageHead } from '../components/PageHead';
import { showToast } from '../components/Toast';
import { formatDate } from '../components/dateTime';
import { ProjectMark } from '../explorer/ProjectMark';
import { EditProjectDialog } from './EditProjectDialog';
import { StorageProviderBadge } from './FileParts';
import type { ProjectBrowserItem, ProjectSectionModel, ProjectSubsectionModel } from './ProjectsTypes';
import type { WorkSpaceConnectionSummary } from './WorkSpaceTypes';

export interface ProjectSettingsViewProps {
  project: ProjectBrowserItem;
  sections: ProjectSectionModel[];
  subsections: ProjectSubsectionModel[];
  connections: WorkSpaceConnectionSummary[];
  memberCount?: number;
  teamCount?: number;
  readOnlyOrg: boolean;
  isOffline: boolean;
  hasDesktopCompanion: boolean;
  onUpdateProject?: (patch: { name?: string; coverUrl?: string | null }) => Promise<void>;
  onUpdateDescription?: (description: string) => Promise<void>;
  onMoveProject?: (sectionId: string | null, subsectionId: string | null) => Promise<void>;
  onOpenOriginalLocation?: () => Promise<void> | void;
  onReconnectConnection?: (conn: WorkSpaceConnectionSummary) => Promise<void>;
  onOpenTeam?: () => void;
  onOpenOverview?: () => void;
  onExportProject?: () => void;
  onArchiveProject?: () => Promise<void> | void;
  onRestoreProject?: () => Promise<void> | void;
  onTrashProject?: () => Promise<void> | void;
}

const cardStyle: React.CSSProperties = {
  border: '1px solid var(--cw-border-subtle)',
  borderRadius: 'var(--cw-radius-lg)',
  background: 'var(--cw-bg-surface)',
  padding: 'var(--cw-space-4)',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px'
};

const headStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  margin: 0,
  fontSize: '15px',
  fontWeight: 600
};

const subTextStyle: React.CSSProperties = {
  margin: 0,
  fontSize: '12.5px',
  color: 'var(--cw-text-secondary)'
};

const CONNECTION_TONE: Record<string, { tone: 'success' | 'warning' | 'danger' | 'neutral'; label: string }> = {
  connected: { tone: 'success', label: 'Connected' },
  disconnected: { tone: 'neutral', label: 'Disconnected' },
  reauth_required: { tone: 'warning', label: 'Sign in again' },
  unavailable: { tone: 'warning', label: 'Unavailable' }
};

/**
 * Individual Project Settings (§11.2): General, Storage, Team & Permissions,
 * Organisation & Structure, Data & Export, and Project Lifecycle.
 */
export const ProjectSettingsView: React.FC<ProjectSettingsViewProps> = ({
  project,
  sections,
  subsections,
  connections,
  memberCount,
  teamCount,
  readOnlyOrg,
  isOffline,
  hasDesktopCompanion,
  onUpdateProject,
  onUpdateDescription,
  onMoveProject,
  onOpenOriginalLocation,
  onReconnectConnection,
  onOpenTeam,
  onOpenOverview,
  onExportProject,
  onArchiveProject,
  onRestoreProject,
  onTrashProject
}) => {
  const lifecycle = project.lifecycle ?? 'active';
  const isArchived = lifecycle === 'archived';
  const isFull = project.effectiveAccess === 'full' && !readOnlyOrg && !isOffline;
  const canEdit = (project.effectiveAccess === 'edit' || project.effectiveAccess === 'full') && !readOnlyOrg && !isOffline && lifecycle === 'active';

  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? '');
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [editingCover, setEditingCover] = useState(false);

  const [sectionId, setSectionId] = useState(project.sectionId ?? '');
  const [subsectionId, setSubsectionId] = useState(project.subsectionId ?? '');
  const [savingStructure, setSavingStructure] = useState(false);

  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmTrash, setConfirmTrash] = useState(false);

  useEffect(() => {
    setName(project.name);
    setDescription(project.description ?? '');
    setSectionId(project.sectionId ?? '');
    setSubsectionId(project.subsectionId ?? '');
  }, [project.id, project.name, project.description, project.sectionId, project.subsectionId]);

  const sortedSections = [...sections].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  const sectionSubsections = sectionId
    ? subsections.filter((s) => s.sectionId === sectionId).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    : [];

  const generalDirty = name.trim() !== project.name || description.trim() !== (project.description ?? '').trim();
  const structureDirty = (sectionId || null) !== (project.sectionId ?? null) || (subsectionId || null) !== (project.subsectionId ?? null);

  const primaryConnection = connections.find((c) => c.isFolderRoot && c.state !== 'disconnected') ?? connections[0] ?? null;

  const handleSaveGeneral = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canEdit || savingGeneral || !name.trim()) return;
    setSavingGeneral(true);
    try {
      if (name.trim() !== project.name && onUpdateProject) {
        await onUpdateProject({ name: name.trim() });
      }
      if (description.trim() !== (project.description ?? '').trim() && onUpdateDescription) {
        await onUpdateDescription(description.trim());
      }
      showToast('Project details saved');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save Project details.');
    } finally {
      setSavingGeneral(false);
    }
  };

  const handleSaveStructure = async () => {
    if (!isFull || !onMoveProject || savingStructure) return;
    setSavingStructure(true);
    try {
      await onMoveProject(sectionId || null, sectionId && subsectionId ? subsectionId : null);
      showToast('Project Section updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update Project Section.');
    } finally {
      setSavingStructure(false);
    }
  };

  const copyPath = (label: string) => {
    navigator.clipboard.writeText(label).then(
      () => showToast('Authorised path copied'),
      () => showToast('Could not copy path.')
    );
  };

  return (
    <div data-testid="project-settings-view" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)', maxWidth: 820 }}>
      <PageHead
        level={2}
        title="Project Settings"
        note="Manage this Project's details, storage connection, access, structure, exports and lifecycle."
      />

      {/* 1. General */}
      <section style={cardStyle} aria-labelledby="proj-set-general" data-testid="project-settings-general">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <h3 id="proj-set-general" style={headStyle}><SettingsIcon size={16} /> General</h3>
          <StatusPill tone={isArchived ? 'warning' : 'success'}>{isArchived ? 'Archived' : 'Active'}</StatusPill>
        </div>
        <p style={subTextStyle}>Update the Project name, short description and cover image shown across Creative Work OS.</p>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <ProjectMark name={project.name} url={project.thumbnailUrl} large />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 500 }}>Project cover</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {canEdit && onUpdateProject ? (
                <Button variant="secondary" data-testid="project-settings-cover-btn" onClick={() => setEditingCover(true)}>
                  <PictureIcon size={14} /> {project.thumbnailUrl ? 'Change cover' : 'Add cover'}
                </Button>
              ) : null}
              {onOpenOverview ? (
                <Button variant="ghost" onClick={onOpenOverview}>
                  <EditIcon size={14} /> Edit full Overview
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        <form onSubmit={(e) => void handleSaveGeneral(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <TextField
            label="Project name"
            value={name}
            disabled={!canEdit || savingGeneral}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <TextField
            label="Project description"
            value={description}
            disabled={!canEdit || !onUpdateDescription || savingGeneral}
            placeholder="Brief description of this Project"
            onChange={(e) => setDescription(e.target.value)}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 12.5, color: 'var(--cw-text-secondary)' }}>
            {project.createdAt ? <span>Created {formatDate(project.createdAt)}</span> : null}
            {project.updatedAt ? <span>Last updated {formatDate(project.updatedAt)}</span> : null}
            <span>Your access: {project.effectiveAccess === 'full' ? 'Full Access' : project.effectiveAccess === 'edit' ? 'Edit' : 'View'}</span>
          </div>
          {canEdit && generalDirty ? (
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button variant="secondary" disabled={savingGeneral} onClick={() => { setName(project.name); setDescription(project.description ?? ''); }}>Cancel</Button>
              <Button type="submit" variant="primary" loading={savingGeneral} data-testid="project-settings-save-general">Save</Button>
            </div>
          ) : null}
        </form>
      </section>

      {/* 2. Storage */}
      <section style={cardStyle} aria-labelledby="proj-set-storage" data-testid="project-settings-storage">
        <h3 id="proj-set-storage" style={headStyle}><StorageIcon size={16} /> Storage</h3>
        <p style={subTextStyle}>
          Files remain in your own storage. Physical storage locations are verified through registered connections and cannot be changed by unsafe text edits.
        </p>
        {connections.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--cw-text-secondary)' }}>
            No storage folder is registered for this Project on this device yet.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {connections.map((conn) => {
              const status = CONNECTION_TONE[conn.state] ?? { tone: 'neutral' as const, label: conn.state };
              return (
                <div
                  key={conn.connectionId}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 'var(--cw-radius-md)',
                    border: '1px solid var(--cw-border-subtle)',
                    background: 'var(--cw-bg-subtle)'
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: '1 1 240px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <StorageProviderBadge kind={conn.providerKind} size={15} ready={conn.state === 'connected'} />
                      <StatusPill tone={status.tone}>{status.label}</StatusPill>
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 500, overflowWrap: 'anywhere' }}>{conn.displayName}</span>
                    {conn.storageLocationLabel ? (
                      <span style={{ fontSize: 12, color: 'var(--cw-text-secondary)', overflowWrap: 'anywhere' }}>
                        {conn.storageLocationLabel}
                      </span>
                    ) : null}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {conn.storageLocationLabel ? (
                      <Tooltip title="Copy the authorised folder path">
                        <Button variant="secondary" size="row" onClick={() => copyPath(conn.storageLocationLabel!)}>
                          <CopyIcon size={13} /> Copy Path
                        </Button>
                      </Tooltip>
                    ) : null}
                    {conn.state !== 'connected' && onReconnectConnection && !isOffline && !readOnlyOrg ? (
                      <Button variant="secondary" size="row" onClick={() => void onReconnectConnection(conn)}>
                        <RefreshIcon size={13} /> Reconnect
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {onOpenOriginalLocation ? (
            <Tooltip title={hasDesktopCompanion ? 'Open the Project folder in your file manager' : 'Open in desktop app or copy path'}>
              <Button variant="secondary" data-testid="project-settings-open-location" onClick={() => void onOpenOriginalLocation()}>
                <OpenFolderIcon size={14} /> Open Original Location
              </Button>
            </Tooltip>
          ) : null}
          {primaryConnection?.storageLocationLabel ? (
            <Button variant="ghost" onClick={() => copyPath(primaryConnection.storageLocationLabel!)}>
              <CopyIcon size={14} /> Copy Authorised Path
            </Button>
          ) : null}
        </div>
      </section>

      {/* 3. Team and Permissions */}
      <section style={cardStyle} aria-labelledby="proj-set-team" data-testid="project-settings-team">
        <h3 id="proj-set-team" style={headStyle}><MeetingsIcon size={16} /> Team and Permissions</h3>
        <p style={subTextStyle}>
          Control who can view, edit or manage this Project, invite Members, link Teams and remove Project access.
        </p>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <span style={{ fontSize: 13 }}>
            {memberCount !== undefined ? `${memberCount} ${memberCount === 1 ? 'Member' : 'Members'}` : 'Project members'}
            {teamCount !== undefined ? ` · ${teamCount} linked ${teamCount === 1 ? 'Team' : 'Teams'}` : ''}
          </span>
          {onOpenTeam ? (
            <Button variant="secondary" data-testid="project-settings-manage-team" onClick={onOpenTeam}>
              Manage Team &amp; Permissions
            </Button>
          ) : null}
        </div>
      </section>

      {/* 4. Organisation and Structure */}
      <section style={cardStyle} aria-labelledby="proj-set-structure" data-testid="project-settings-structure">
        <h3 id="proj-set-structure" style={headStyle}><SectionIcon size={16} /> Organisation and Structure</h3>
        <p style={subTextStyle}>
          Organise where this Project appears in your Organisation's Sections and Subsections. Moving a Project between Sections never moves physical storage folders.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label htmlFor="proj-set-sec" style={{ fontSize: 13, fontWeight: 500 }}>Section</label>
            <Select
              id="proj-set-sec"
              disabled={!isFull || isArchived}
              value={sectionId}
              onChange={(val: string) => { setSectionId(val); setSubsectionId(''); }}
              options={[
                { value: '', label: 'Not in a Section' },
                ...sortedSections.map((s) => ({ value: s.id, label: s.name }))
              ]}
            />
          </div>
          {sectionId && sectionSubsections.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <label htmlFor="proj-set-sub" style={{ fontSize: 13, fontWeight: 500 }}>Subsection</label>
              <Select
                id="proj-set-sub"
                disabled={!isFull || isArchived}
                value={subsectionId}
                onChange={(val: string) => setSubsectionId(val)}
                options={[
                  { value: '', label: 'Direct in Section' },
                  ...sectionSubsections.map((s) => ({ value: s.id, label: s.name }))
                ]}
              />
            </div>
          ) : null}
        </div>
        {isFull && !isArchived && structureDirty ? (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button variant="secondary" disabled={savingStructure} onClick={() => { setSectionId(project.sectionId ?? ''); setSubsectionId(project.subsectionId ?? ''); }}>Cancel</Button>
            <Button variant="primary" loading={savingStructure} data-testid="project-settings-save-structure" onClick={() => void handleSaveStructure()}>Save Structure</Button>
          </div>
        ) : null}
      </section>

      {/* 5. Data and Export */}
      <section style={cardStyle} aria-labelledby="proj-set-export" data-testid="project-settings-export">
        <h3 id="proj-set-export" style={headStyle}><ExternalSquare size={16} /> Data and Export</h3>
        <p style={subTextStyle}>
          Export this Project's authorised records, hierarchy, Tasks, Notes, Meetings and file references into an encrypted Creative Work OS (<code>.cwos</code>) package.
        </p>
        <div>
          <Tooltip title="Export this Project's data as a CWOS package">
            <Button
              variant="secondary"
              disabled={project.effectiveAccess !== 'full' || isOffline || !onExportProject}
              data-testid="project-settings-export-btn"
              onClick={onExportProject}
            >
              <ExternalSquare size={14} /> Export Project Data
            </Button>
          </Tooltip>
        </div>
      </section>

      {/* 6. Project Lifecycle */}
      <section style={cardStyle} aria-labelledby="proj-set-lifecycle" data-testid="project-settings-lifecycle">
        <h3 id="proj-set-lifecycle" style={headStyle}><ArchiveIcon size={16} /> Project Lifecycle</h3>
        <p style={subTextStyle}>
          Archive a completed Project to make it read-only, or move it to Trash where it can be restored for 30 days. Physical storage files are never deleted.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {!isArchived && onArchiveProject ? (
            <Button
              variant="secondary"
              disabled={!isFull}
              data-testid="project-settings-archive-btn"
              onClick={() => setConfirmArchive(true)}
            >
              <ArchiveIcon size={14} /> Archive Project
            </Button>
          ) : null}
          {isArchived && onRestoreProject ? (
            <Button
              variant="primary"
              disabled={!isFull}
              data-testid="project-settings-restore-btn"
              onClick={() => void onRestoreProject()}
            >
              <RestoreRecordIcon size={14} /> Restore Archived Project
            </Button>
          ) : null}
          {onTrashProject ? (
            <Button
              variant="danger"
              disabled={!isFull}
              data-testid="project-settings-trash-btn"
              onClick={() => setConfirmTrash(true)}
            >
              <DeleteIcon size={14} /> Move to Trash
            </Button>
          ) : null}
        </div>
      </section>

      {editingCover && onUpdateProject ? (
        <EditProjectDialog
          project={project}
          part="cover"
          onSave={onUpdateProject}
          onClose={() => setEditingCover(false)}
        />
      ) : null}

      <ConfirmDialog
        open={confirmArchive}
        title={`Archive “${project.name}”?`}
        consequence="This Project will become read-only until restored. Nobody can edit its records while archived. Files in your storage will remain untouched."
        confirmLabel="Archive"
        onCancel={() => setConfirmArchive(false)}
        onConfirm={async () => {
          await onArchiveProject?.();
          setConfirmArchive(false);
        }}
      />

      <ConfirmDialog
        open={confirmTrash}
        title={`Move “${project.name}” to Trash?`}
        consequence="This Project will remain in Trash for 30 days. After that, its Tasks, Notes and Meetings will be permanently deleted. Files in your original storage will remain untouched."
        confirmLabel="Confirm"
        destructive
        onCancel={() => setConfirmTrash(false)}
        onConfirm={async () => {
          await onTrashProject?.();
          setConfirmTrash(false);
        }}
      />
    </div>
  );
};
