import React from 'react';
import { Alert, Select } from 'antd';
import { Button } from '../components/Button';
import { SegmentedControl } from '../components/SegmentedControl';
import { StorageProviderIcon } from '../projects/FileParts';
import type { StorageLocationItem, StorageOverviewData } from './StorageConnectionsPanel';

export type ProjectFolderMode = 'create_new' | 'use_existing';

export interface ProjectLocationValue {
  mode: ProjectFolderMode;
  /** 'local_disk', or the id of a connected network or cloud location. */
  storage: string;
  /** The folder picked in the system dialog. Null until the person picks one. */
  folder: StorageLocationItem | null;
}

export const DEFAULT_PROJECT_LOCATION: ProjectLocationValue = { mode: 'create_new', storage: 'local_disk', folder: null };

/** The folder the Project would use right now: the picked one, else the last local folder or the connection itself. */
export function effectiveProjectFolder(value: ProjectLocationValue, overview: StorageOverviewData | null): StorageLocationItem | null {
  if (value.folder) return value.folder;
  if (value.mode === 'use_existing' || !overview) return null;
  if (value.storage === 'local_disk') return overview.recentFolders.find((item) => item.state === 'connected') ?? null;
  return overview.connections.find((item) => item.locationId === value.storage) ?? null;
}

const PROVIDER_NAME: Record<StorageLocationItem['provider'], string> = {
  local_disk: 'Local Disk', nas: 'NAS', google_drive: 'Google Drive', onedrive: 'OneDrive', dropbox: 'Dropbox'
};

const joinPath = (folder: string, name: string) => {
  const separator = folder.includes('\\') ? '\\' : '/';
  return folder.endsWith(separator) ? folder + name : folder + separator + name;
};

const labelStyle: React.CSSProperties = { fontSize: 13, fontWeight: 500 };

/** The name the Project gets. An existing folder gives it its own name. */
export const newProjectNameOf = (value: ProjectLocationValue, typed: string) => (value.mode === 'use_existing' ? value.folder?.name ?? '' : typed).trim();

/** Where a new Project is saved. An available storage and a chosen folder are different things, and shown as such. */
export const ProjectLocationFields: React.FC<{
  overview: StorageOverviewData | null;
  value: ProjectLocationValue;
  projectName: string;
  /** The field for the name. Only a new folder needs one. */
  nameField?: React.ReactNode;
  busy: boolean;
  onChange: (next: ProjectLocationValue) => void;
  onChooseFolder: () => void;
}> = ({ overview, value, projectName, nameField, busy, onChange, onChooseFolder }) => {
  const folder = effectiveProjectFolder(value, overview);
  const recent = value.mode === 'create_new' && value.storage === 'local_disk' ? (overview?.recentFolders ?? []) : [];
  const choices = folder && !recent.some((item) => item.locationId === folder.locationId) ? [folder, ...recent] : recent;
  const name = newProjectNameOf(value, projectName);

  return (
    <div role="group" aria-label="Project location" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
      <SegmentedControl
        ariaLabel="Which folder"
        mode="group"
        value={value.mode}
        onChange={(mode) => onChange({ ...value, mode, folder: null })}
        options={[
          { id: 'create_new', label: 'Project folder' },
          { id: 'use_existing', label: 'Use existing folder' }
        ]}
      />
      {value.mode === 'create_new' ? nameField : null}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={labelStyle}>Storage</span>
        <Select
          aria-label="Storage"
          data-testid="new-project-storage"
          value={value.storage}
          onChange={(storage: string) => onChange({ ...value, storage, folder: null })}
          options={[
            { value: 'local_disk', label: <span className="cw-storage-badge"><StorageProviderIcon kind="local_disk" size={14} /> Local Disk</span> },
            ...(overview?.connections ?? []).filter((item) => !item.account).map((item) => ({
              value: item.locationId,
              label: (
                <span className="cw-storage-badge">
                  <StorageProviderIcon kind={item.provider} size={14} />
                  {PROVIDER_NAME[item.provider]}: {item.name}{item.state === 'connected' ? '' : item.state === 'read_only' ? ' (read-only)' : ' (not reachable)'}
                </span>
              ),
              disabled: item.state !== 'connected'
            }))
          ]}
        />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={labelStyle}>Project folder destination</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
          {choices.length > 1 ? (
            <Select
              aria-label="Project folder destination"
              style={{ flex: '1 1 220px', minWidth: 0 }}
              value={folder?.locationId}
              onChange={(id: string) => onChange({ ...value, folder: choices.find((item) => item.locationId === id) ?? null })}
              options={choices.map((item) => ({ value: item.locationId, label: item.path }))}
            />
          ) : (
            <span data-testid="new-project-folder" style={{ flex: '1 1 220px', minWidth: 0, fontSize: 13, overflowWrap: 'anywhere', color: folder ? undefined : 'var(--cw-text-secondary)' }}>
              {folder?.path ?? (value.mode === 'create_new' ? 'Choose where to save this Project.' : 'Choose the existing project folder to add from your storage.')}
            </span>
          )}
          <Button type="button" variant="secondary" data-testid="new-project-choose-folder" disabled={busy || !overview} onClick={onChooseFolder}>
            {value.mode === 'create_new' ? 'Choose destination' : 'Choose folder'}
          </Button>
        </div>
      </div>
      {folder && folder.state !== 'connected' ? (
        <Alert
          type="warning"
          showIcon
          role="alert"
          title={folder.state === 'read_only'
            ? 'You cannot save in this folder. It is read-only for you. Choose another folder.'
            : 'This folder cannot be reached. Check that it is connected, or choose another folder.'}
        />
      ) : folder && name ? (
        <p data-testid="new-project-destination" style={{ margin: 0, fontSize: 12, color: 'var(--cw-text-secondary)', overflowWrap: 'anywhere' }}>
          {value.mode === 'create_new'
            ? `Creates the folder ${joinPath(folder.path, name)}`
            : `The Project is called ${name}, like the folder. Nothing in it is moved or renamed.`}
        </p>
      ) : null}
    </div>
  );
};
