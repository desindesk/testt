import React, { useEffect, useState } from 'react';
import { Alert, Input, Segmented, Tooltip } from 'antd';
import { Button } from '../components/Button';
import { FolderIcon, PlusIcon } from '../components/Icons';
import { Dialog } from '../components/Overlays';
import type { StorageOverviewData } from '../storage/StorageConnectionsPanel';
import { StorageCardSelector, findStorageCardById } from '../storage/StorageCardSelector';
import type { DesktopApp } from './FileParts';

export interface AddBrowseSelection {
  /** Human-readable path or summary shown in the File or folder location field. */
  locationLabel: string;
  /** Number of items selected (1 for a folder or single file). */
  count: number;
  /** Commits the registration/link when the user clicks Add. Never runs before confirmation. */
  commit: () => Promise<void>;
}

export interface AddFilesPopoverProps {
  open: boolean;
  onClose: () => void;
  storageOverview: StorageOverviewData | null;
  hasDesktopCompanion: boolean;
  isOffline: boolean;
  desktopApp?: DesktopApp;
  /**
   * Native/adapter browser handler invoked when the user clicks Browse.
   * Returns a staged selection (or null if cancelled) without mutating records until Add is clicked.
   */
  onBrowse?: (params: {
    storageId: string;
    kind: 'files' | 'folder';
  }) => Promise<AddBrowseSelection | null>;
  /** Fallback direct handlers when two-step browse staging is unavailable. */
  onAddFiles?: () => Promise<void> | void;
  onAddFolder?: () => Promise<void> | void;
  onAddFromStorage?: () => void;
  /** Project Files only: link existing files from My Work without copying. */
  onAddFromWorkspace?: () => void;
  onManageStorage?: () => void;
}

/**
 * Compact Add Files / Folders popover (§05, §07, §08, §09):
 * Replaces the legacy Add dropdown with selectable Storage Cards across the top,
 * a File or folder location field + Browse button, and Cancel / Add confirmation buttons.
 */
