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

interface ProviderDefinition {
  id: ExternalStorageProviderId;
  group: 'nas' | 'cloud';
  serverKind: OrgManagedConnectionItem['providerKind'];
  label: string;
  text: string;
  icon: React.ReactNode;
}

const NAS_PROVIDERS: ProviderDefinition[] = [
  {
    id: 'nas',
    group: 'nas',
    serverKind: 'nas_smb',
    label: 'Network Storage',
    text: 'SMB or shared network storage on your studio network.',
    icon: <NetworkIcon size={18} />
  }
];

const CLOUD_PROVIDERS: ProviderDefinition[] = [
  {
    id: 'google_drive',
    group: 'cloud',
    serverKind: 'google_drive',
    label: 'Google Drive',
    text: 'Connect Google Drive or its local folder on this computer.',
    icon: <GoogleIcon size={18} />
  },
  {
    id: 'onedrive',
    group: 'cloud',
    serverKind: 'onedrive',
    label: 'Microsoft OneDrive',
    text: 'Connect Microsoft OneDrive or its local folder on this computer.',
    icon: <OneDriveIcon size={18} />
  },
  {
    id: 'dropbox',
    group: 'cloud',
    serverKind: 'dropbox',
    label: 'Dropbox',
    text: 'Connect Dropbox or its local folder on this computer.',
    icon: <DropboxIcon size={18} />
  }
];

const LOCATION_STATE = {
  connected: { tone: 'success', label: 'Connected' },
  read_only: { tone: 'warning', label: 'Read-only' },
  unavailable: { tone: 'warning', label: 'Not reachable' }
} as const;

/** Project folders on a computer are managed in their Project. They are not studio-wide storage registrations. */
const isStorageConnection = (item: OrgManagedConnectionItem) =>
  item.providerKind !== 'local_fs' && item.providerAccountRef !== 'project-folder';

const Row: React.FC<{ icon?: React.ReactNode; title: string; text: string; child?: boolean; testId: string; children?: React.ReactNode }> = ({
  icon, title, text, child, testId, children
}) => (
  <div
    data-testid={testId}
    style={{
      display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--cw-space-3)', minHeight: 54, padding: '8px 14px',
      ...(child ? { paddingInlineStart: 46, borderBlockStart: '1px solid var(--cw-border-subtle)' } : {})
    }}
  >
    {icon ? <span aria-hidden="true" style={{ display: 'flex', color: 'var(--cw-text-secondary)', flexShrink: 0 }}>{icon}</span> : null}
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
  background: 'var(--cw-bg-surface)',
  overflow: 'hidden'
};

const groupHeadingStyle: React.CSSProperties = {
  margin: 0,
  fontSize: 13,
  fontWeight: 600,
  color: 'var(--cw-text-secondary)',
  letterSpacing: '0.02em'
};

