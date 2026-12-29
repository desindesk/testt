import React, { useState } from 'react';
import { Alert } from 'antd';
import { Button } from '../components/Button';
import { ComputerIcon, DropboxIcon, ExternalSquare, GoogleIcon, More, NetworkIcon, OneDriveIcon } from '../components/Icons';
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
  /** Optional desktop deep-link shown on web as "Open Desktop App". */
  desktopAppLink?: string | null;
  onOpenSourceLocation?: (locationId: string) => Promise<void>;
  onConnect: (provider: ExternalStorageProviderId) => Promise<void>;
  onSignIn?: (provider: CloudProviderId) => Promise<void>;
  onReconnect: (locationId: string) => Promise<void>;
  onDisconnect: (locationId: string) => Promise<void>;
  onReconnectOrganisation: (connectionId: string) => Promise<void>;
  onDisconnectOrganisation: (connectionId: string) => Promise<void>;
}

type StorageCategoryKey = 'local' | 'network' | 'cloud';

const PROVIDERS: Array<{
  id: ExternalStorageProviderId;
  category: Exclude<StorageCategoryKey, 'local'>;
  serverKind: OrgManagedConnectionItem['providerKind'];
  label: string;
  text: string;
  icon: React.ReactNode;
}> = [
  { id: 'nas', category: 'network', serverKind: 'nas_smb', label: 'NAS / Network Storage', text: 'Shared studio drives and authorised network folders.', icon: <NetworkIcon size={20} /> },
  { id: 'google_drive', category: 'cloud', serverKind: 'google_drive', label: 'Google Drive', text: 'Authorised Google Drive accounts and synced folders.', icon: <GoogleIcon size={20} /> },
  { id: 'onedrive', category: 'cloud', serverKind: 'onedrive', label: 'Microsoft OneDrive', text: 'Authorised Microsoft OneDrive accounts and synced folders.', icon: <OneDriveIcon size={20} /> },
  { id: 'dropbox', category: 'cloud', serverKind: 'dropbox', label: 'Dropbox', text: 'Authorised Dropbox accounts and synced folders.', icon: <DropboxIcon size={20} /> }
];

const NETWORK_PROVIDERS = PROVIDERS.filter((p) => p.category === 'network');
const CLOUD_PROVIDERS = PROVIDERS.filter((p) => p.category === 'cloud');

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
const headingStyle: React.CSSProperties = {
  margin: 0,
  fontSize: 11.5,
  fontWeight: 600,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  color: 'var(--cw-text-tertiary)'
};

/**
 * Organisation Settings → Storage: the canonical place to manage Local, Network, and Cloud storage.
 * Local Disk is built in on desktop. Network and Cloud storage are optional and never required for a Project.
 */
export const StorageConnectionsPanel: React.FC<StorageConnectionsPanelProps> = ({
  overview, isDesktop, loading, organisationConnections, readOnly, isOffline, desktopAppLink, onOpenSourceLocation,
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

  const renderProviderCard = (provider: (typeof PROVIDERS)[number]) => {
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
          ) : desktopAppLink ? (
            <Button
              variant="secondary"
              data-testid={`open-desktop-${provider.id}`}
              onClick={() => { window.location.href = desktopAppLink; }}
            >
              Open Desktop App
            </Button>
          ) : null}
        </Row>
        {error?.provider === provider.id ? (
          <div style={{ padding: '0 14px 12px' }}><Alert type="error" showIcon role="alert" title={error.text} /></div>
        ) : null}
        {local.map((item) => {
          const locItems: MenuItem[] = [];
          if (onOpenSourceLocation && item.state === 'connected') {
            locItems.push({
              id: 'open-source-location',
              label: 'Show Source Location',
              icon: <ExternalSquare size={14} />,
              onSelect: () => void run(provider.id, item.locationId, () => onOpenSourceLocation(item.locationId))
            });
          }
          if (!readOnly) {
            locItems.push({
              id: 'disconnect',
              label: 'Disconnect',
              danger: true,
              onSelect: () => setDisconnecting({
                provider: provider.id,
                name: item.name,
                text: item.account ? 'You are signed out of it on this computer. Folders you added from it show as not reachable until you sign in again. No file is changed.' : 'You can no longer choose it for new Projects. Projects already on it keep working, and no file is changed.',
                run: () => onDisconnect(item.locationId)
              })
            });
          }
          return (
            <Row key={item.locationId} child testId={`storage-location-${item.locationId}`} title={item.name} text={item.path}>
              <StatusPill tone={LOCATION_STATE[item.state].tone}>{item.account && item.state === 'unavailable' ? 'Sign in again' : LOCATION_STATE[item.state].label}</StatusPill>
              {item.state === 'connected' ? null : (
                <Button variant="secondary" disabled={busy !== null} onClick={() => void run(provider.id, item.locationId, () => (item.account && onSignIn ? onSignIn(provider.id as CloudProviderId) : onReconnect(item.locationId)))}>
                  {item.account ? 'Sign in' : 'Reconnect'}
                </Button>
              )}
              {locItems.length > 0 ? more(item.name, locItems) : null}
            </Row>
          );
        })}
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
                danger: true,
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
  };

  return (
    <div data-testid="storage-connections-panel" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-5)', maxWidth: 760 }}>
      <section aria-labelledby="storage-local" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
          <h2 id="storage-local" style={headingStyle}>Local Storage</h2>
          <LearnMore topic="storage_libraries" about="storage" />
        </div>
        <div style={cardStyle}>
          <Row
            testId="storage-local-disk"
            icon={<ComputerIcon size={20} />}
            title="Local Disk"
            text={isDesktop ? 'Available by default on this computer. Accesses only authorised files and folders.' : 'Requires the desktop application to access folders on your computer.'}
          >
            {isDesktop && overview ? (
              <StatusPill tone="success">Connected</StatusPill>
            ) : !isDesktop && desktopAppLink ? (
              <Button variant="secondary" data-testid="open-desktop-local" onClick={() => { window.location.href = desktopAppLink; }}>
                Open Desktop App
              </Button>
            ) : null}
          </Row>
        </div>
      </section>

      <section aria-labelledby="storage-network" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
        <h2 id="storage-network" style={headingStyle}>Network Storage</h2>
        {loading ? <LoadingRows label="Loading network storage" rowHeight={44} /> : NETWORK_PROVIDERS.map(renderProviderCard)}
      </section>

      <section aria-labelledby="storage-cloud" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
        <h2 id="storage-cloud" style={headingStyle}>Cloud Storage</h2>
        {loading ? <LoadingRows label="Loading cloud storage" rowHeight={44} /> : CLOUD_PROVIDERS.map(renderProviderCard)}
      </section>

      <ConfirmDialog
        open={disconnecting !== null}
        title={`Disconnect ${disconnecting?.name ?? 'storage'}?`}
        consequence={disconnecting?.text ?? ''}
        confirmLabel="Confirm"
        destructive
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
