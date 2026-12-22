import React, { useState } from 'react';
import { Alert, Button, Card, Descriptions, Drawer, Empty, Input, Modal, Segmented, Space, Spin, Tag, Typography } from 'antd';
import { FileOutlined, FolderOutlined, ReloadOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { StorageIcon } from '../components/Icons';

export interface StorageBrowseEntry {
  name: string;
  relativePath: string;
  fullPath: string;
  isDirectory: boolean;
  sizeBytes: number | null;
  extension: string;
  modifiedAt: string | null;
  inaccessible?: boolean;
}

export interface StorageBrowseResult {
  rootPath: string;
  currentPath: string;
  relativePath: string;
  parentRelativePath: string | null;
  totalEntries: number;
  truncated: boolean;
  entries: StorageBrowseEntry[];
}

export type StorageKind = 'local' | 'nas' | 'cloud';

export type StorageConnectionStatus =
  | 'not_connected'
  | 'connecting'
  | 'connected'
  | 'read_only'
  | 'unavailable'
  | 'permission_denied'
  | 'auth_required'
  | 'failed';

export interface StorageConnectionRecord {
  id: string;
  name: string;
  kind: StorageKind;
  location: string;
  status: StorageConnectionStatus;
  writable: boolean;
  providerLabel?: string;
}

export interface ConnectionsStorageWorkspaceProps {
  connections: StorageConnectionRecord[];
  canManageConnections: boolean;
  nativePickerAvailable: boolean;
  onPickNativeFolder?: (kind: 'local' | 'nas') => Promise<string | null>;
  onBrowseStorage?: (rootPath: string, relativePath?: string) => Promise<StorageBrowseResult>;
  onConnectStorage: (input: { name: string; kind: StorageKind; location: string; providerLabel?: string }) => void | Promise<void>;
  onReconnectStorage: (connectionId: string) => void | Promise<void>;
  onDisconnectStorage: (connectionId: string) => void | Promise<void>;
}

const STATUS_META: Record<StorageConnectionStatus, { label: string; color: string }> = {
  not_connected: { label: 'Not connected', color: 'default' },
  connecting: { label: 'Connecting', color: 'processing' },
  connected: { label: 'Connected', color: 'green' },
  read_only: { label: 'Read-only', color: 'gold' },
  unavailable: { label: 'Unavailable', color: 'orange' },
  permission_denied: { label: 'Permission denied', color: 'red' },
  auth_required: { label: 'Authentication required', color: 'orange' },
  failed: { label: 'Connection failed', color: 'red' }
};

export const ConnectionsStorageWorkspace: React.FC<ConnectionsStorageWorkspaceProps> = ({
  connections,
  canManageConnections,
  nativePickerAvailable,
  onPickNativeFolder,
  onBrowseStorage,
  onConnectStorage,
  onReconnectStorage,
  onDisconnectStorage
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [kind, setKind] = useState<StorageKind>('local');
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [cloudProvider, setCloudProvider] = useState('Google Drive');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [browsingConn, setBrowsingConn] = useState<StorageConnectionRecord | null>(null);
  const [browseResult, setBrowseResult] = useState<StorageBrowseResult | null>(null);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [browseError, setBrowseError] = useState<string | null>(null);

  const loadBrowseDir = async (conn: StorageConnectionRecord, relativePath = '') => {
    if (!onBrowseStorage) return;
    setBrowsingConn(conn);
    setBrowseLoading(true);
    setBrowseError(null);
    try {
      const res = await onBrowseStorage(conn.location, relativePath);
      setBrowseResult(res);
    } catch (err) {
      setBrowseError(err instanceof Error ? err.message : 'Unable to enumerate this storage directory.');
    } finally {
      setBrowseLoading(false);
    }
  };

  const deriveDefaultName = (pickedPath: string, storageKind: StorageKind): string => {
    const trimmed = pickedPath.trim().replace(/[\\/]+$/, '');
    if (/^[a-zA-Z]:$/.test(trimmed)) {
      return storageKind === 'nas' ? `Network Drive (${trimmed})` : `Local Drive (${trimmed})`;
    }
    const parts = trimmed.split(/[\\/]/).filter(Boolean);
    return parts[parts.length - 1] ?? (storageKind === 'nas' ? 'Studio NAS' : 'Studio Storage');
  };

  const handlePickFolder = async () => {
    if (!onPickNativeFolder || (kind !== 'local' && kind !== 'nas')) return;
    setErrorText(null);
    try {
      const picked = await onPickNativeFolder(kind);
      if (picked) {
        setLocation(picked);
        if (!name.trim()) {
          setName(deriveDefaultName(picked, kind));
        }
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Unable to open native folder picker.');
    }
  };

  const handleSubmit = async () => {
    const trimmedName = name.trim();
    const trimmedLoc = location.trim();
    if (!trimmedName || !trimmedLoc) {
      setErrorText('Enter both a connection name and an authorised storage location.');
      return;
    }
    setErrorText(null);
    setSubmitting(true);
    try {
      await onConnectStorage({
        name: trimmedName,
        kind,
        location: trimmedLoc,
        providerLabel: kind === 'cloud' ? cloudProvider : undefined
      });
      setName('');
      setLocation('');
      setModalOpen(false);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Unable to verify this storage connection.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-label="Connections and Storage" data-testid="connections-storage-workspace" style={{ maxWidth: 980, width: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
        <Space>
          <StorageIcon size={20} />
          <Typography.Title level={3} style={{ margin: 0 }}>
            Connections &amp; Storage
          </Typography.Title>
        </Space>
        {canManageConnections ? (
          <Button type="primary" data-testid="connect-storage-btn" onClick={() => setModalOpen(true)}>
            Connect Storage
          </Button>
        ) : null}
      </div>

      <Typography.Paragraph type="secondary" style={{ marginBottom: 16 }}>
        Connect real studio storage locations (Local Storage, NAS / Network, or supported Cloud Storage). Creative Work OS manages project metadata around your actual files without duplicating binaries.
      </Typography.Paragraph>

      {connections.length === 0 ? (
        <Card>
          <Empty description="No storage locations connected yet. Connect a verified writable location before creating new Projects." />
        </Card>
      ) : (
        <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
          {connections.map((conn) => {
            const statusMeta = STATUS_META[conn.status];
            return (
              <Card key={conn.id} size="small" data-testid={`storage-conn-${conn.id}`}>
                <Descriptions
                  size="small"
                  column={{ xs: 1, sm: 2 }}
                  title={
                    <Space>
                      <span>{conn.name}</span>
                      <Tag color={statusMeta.color}>{statusMeta.label}</Tag>
                    </Space>
                  }
                  extra={
                    <Space>
                      {onBrowseStorage && (conn.status === 'connected' || conn.status === 'read_only') ? (
                        <Button
                          size="small"
                          data-testid={`browse-storage-${conn.id}`}
                          onClick={() => void loadBrowseDir(conn, '')}
                        >
                          Browse
                        </Button>
                      ) : null}
                      {canManageConnections && conn.status !== 'connected' ? (
                        <Button size="small" onClick={() => void onReconnectStorage(conn.id)}>
                          Reconnect
                        </Button>
                      ) : null}
                      {canManageConnections ? (
                        <Button size="small" danger onClick={() => void onDisconnectStorage(conn.id)}>
                          Disconnect
                        </Button>
                      ) : null}
                    </Space>
                  }
                >
                  <Descriptions.Item label="Storage type">
                    {conn.kind === 'local' ? 'Local Storage' : conn.kind === 'nas' ? 'NAS / Network' : `Cloud Storage (${conn.providerLabel ?? 'Provider'})`}
                  </Descriptions.Item>
                  <Descriptions.Item label="Authorised location">{conn.location}</Descriptions.Item>
                  <Descriptions.Item label="Access capability">
                    {conn.writable ? 'Read & Write' : 'Read-only'}
                  </Descriptions.Item>
                </Descriptions>
              </Card>
            );
          })}
        </Space>
      )}

      <Modal
        open={modalOpen}
        title="Connect Storage"
        okText="Verify & Connect"
        cancelText="Cancel"
        confirmLoading={submitting}
        onCancel={() => {
          setErrorText(null);
          setModalOpen(false);
        }}
        onOk={() => void handleSubmit()}
      >
        <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
          <Segmented
            block
            value={kind}
            onChange={(val) => {
              setKind(val as StorageKind);
              setErrorText(null);
            }}
            options={[
              { label: 'Local Storage', value: 'local' },
              { label: 'NAS / Network', value: 'nas' },
              { label: 'Cloud Storage', value: 'cloud' }
            ]}
          />

          {errorText ? <Alert type="error" showIcon title={errorText} /> : null}

          <div>
            <Typography.Text strong>Connection name</Typography.Text>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={kind === 'local' ? 'e.g. Studio Projects Drive' : kind === 'nas' ? 'e.g. Studio NAS Share' : 'e.g. Studio Cloud Sync'}
            />
          </div>

          {kind === 'cloud' ? (
            <div>
              <Typography.Text strong>Cloud provider (OS-synchronised folder)</Typography.Text>
              <Segmented
                block
                value={cloudProvider}
                onChange={(v) => setCloudProvider(String(v))}
                options={['Google Drive', 'OneDrive', 'Dropbox']}
              />
            </div>
          ) : null}

          <div>
            <Typography.Text strong>
              {kind === 'nas' ? 'Network share / mounted path' : 'Authorised directory path'}
            </Typography.Text>
            <Space.Compact style={{ width: '100%', marginTop: 4 }}>
              <Input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={kind === 'nas' ? '\\\\NAS\\Studio\\Projects or /Volumes/Studio' : 'D:\\Studio\\Projects or /Users/Studio/Projects'}
              />
              {nativePickerAvailable && onPickNativeFolder && kind !== 'cloud' ? (
                <Button onClick={() => void handlePickFolder()}>Browse</Button>
              ) : null}
            </Space.Compact>
          </div>
        </Space>
      </Modal>

      <Drawer
        open={Boolean(browsingConn)}
        title={browsingConn ? `Browse: ${browsingConn.name}` : 'Browse Storage'}
        size="large"
        onClose={() => {
          setBrowsingConn(null);
          setBrowseResult(null);
          setBrowseError(null);
        }}
        extra={
          browsingConn ? (
            <Space>
              {browseResult && browseResult.parentRelativePath !== null ? (
                <Button
                  size="small"
                  icon={<ArrowLeftOutlined />}
                  onClick={() => void loadBrowseDir(browsingConn, browseResult.parentRelativePath ?? '')}
                >
                  Up
                </Button>
              ) : null}
              <Button
                size="small"
                icon={<ReloadOutlined />}
                onClick={() => void loadBrowseDir(browsingConn, browseResult?.relativePath ?? '')}
              >
                Refresh
              </Button>
            </Space>
          ) : null
        }
      >
        <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
          {browseResult ? (
            <Typography.Text type="secondary" data-testid="storage-browse-current-path">
              {browseResult.currentPath} ({browseResult.totalEntries} items)
            </Typography.Text>
          ) : null}
          {browseError ? <Alert type="error" showIcon title={browseError} /> : null}
          {browseLoading ? (
            <div style={{ padding: 32, textAlign: 'center' }}>
              <Spin />
            </div>
          ) : browseResult && browseResult.entries.length === 0 ? (
            <Empty description="This directory is empty." />
          ) : browseResult ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }} data-testid="storage-browse-entries">
              {browseResult.entries.map((entry) => (
                <div
                  key={entry.relativePath}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    borderRadius: 'var(--cw-radius-sm)',
                    border: '1px solid var(--cw-border-subtle)',
                    background: 'var(--cw-bg-surface)'
                  }}
                >
                  <Button
                    type="text"
                    size="small"
                    disabled={!entry.isDirectory}
                    icon={entry.isDirectory ? <FolderOutlined /> : <FileOutlined />}
                    onClick={() => {
                      if (entry.isDirectory && browsingConn) {
                        void loadBrowseDir(browsingConn, entry.relativePath);
                      }
                    }}
                    style={{ paddingInline: 0, textAlign: 'left' }}
                  >
                    {entry.name}
                  </Button>
                  <Space size={6}>
                    {entry.inaccessible ? <Tag color="orange">Restricted</Tag> : null}
                    {entry.extension ? <Tag>{entry.extension.toUpperCase()}</Tag> : null}
                    {entry.isDirectory ? <Tag color="blue">Folder</Tag> : null}
                  </Space>
                </div>
              ))}
            </div>
          ) : null}
        </Space>
      </Drawer>
    </section>
  );
};