/**
 * Organisation Settings → Storage: the canonical Storage management surface (§12, §13).
 * Classifies genuine supported providers into three clear groups: Local, NAS, and Cloud.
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

  const localAuthorisedFolders = overview?.recentFolders.filter((item) => item.provider === 'local_disk') ?? [];

  const renderProviderCard = (provider: ProviderDefinition) => {
    const local = overview?.connections.filter((item) => item.provider === provider.id) ?? [];
    const organisation = organisationConnections.filter((item) => item.providerKind === provider.serverKind && isStorageConnection(item));
    const hasConnected = local.some((item) => item.state === 'connected') || organisation.some((item) => item.state === 'connected');

    return (
      <div key={provider.id} style={cardStyle}>
        <Row testId={`storage-provider-${provider.id}`} icon={provider.icon} title={provider.label} text={provider.text}>
          {hasConnected ? <StatusPill tone="success">Connected</StatusPill> : null}
          {isDesktop && onSignIn && provider.id !== 'nas' && overview?.signInTo?.includes(provider.id) ? (
            <PopoverMenu
              triggerLabel={busy === provider.id ? 'Waiting for your browser…' : 'Connect'}
              triggerVariant="secondary"
              align="end"
              ariaLabel={`Connect ${provider.label}`}
              triggerTestId={`connect-${provider.id}`}
              disabled={readOnly || isOffline || busy !== null}
              menuWidth={280}
              items={[
                { id: 'sign-in', label: `Sign in to ${provider.label}`, onSelect: () => void run(provider.id, provider.id, () => onSignIn(provider.id as CloudProviderId)) },
                { id: 'folder', label: 'Use its folder on this computer', onSelect: () => void run(provider.id, provider.id, () => onConnect(provider.id)) }
              ]}
            />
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
          ) : !hasConnected ? (
            <StatusPill tone="neutral">Desktop app</StatusPill>
          ) : null}
        </Row>
        {error?.provider === provider.id ? (
          <div style={{ padding: '0 14px 12px' }}><Alert type="error" showIcon role="alert" title={error.text} /></div>
        ) : null}
        {local.map((item) => (
          <Row key={item.locationId} child testId={`storage-location-${item.locationId}`} title={item.name} text={item.path}>
            <StatusPill tone={LOCATION_STATE[item.state].tone}>
              {item.account && item.state === 'unavailable' ? 'Sign in again' : LOCATION_STATE[item.state].label}
            </StatusPill>
            {item.state === 'connected' ? null : (
              <Button
                variant="secondary"
                disabled={busy !== null}
                onClick={() => void run(provider.id, item.locationId, () => (item.account && onSignIn ? onSignIn(provider.id as CloudProviderId) : onReconnect(item.locationId)))}
              >
                {item.account ? 'Sign in' : 'Reconnect'}
              </Button>
            )}
            {readOnly ? null : more(item.name, [{
              id: 'disconnect',
              label: 'Disconnect',
              danger: true,
              onSelect: () => setDisconnecting({
                provider: provider.id,
                name: item.name,
                text: item.account
                  ? 'You are signed out of it on this computer. Folders you added from it show as not reachable until you sign in again. No file is changed.'
                  : 'You can no longer choose it for new Projects. Projects already on it keep working, and no file is changed.',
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
      <p style={{ margin: 0, fontSize: 13, color: 'var(--cw-text-secondary)' }}>
        {isDesktop
          ? 'Your files stay in your own storage. Creative Work OS only accesses locations you authorise.'
          : 'Your files stay in your own storage. Connect Local Disk, NAS and cloud folders in the desktop app.'}
      </p>

      {/* Group 1: Local (§13) */}
      <section aria-labelledby="storage-group-local" data-testid="storage-group-local" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
        <h2 id="storage-group-local" style={groupHeadingStyle}>Local</h2>
        <div style={cardStyle}>
          <Row
            testId="storage-local-disk"
            icon={<ComputerIcon size={18} />}
            title="Local Disk"
            text={isDesktop ? 'Built into this computer. Access stays limited to folders you authorise.' : 'Local Disk is built into the installed desktop app on your computer.'}
          >
            {isDesktop && overview ? <StatusPill tone="success">Connected</StatusPill> : <StatusPill tone="neutral">Desktop app</StatusPill>}
          </Row>
          {localAuthorisedFolders.map((folder) => (
            <Row key={folder.locationId} child testId={`storage-local-folder-${folder.locationId}`} title={folder.name} text={folder.path}>
              <StatusPill tone={LOCATION_STATE[folder.state].tone}>{LOCATION_STATE[folder.state].label}</StatusPill>
            </Row>
          ))}
        </div>
      </section>

      {/* Group 2: NAS (§13) */}
      <section aria-labelledby="storage-group-nas" data-testid="storage-group-nas" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
        <h2 id="storage-group-nas" style={groupHeadingStyle}>NAS</h2>
        {loading ? <LoadingRows label="Loading NAS storage" rowHeight={44} /> : NAS_PROVIDERS.map(renderProviderCard)}
      </section>

      {/* Group 3: Cloud (§13) */}
      <section aria-labelledby="storage-group-cloud" data-testid="storage-group-cloud" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
          <h2 id="storage-group-cloud" style={groupHeadingStyle}>Cloud</h2>
          <LearnMore topic="storage_libraries" about="storage" />
        </div>
        {loading ? (
          <LoadingRows label="Loading cloud storage" rowHeight={44} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-2)' }}>
            {CLOUD_PROVIDERS.map(renderProviderCard)}
          </div>
        )}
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
