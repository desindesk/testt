import React, { useState } from 'react';
import { Alert } from 'antd';
import { Button } from '../components/Button';
import { ComputerIcon, DropboxIcon, GoogleIcon, More, NetworkIcon, OneDriveIcon } from '../components/Icons';
import { StatusPill } from '../components/InputsAndPills';
import { LearnMore } from '../components/LearnMore';
import { LoadingRows } from '../components/Loading';
import { ConfirmDialog, PopoverMenu, type MenuItem } from '../components/Overlays';
import type { OrgManagedConnectionItem } from '../projects/OrgSettingsPanels';

export type ExternalStorageProviderId = 'nas' | 'google_drive' | 'onedrive' | 'dropbox';

/** A folder authorised on this device. The path is shown here only and never leaves the device. */
export interface StorageLocationItem {
  locationId: string;
  provider: 'local_disk' | ExternalStorageProviderId;
  name: string;
  path: string;
  state: 'connected' | 'read_only' | 'unavailable';
  /** A cloud account that was signed in here. `path` is its address. */
  account?: boolean;
}

export type CloudProviderId = Exclude<ExternalStorageProviderId, 'nas'>;

export interface StorageOverviewData {
  localDisk: { state: 'connected' };
  recentFolders: StorageLocationItem[];
  connections: StorageLocationItem[];
  /** Cloud storage that can be signed in to here. */
  signInTo?: CloudProviderId[];
}

export interface StorageConnectionsPanelProps {
  /** Null outside the desktop app, where no folder on the computer can be reached. */
  overview: StorageOverviewData | null;
  isDesktop: boolean;
  loading?: boolean;
  /** Registrations the Organisation holds on the server. */
  organisationConnections: OrgManagedConnectionItem[];
  readOnly: boolean;
  isOffline: boolean;
  onConnect: (provider: ExternalStorageProviderId) => Promise<void>;
  onSignIn?: (provider: CloudProviderId) => Promise<void>;
  onReconnect: (locationId: string) => Promise<void>;
  onDisconnect: (locationId: string) => Promise<void>;
  onReconnectOrganisation: (connectionId: string) => Promise<void>;
  onDisconnectOrganisation: (connectionId: string) => Promise<void>;
}

const PROVIDERS: Array<{ id: ExternalStorageProviderId; serverKind: OrgManagedConnectionItem['providerKind']; label: string; text: string; icon: React.ReactNode }> = [
  { id: 'nas', serverKind: 'nas_smb', label: 'NAS / Network Storage', text: 'A shared drive or folder on your studio network.', icon: <NetworkIcon /> },
  { id: 'google_drive', serverKind: 'google_drive', label: 'Google Drive', text: 'The folder Google Drive keeps on this computer.', icon: <GoogleIcon /> },
  { id: 'onedrive', serverKind: 'onedrive', label: 'Microsoft OneDrive', text: 'The folder OneDrive keeps on this computer.', icon: <OneDriveIcon /> },
  { id: 'dropbox', serverKind: 'dropbox', label: 'Dropbox', text: 'The folder Dropbox keeps on this computer.', icon: <DropboxIcon /> }
];

const LOCATION_STATE = {
  connected: { tone: 'success', label: 'Connected' },
  read_only: { tone: 'warning', label: 'Read-only' },
  unavailable: { tone: 'warning', label: 'Not reachable' }
} as const;

/** Project folders on a computer are managed in their Project. They are not storage connections. */
const isStorageConnection = (item: OrgManagedConnectionItem) =>
  item.providerKind !== 'local_fs' && item.providerAccountRef !== 'project-folder';

