import React from 'react';
import { Tooltip } from 'antd';
import { StorageProviderIcon } from '../projects/FileParts';
import type { ExternalStorageProviderId, StorageLocationItem, StorageOverviewData } from './StorageConnectionsPanel';

export interface StorageCardOption {
  id: string;
  provider: 'local_disk' | ExternalStorageProviderId;
  label: string;
  providerLabel: string;
  state: 'connected' | 'read_only' | 'unavailable';
  disabled: boolean;
  path?: string;
}

const PROVIDER_LABEL: Record<StorageCardOption['provider'], string> = {
  local_disk: 'Local Disk',
  nas: 'NAS',
  google_drive: 'Google Drive',
  onedrive: 'OneDrive',
  dropbox: 'Dropbox'
};

const STATE_LABEL: Record<StorageCardOption['state'], string> = {
  connected: 'Connected',
  read_only: 'Read-only',
  unavailable: 'Not reachable'
};

export function buildStorageCardOptions(
  overview: StorageOverviewData | null,
  options?: { includeCloudAccounts?: boolean; localDiskAvailable?: boolean }
): StorageCardOption[] {
  const includeLocal = options?.localDiskAvailable ?? true;
  const list: StorageCardOption[] = [];
  if (includeLocal) {
    list.push({
      id: 'local_disk',
      provider: 'local_disk',
      label: 'Local Disk',
      providerLabel: 'Local Disk',
      state: 'connected',
      disabled: false
    });
  }
  for (const item of overview?.connections ?? []) {
    if (item.account && !options?.includeCloudAccounts) continue;
    list.push({
      id: item.locationId,
      provider: item.provider,
      label: item.name || PROVIDER_LABEL[item.provider],
      providerLabel: PROVIDER_LABEL[item.provider],
      state: item.state,
      disabled: item.state !== 'connected',
      path: item.path
    });
  }
  return list;
}

export interface StorageCardSelectorProps {
  overview: StorageOverviewData | null;
  value: string;
  onChange: (storageId: string) => void;
  disabled?: boolean;
  includeCloudAccounts?: boolean;
  localDiskAvailable?: boolean;
  onManageStorage?: () => void;
  testId?: string;
  ariaLabel?: string;
}

/**
 * Shared Storage Card Selector (§06): displays actual available storage sources
 * (Local Disk, connected NAS, connected Cloud) as selectable cards with provider icons
 * and honest connection status. Never fabricates unconnected providers.
 */
export const StorageCardSelector: React.FC<StorageCardSelectorProps> = ({
  overview,
  value,
  onChange,
  disabled = false,
  includeCloudAccounts = false,
  localDiskAvailable = true,
  onManageStorage,
  testId = 'storage-card-selector',
  ariaLabel = 'Storage'
}) => {
  const cards = buildStorageCardOptions(overview, { includeCloudAccounts, localDiskAvailable });

  return (
    <div className="cw-storage-cards-wrap">
      <div
        role="radiogroup"
        aria-label={ariaLabel}
        data-testid={testId}
        className="cw-storage-cards"
      >
        {cards.map((card) => {
          const selected = value === card.id;
          const isDisabled = disabled || card.disabled;
          const statusNote = card.state === 'connected'
            ? (card.provider === 'local_disk' ? 'This computer' : card.providerLabel)
            : STATE_LABEL[card.state];
          const tooltipText = card.disabled
            ? `${card.label} is ${STATE_LABEL[card.state].toLowerCase()} and cannot be browsed right now.`
            : card.path
              ? `${card.label} (${card.path})`
              : `Select ${card.label}`;
          return (
            <Tooltip key={card.id} title={tooltipText}>
              <button
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={isDisabled}
                data-testid={`storage-card-${card.id}`}
                data-provider={card.provider}
                data-selected={selected ? 'true' : 'false'}
                className={`cw-storage-card${selected ? ' cw-storage-card-selected' : ''}`}
                onClick={() => {
                  if (!isDisabled && value !== card.id) onChange(card.id);
                }}
              >
                <span className="cw-storage-card-icon" aria-hidden="true">
                  <StorageProviderIcon kind={card.provider} size={18} />
                </span>
                <span className="cw-storage-card-text">
                  <span className="cw-storage-card-name">{card.label}</span>
                  <span className="cw-storage-card-state" data-state={card.state}>
                    {statusNote}
                  </span>
                </span>
              </button>
            </Tooltip>
          );
        })}
      </div>
      {onManageStorage ? (
        <button
          type="button"
          className="cw-storage-manage-link"
          data-testid="storage-cards-manage-link"
          onClick={onManageStorage}
        >
          Manage Storages
        </button>
      ) : null}
    </div>
  );
};

export function findStorageCardById(overview: StorageOverviewData | null, storageId: string): StorageLocationItem | null {
  if (storageId === 'local_disk' || !overview) return null;
  return overview.connections.find((c) => c.locationId === storageId) ?? null;
}
