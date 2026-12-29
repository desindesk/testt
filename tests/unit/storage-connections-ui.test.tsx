// @vitest-environment jsdom
import './setup-dom';
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  DEFAULT_PROJECT_LOCATION, newProjectNameOf,
  DesignSystemProvider,
  ProjectLocationFields,
  StorageConnectionsPanel,
  type ProjectLocationValue,
  type StorageConnectionsPanelProps,
  type StorageLocationItem,
  type StorageOverviewData
} from '@cwos/ui';

afterEach(cleanup);

const location = (over: Partial<StorageLocationItem>): StorageLocationItem => ({ locationId: 'l1', provider: 'local_disk', name: 'Studio', path: 'D:\\Studio', state: 'connected', ...over });
const EMPTY: StorageOverviewData = { localDisk: { state: 'connected' }, recentFolders: [], connections: [] };

function panel(over: Partial<StorageConnectionsPanelProps> = {}) {
  const props: StorageConnectionsPanelProps = {
    overview: EMPTY, isDesktop: true, organisationConnections: [], readOnly: false, isOffline: false,
    onConnect: vi.fn(async () => undefined), onReconnect: vi.fn(async () => undefined), onDisconnect: vi.fn(async () => undefined),
    onReconnectOrganisation: vi.fn(async () => undefined), onDisconnectOrganisation: vi.fn(async () => undefined), ...over
  };
  render(<DesignSystemProvider appearance="light"><StorageConnectionsPanel {...props} /></DesignSystemProvider>);
  return props;
}

describe('Connections page (UX-101)', () => {
  it('shows Local, Network and Cloud Storage categories with Local Disk built in and Connect for each optional provider', () => {
    const props = panel();
    expect(screen.getByRole('heading', { name: 'Local Storage' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Network Storage' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Cloud Storage' })).toBeTruthy();
    expect(screen.queryByText('Default storage')).toBeNull();
    expect(screen.queryByText('Additional storage')).toBeNull();
    const disk = within(screen.getByTestId('storage-local-disk'));
    expect(disk.getByText('Connected')).toBeTruthy();
    expect(disk.queryByRole('button')).toBeNull();
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Connect', 'Connect', 'Connect', 'Connect']);
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Connect NAS / Network Storage', 'Connect Google Drive', 'Connect Microsoft OneDrive', 'Connect Dropbox']);
    fireEvent.click(buttons[0]!);
    expect(props.onConnect).toHaveBeenCalledWith('nas');
  });

  it('never claims a connected disk in a browser and shows Open Desktop App when configured', () => {
    panel({ isDesktop: false, overview: null, desktopAppLink: 'creativeworkos://open/org-settings/connections' });
    expect(screen.queryByText('Connected')).toBeNull();
    expect(screen.getByTestId('open-desktop-local').textContent).toBe('Open Desktop App');
    expect(screen.getByTestId('storage-local-disk').textContent).toContain('Requires the desktop application');
  });

  it('shows why a connection was refused beside its provider', async () => {
    panel({ onConnect: async () => { throw new Error('This folder is not inside Dropbox.'); } });
    fireEvent.click(screen.getByTestId('connect-dropbox'));
    expect((await screen.findByRole('alert')).textContent).toContain('This folder is not inside Dropbox.');
  });

  it('offers Reconnect only when it is needed and asks before Disconnect', async () => {
    const props = panel({ overview: { ...EMPTY, connections: [
      location({ locationId: 'n1', provider: 'nas', name: 'Office server', path: '\\\\nas\\projects' }),
      location({ locationId: 'n2', provider: 'nas', name: 'Archive', path: '\\\\nas\\archive', state: 'unavailable' })
    ] } });
    expect(within(screen.getByTestId('storage-location-n1')).queryByText('Reconnect')).toBeNull();
    expect(within(screen.getByTestId('storage-location-n2')).getByText('Not reachable')).toBeTruthy();
    fireEvent.click(within(screen.getByTestId('storage-location-n2')).getByText('Reconnect'));
    await waitFor(() => expect(props.onReconnect).toHaveBeenCalledWith('n2'));
    await waitFor(() => fireEvent.click(within(screen.getByTestId('storage-location-n1')).getByRole('button', { name: 'Disconnect' })));
    expect(props.onDisconnect).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('dialog', { name: 'Disconnect Office server?' });
    expect(dialog.textContent).toContain('Projects already on it keep working');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(props.onDisconnect).toHaveBeenCalledWith('n1'));
  });

  it('does not list Project folders as storage connections', () => {
    const base = { connectionId: 'x', displayName: 'Harbour House', providerAccountRef: 'project-folder', state: 'connected', scopeOwnership: 'organisation' as const, affectedProjectCount: 1, disconnectedAt: null };
    panel({ organisationConnections: [{ ...base, providerKind: 'nas_smb' }, { ...base, connectionId: 'y', providerKind: 'local_fs', providerAccountRef: 'studio' }] });
    expect(screen.queryByText('Harbour House')).toBeNull();
  });
});