const Row: React.FC<{ icon?: React.ReactNode; title: string; text: string; child?: boolean; testId: string; children?: React.ReactNode }> = ({
  icon, title, text, child, testId, children
}) => (
  <div
    data-testid={testId}
    style={{
      display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--cw-space-3)', minHeight: 56, padding: '8px 14px',
      ...(child ? { paddingInlineStart: 48, borderBlockStart: '1px solid var(--cw-border-subtle)' } : {})
    }}
  >
    {icon ? <span aria-hidden="true" style={{ display: 'flex', color: 'var(--cw-text-secondary)' }}>{icon}</span> : null}
    <div style={{ flex: '1 1 200px', minWidth: 0 }}>
      <div style={{ fontSize: 14, fontWeight: child ? 400 : 600, overflowWrap: 'anywhere' }}>{title}</div>
      <div style={{ fontSize: 12, color: 'var(--cw-text-secondary)', overflowWrap: 'anywhere' }}>{text}</div>
    </div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>{children}</div>
  </div>
);

const cardStyle: React.CSSProperties = {
  border: '1px solid var(--cw-border-subtle)',
  borderRadius: 'var(--cw-radius-md)',
  background: 'var(--cw-bg-surface)'
};
const headingStyle: React.CSSProperties = { margin: 0, fontSize: 14, fontWeight: 600 };

/**
 * Organisation Settings → Connections: the only place to manage storage (UX-101).
 * Local Disk is built in. Network and cloud storage are optional and never required for a Project.
 */