export const AddFilesPopover: React.FC<AddFilesPopoverProps> = ({
  open,
  onClose,
  storageOverview,
  hasDesktopCompanion,
  isOffline,
  desktopApp,
  onBrowse,
  onAddFiles,
  onAddFolder,
  onAddFromStorage,
  onAddFromWorkspace,
  onManageStorage
}) => {
  const [storageId, setStorageId] = useState<string>('local_disk');
  const [browseKind, setBrowseKind] = useState<'files' | 'folder'>('files');
  const [staged, setStaged] = useState<AddBrowseSelection | null>(null);
  const [browsing, setBrowsing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStorageId('local_disk');
    setBrowseKind('files');
    setStaged(null);
    setError(null);
    setBrowsing(false);
    setSubmitting(false);
  }, [open]);

  if (!open) return null;

  const selectedConn = findStorageCardById(storageOverview, storageId);
  const isCloudAccount = Boolean(selectedConn?.account);
  const canBrowseNow = !isOffline && (hasDesktopCompanion || Boolean(onBrowse));

  const handleSelectStorage = (nextId: string) => {
    setStorageId(nextId);
    // Changing storage clears any previous incompatible staged destination (§06)
    setStaged(null);
    setError(null);
  };

  const handleBrowse = async () => {
    if (browsing || submitting) return;
    setError(null);
    if (!hasDesktopCompanion && !onBrowse) {
      setError('Browsing local or network storage requires the Creative Work OS desktop app.');
      return;
    }
    if (isOffline) {
      setError('You are offline. Connect again to add files or folders.');
      return;
    }
    if (onBrowse) {
      setBrowsing(true);
      try {
        const result = await onBrowse({
          storageId,
          kind: isCloudAccount ? 'folder' : browseKind
        });
        if (result) setStaged(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not browse the selected storage.');
      } finally {
        setBrowsing(false);
      }
      return;
    }
    // Fallback to existing handlers if caller did not supply staged browse
    if (storageId !== 'local_disk' && onAddFromStorage) {
      onClose();
      onAddFromStorage();
      return;
    }
    if (browseKind === 'folder' && onAddFolder) {
      onClose();
      await onAddFolder();
      return;
    }
    if (onAddFiles) {
      onClose();
      await onAddFiles();
    }
  };

  const handleConfirmAdd = async () => {
    if (!staged || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await staged.commit();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the selected items. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      title="Add Files / Folders"
      description="Your files stay in their original storage. Nothing is copied, moved or uploaded."
      onClose={() => { if (!submitting && !browsing) onClose(); }}
    >
      <div className="cw-add-popover-body" data-testid="add-files-popover">
        <div className="cw-add-popover-section">
          <span className="cw-add-popover-label">Storage</span>
          <StorageCardSelector
            overview={storageOverview}
            value={storageId}
            onChange={handleSelectStorage}
            includeCloudAccounts
            localDiskAvailable
            disabled={browsing || submitting}
            onManageStorage={onManageStorage ? () => { onClose(); onManageStorage(); } : undefined}
            testId="add-storage-cards"
            ariaLabel="Select storage to browse"
          />
        </div>

        <div className="cw-add-popover-section">
          <div className="cw-add-location-head">
            <span className="cw-add-popover-label">File or folder location</span>
            {!isCloudAccount ? (
              <Segmented<'files' | 'folder'>
                size="small"
                aria-label="Selection type"
                data-testid="add-browse-kind"
                value={browseKind}
                disabled={browsing || submitting}
                onChange={(next) => { setBrowseKind(next); setStaged(null); setError(null); }}
                options={[
                  { value: 'files', label: 'Files' },
                  { value: 'folder', label: 'Folder' }
                ]}
              />
            ) : null}
          </div>
          <div className="cw-add-location-row">
            <Input
              readOnly
              aria-label="File or folder location"
              data-testid="add-location-input"
              value={staged?.locationLabel ?? ''}
              placeholder={
                hasDesktopCompanion || onBrowse
                  ? `Click Browse to choose ${browseKind === 'folder' || isCloudAccount ? 'a folder' : 'files'} from ${selectedConn?.name ?? 'Local Disk'}`
                  : 'Open Creative Work OS desktop app to browse storage'
              }
            />
            <Tooltip title={`Browse ${selectedConn?.name ?? 'Local Disk'} for ${browseKind === 'folder' || isCloudAccount ? 'a folder' : 'files'}`}>
              <span>
                <Button
                  type="button"
                  variant="secondary"
                  data-testid="add-browse-btn"
                  loading={browsing}
                  disabled={submitting || (!canBrowseNow && !desktopApp)}
                  onClick={() => void handleBrowse()}
                >
                  <FolderIcon size={14} /> Browse
                </Button>
              </span>
            </Tooltip>
          </div>
          {staged ? (
            <p className="cw-note" style={{ margin: 0 }} data-testid="add-selection-summary">
              {staged.count === 1 ? '1 item ready to add.' : `${staged.count} items ready to add.`}
            </p>
          ) : null}
        </div>

        {!hasDesktopCompanion && desktopApp ? (
          <Alert
            type="info"
            showIcon
            title="Local and network files are added in the desktop app"
            description="Your files stay on your storage and appear here automatically."
            action={(
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {desktopApp.download ? (
                  <Button size="row" onClick={() => window.open(desktopApp.download!, '_blank', 'noopener')}>
                    Get the desktop app
                  </Button>
                ) : null}
                <Button size="row" variant="primary" onClick={() => { window.location.assign(desktopApp.link); }}>
                  Open the desktop app
                </Button>
              </div>
            )}
          />
        ) : null}

        {onAddFromWorkspace ? (
          <div className="cw-add-workspace-alt">
            <Button
              type="button"
              variant="ghost"
              data-testid="add-from-workspace-btn"
              disabled={isOffline || submitting || browsing}
              onClick={() => { onClose(); onAddFromWorkspace(); }}
            >
              <PlusIcon size={14} /> Add from My Work…
            </Button>
          </div>
        ) : null}

        {error ? <Alert type="error" showIcon role="alert" title={error} /> : null}

        <div className="cw-dialog-actions">
          <Button type="button" data-testid="add-popover-cancel" disabled={submitting || browsing} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            data-testid="add-popover-confirm"
            loading={submitting}
            disabled={!staged || submitting || browsing || isOffline}
            onClick={() => void handleConfirmAdd()}
          >
            Add
          </Button>
        </div>
      </div>
    </Dialog>
  );
};