describe('Where a new Project is saved (UX-101)', () => {
  function Fields({ overview, start = DEFAULT_PROJECT_LOCATION, onChoose = () => undefined }: { overview: StorageOverviewData; start?: ProjectLocationValue; onChoose?: () => void }) {
    const [value, setValue] = useState(start);
    return <DesignSystemProvider appearance="light"><ProjectLocationFields overview={overview} value={value} projectName="Harbour House" nameField={<input aria-label="Project name" />} busy={false} onChange={setValue} onChooseFolder={onChoose} /></DesignSystemProvider>;
  }

  it('starts on Local Disk and asks for a folder instead of reporting missing storage', () => {
    const onChoose = vi.fn();
    render(<Fields overview={EMPTY} onChoose={onChoose} />);
    expect(screen.getByTestId('new-project-storage').textContent).toContain('Local Disk');
    expect(screen.getByTestId('new-project-folder').textContent).toBe('Choose where to save this Project.');
    expect(document.body.textContent).not.toMatch(/no storage/i);
    fireEvent.click(screen.getByRole('button', { name: 'Choose destination' }));
    expect(onChoose).toHaveBeenCalled();
  });

  it('reuses the last folder and shows the folder it will create', () => {
    render(<Fields overview={{ ...EMPTY, recentFolders: [location({})] }} />);
    expect(screen.getByTestId('new-project-destination').textContent).toBe('Creates the folder D:\\Studio\\Harbour House');
    fireEvent.click(screen.getByText('Use existing folder'));
    expect(screen.getByTestId('new-project-folder').textContent).toBe('Choose the existing project folder to add from your storage.');
    expect(screen.getByRole('button', { name: 'Choose folder' })).toBeTruthy();
    expect(screen.queryByTestId('new-project-destination')).toBeNull();
  });

  it('asks for the kind of folder first, and for a name only when it makes the folder', () => {
    render(<Fields overview={EMPTY} start={{ mode: 'use_existing', storage: 'local_disk', folder: location({ name: 'Quay House', path: 'D:\\Work\\Quay House' }) }} />);
    expect(screen.queryByLabelText('Project name')).toBeNull();
    expect(screen.getByTestId('new-project-destination').textContent).toContain('called Quay House');
    fireEvent.click(screen.getByText('Project folder'));
    // The folder chosen for the other kind is not taken over.
    const name = screen.getByLabelText('Project name');
    expect(screen.getByText('Project folder').compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId('new-project-folder').textContent).toBe('Choose where to save this Project.');
    expect(newProjectNameOf({ mode: 'use_existing', storage: 'local_disk', folder: null }, 'Typed before')).toBe('');
    expect(newProjectNameOf({ mode: 'create_new', storage: 'local_disk', folder: null }, ' Typed ')).toBe('Typed');
  });

  it('explains a read-only folder', () => {
    render(<Fields overview={EMPTY} start={{ ...DEFAULT_PROJECT_LOCATION, folder: location({ state: 'read_only' }) }} />);
    expect(screen.getByRole('alert').textContent).toContain('It is read-only for you');
  });
});