export const StorageConnectionsPanel: React.FC<StorageConnectionsPanelProps> = ({
  overview, isDesktop, loading, organisationConnections, readOnly, isOffline,
  onConnect, onSignIn, onReconnect, onDisconnect, onReconnectOrganisation, onDisconnectOrganisation
}) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ provider: ExternalStorageProviderId; text: string } | null>(null);
  const [disconnecting, setDisconnecting] = useState<{ provider: ExternalStorageProviderId; name: string; text: string; run: () => Promise<void> } | null>(null);

  const run = async (provider: ExternalStorageProviderId, id: string, action: () => Promise<void>) => {
    setBusy(id);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError({ provider, text: cause instanceof Error ? cause.message : 'This did not work. Try again.' });
    } finally {
      setBusy(null);
    }
  };

  const more = (name: string, items: MenuItem[]) => (
    <PopoverMenu triggerLabel={<More size={16} />} triggerVariant="ghost" align="end" ariaLabel={`Actions for ${name}`} items={items} />
  );

  return (
    <div data-testid="storage-connections-panel" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)', maxWidth: 760 }}>
      <section aria-labelledby="storage-default" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
        <h2 id="storage-default" style={headingStyle}>Default storage</h2>
        <div style={cardStyle}>
          <Row
            testId="storage-local-disk"
            icon={<ComputerIcon />}
            title="Local Disk"
            text={isDesktop ? 'Create and open Projects on this computer.' : 'A browser cannot reach folders on your computer. Local Disk is built into the desktop app.'}
          >
            {isDesktop && overview ? <StatusPill tone="success">Connected</StatusPill> : null}
          </Row>
        </div>
      </section>

      <section aria-labelledby="storage-additional" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}><h2 id="storage-additional" style={headingStyle}>Additional storage</h2><LearnMore topic="storage_libraries" about="storage" /></div>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--cw-text-secondary)' }}>
          {isDesktop ? 'Optional. Your files stay where they are.' : 'Optional. Connect these in the desktop app on your computer.'}
        </p>
        {loading ? <LoadingRows label="Loading connections" rowHeight={44} /> : PROVIDERS.map((provider) => {
          const local = overview?.connections.filter((item) => item.provider === provider.id) ?? [];
          const organisation = organisationConnections.filter((item) => item.providerKind === provider.serverKind && isStorageConnection(item));
          return (
            <div key={provider.id} style={cardStyle}>
              <Row testId={`storage-provider-${provider.id}`} icon={provider.icon} title={provider.label} text={provider.text}>
                {isDesktop && onSignIn && provider.id !== 'nas' && overview?.signInTo?.includes(provider.id) ? (
                  <PopoverMenu triggerLabel={busy === provider.id ? 'Waiting for your browser…' : 'Connect'} triggerVariant="secondary" align="end" ariaLabel={`Connect ${provider.label}`} triggerTestId={`connect-${provider.id}`} disabled={readOnly || isOffline || busy !== null} menuWidth={280} items={[
                    { id: 'sign-in', label: `Sign in to ${provider.label}`, onSelect: () => void run(provider.id, provider.id, () => onSignIn(provider.id as CloudProviderId)) },
                    { id: 'folder', label: 'Use its folder on this computer', onSelect: () => void run(provider.id, provider.id, () => onConnect(provider.id)) }
                  ]} />
                ) : isDesktop ? (
                  <Button
                    variant="secondary"
                    data-testid={`connect-${provider.id}`}
                    aria-label={`Connect ${provider.label}`}
                    disabled={readOnly || busy !== null}
                    onClick={() => void run(provider.id, provider.id, () => onConnect(provider.id))}
                  >
                    Connect
                  </Button>
                ) : null}
              </Row>
              {error?.provider === provider.id ? (
                <div style={{ padding: '0 14px 12px' }}><Alert type="error" showIcon role="alert" title={error.text} /></div>
              ) : null}
              {local.map((item) => (
                <Row key={item.locationId} child testId={`storage-location-${item.locationId}`} title={item.name} text={item.path}>
                  <StatusPill tone={LOCATION_STATE[item.state].tone}>{item.account && item.state === 'unavailable' ? 'Sign in again' : LOCATION_STATE[item.state].label}</StatusPill>
                  {item.state === 'connected' ? null : (
                    <Button variant="secondary" disabled={busy !== null} onClick={() => void run(provider.id, item.locationId, () => (item.account && onSignIn ? onSignIn(provider.id as CloudProviderId) : onReconnect(item.locationId)))}>
                      {item.account ? 'Sign in' : 'Reconnect'}
                    </Button>
                  )}
                  {readOnly ? null : more(item.name, [{
                    id: 'disconnect',
                    label: 'Disconnect',
                    onSelect: () => setDisconnecting({
                      provider: provider.id,
                      name: item.name,
                      text: item.account ? 'You are signed out of it on this computer. Folders you added from it show as not reachable until you sign in again. No file is changed.' : 'You can no longer choose it for new Projects. Projects already on it keep working, and no file is changed.',
                      run: () => onDisconnect(item.locationId)
                    })
                  }])}
                </Row>
              ))}
              {organisation.map((item) => {
                const disconnected = item.state === 'disconnected';
                const connected = item.state === 'connected';
                const projects = item.affectedProjectCount === 1 ? '1 Project' : `${item.affectedProjectCount} Projects`;
                return (
                  <Row key={item.connectionId} child testId={`storage-organisation-${item.connectionId}`} title={item.displayName} text={`Used by ${projects} in this Organisation`}>
                    <StatusPill tone={connected ? 'success' : disconnected ? 'neutral' : 'warning'}>
                      {connected ? 'Connected' : disconnected ? 'Disconnected' : 'Needs sign-in'}
                    </StatusPill>
                    {disconnected ? (
                      <Button variant="secondary" disabled={readOnly || isOffline || busy !== null} onClick={() => void run(provider.id, item.connectionId, () => onReconnectOrganisation(item.connectionId))}>
                        Reconnect
                      </Button>
                    ) : readOnly || isOffline ? null : more(item.displayName, [{
                      id: 'disconnect',
                      label: 'Disconnect',
                      onSelect: () => setDisconnecting({
                        provider: provider.id,
                        name: item.displayName,
                        text: `Its files are no longer available in ${projects}. The files in your storage are not changed.`,
                        run: () => onDisconnectOrganisation(item.connectionId)
                      })
                    }])}
                  </Row>
                );
              })}
            </div>
          );
        })}
      </section>

      <ConfirmDialog
        open={disconnecting !== null}
        title={`Disconnect ${disconnecting?.name ?? 'storage'}?`}
        consequence={disconnecting?.text ?? ''}
        confirmLabel="Disconnect"
        onCancel={() => setDisconnecting(null)}
        onConfirm={() => {
          const target = disconnecting!;
          setDisconnecting(null);
          void run(target.provider, target.name, target.run);
        }}
      />
    </div>
  );
};
