import React, { useEffect, useState } from 'react';
import { Button } from '../components/Button';
import { ImageAssetPicker } from '../components/ImageAssetPicker';
import { StatusPill, TextField } from '../components/InputsAndPills';
import { ConfirmDialog, Dialog } from '../components/Overlays';
import { ContextualState, StructuredFormWrapper } from '../components/StructureAndForms';

export interface OrgStageConfigItem {
  id?: string;
  label: string;
  sortOrder: number;
  isActive: boolean;
}

export interface OrgManagedConnectionItem {
  connectionId: string;
  providerKind: 'local_fs' | 'nas_smb' | 'google_drive' | 'onedrive' | 'dropbox';
  displayName: string;
  providerAccountRef: string;
  state: string;
  scopeOwnership: 'personal' | 'organisation';
  affectedProjectCount: number;
  disconnectedAt: string | null;
}

function providerDisplayLabel(
  kind: OrgManagedConnectionItem['providerKind']
): string {
  switch (kind) {
    case 'google_drive':
      return 'Google Drive';
    case 'onedrive':
      return 'OneDrive / SharePoint';
    case 'dropbox':
      return 'Dropbox';
    case 'nas_smb':
      return 'NAS / SMB Share';
    case 'local_fs':
      return 'Local Storage';
  }
}

export interface OrgGeneralSettingsData {
  displayName: string;
  logoUrl: string | null;
  website: string;
  contactEmail: string;
  phoneNumber: string;
  address: string;
}

export interface OrgSettingsGeneralPanelProps {
  orgName: string;
  orgLogoUrl?: string | null;
  generalSettings?: OrgGeneralSettingsData | null;
  orgLifecycle: 'active' | 'restricted' | 'pending_deletion' | 'deleted';
  isOffline: boolean;
  stages: OrgStageConfigItem[];
  loading?: boolean;
  onSaveGeneralInfo?: (payload: OrgGeneralSettingsData) => Promise<void>;
  onSaveStages: (stages: Array<{ label: string; sortOrder: number; isActive: boolean }>) => Promise<void>;
  onOpenOrgExport?: () => void;
}

/**
 * Organisation Settings -> General panel (UX §10.2 + Phase 07 §15 + Phase 18):
 * Shows Organisation Name first, Organisation Logo real file picker, optional basic Organisation
 * information (Edit -> Save / Cancel), Studio Work Space Stages, and quiet Export Organisation Data action.
 */
export const OrgSettingsGeneralPanel: React.FC<OrgSettingsGeneralPanelProps> = ({
  orgName,
  orgLogoUrl = null,
  generalSettings = null,
  orgLifecycle,
  isOffline,
  stages,
  loading,
  onSaveGeneralInfo,
  onSaveStages,
  onOpenOrgExport
}) => {
  const [draftStages, setDraftStages] = useState<OrgStageConfigItem[]>(stages);
  const [newLabel, setNewLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [editingInfo, setEditingInfo] = useState(false);
  const [savingInfo, setSavingInfo] = useState(false);
  const [infoError, setInfoError] = useState<string | null>(null);
  const [infoWebsite, setInfoWebsite] = useState(generalSettings?.website ?? '');
  const [infoEmail, setInfoEmail] = useState(generalSettings?.contactEmail ?? '');
  const [infoPhone, setInfoPhone] = useState(generalSettings?.phoneNumber ?? '');
  const [infoAddress, setInfoAddress] = useState(generalSettings?.address ?? '');
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraftStages(stages);
  }, [stages]);

  useEffect(() => {
    if (!editingInfo && generalSettings) {
      setInfoWebsite(generalSettings.website ?? '');
      setInfoEmail(generalSettings.contactEmail ?? '');
      setInfoPhone(generalSettings.phoneNumber ?? '');
      setInfoAddress(generalSettings.address ?? '');
    }
  }, [generalSettings, editingInfo]);

  const effectiveLogoUrl = generalSettings?.logoUrl ?? orgLogoUrl ?? null;
  const canWrite = orgLifecycle === 'active' && !isOffline && !saving;

  const handleAddStage = () => {
    const trimmed = newLabel.trim();
    if (!trimmed) {
      setErrorMsg('Enter a non-blank Stage label.');
      return;
    }
    if (draftStages.some((s) => s.label.trim().toLowerCase() === trimmed.toLowerCase())) {
      setErrorMsg(`Stage '${trimmed}' already exists.`);
      return;
    }
    setErrorMsg(null);
    setSavedNotice(null);
    setDraftStages((prev) => [
      ...prev,
      { label: trimmed, sortOrder: prev.length, isActive: true }
    ]);
    setNewLabel('');
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= draftStages.length) return;
    setSavedNotice(null);
    setDraftStages((prev) => {
      const copy = [...prev];
      const item = copy[index]!;
      copy[index] = copy[nextIdx]!;
      copy[nextIdx] = item;
      return copy.map((s, idx) => ({ ...s, sortOrder: idx }));
    });
  };

  const handleSave = async () => {
    if (!canWrite) return;
    setSaving(true);
    setErrorMsg(null);
    setSavedNotice(null);
    try {
      await onSaveStages(
        draftStages.map((s, idx) => ({
          label: s.label.trim(),
          sortOrder: idx,
          isActive: s.isActive
        }))
      );
      setSavedNotice('Studio Work Space Stages updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save Work Space Stages');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      {/* Reading order per UX §10.2: Organisation Name -> value -> General */}
      <div
        style={{
          padding: '16px',
          border: '1px solid var(--cw-border-subtle)',
          borderRadius: 'var(--cw-radius-lg)',
          background: 'var(--cw-bg-surface)'
        }}
      >
        <div
          style={{
            fontSize: '11px',
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: 'var(--cw-text-secondary)',
            marginBottom: '6px'
          }}
        >
          Organisation Name
        </div>
        <div
          data-testid="org-settings-org-name"
          style={{ fontSize: '18px', fontWeight: 600, color: 'var(--cw-text-primary)' }}
        >
          {orgName}
        </div>
      </div>

      {/* Organisation Logo — Real local file picker (PNG/JPEG/WebP, aspect-preserved) */}
      <div
        data-testid="org-settings-logo-section"
        style={{
          padding: '16px',
          border: '1px solid var(--cw-border-subtle)',
          borderRadius: 'var(--cw-radius-lg)',
          background: 'var(--cw-bg-surface)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px'
        }}
      >
        <div
          style={{
            fontSize: '11px',
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: 'var(--cw-text-secondary)'
          }}
        >
          Organisation Logo
        </div>
        <ImageAssetPicker
          kind="logo"
          label="Organisation Logo"
          currentUrl={effectiveLogoUrl}
          canEdit={canWrite}
          emptyHint="No logo selected. Global header displays Organisation Name alone until you choose an image."
          testIdPrefix="org-logo"
          onSave={async (nextLogoUrl) => {
            if (!onSaveGeneralInfo) return;
            await onSaveGeneralInfo({
              displayName: generalSettings?.displayName?.trim() || orgName,
              logoUrl: nextLogoUrl,
              website: infoWebsite.trim(),
              contactEmail: infoEmail.trim(),
              phoneNumber: infoPhone.trim(),
              address: infoAddress.trim()
            });
          }}
        />
      </div>

      {/* Optional Basic Organisation Information (DEF-007: UX §10.2) */}
      <StructuredFormWrapper
        title="General — Basic Organisation Information (Optional)"
        editing={editingInfo}
        saving={savingInfo}
        dirty={editingInfo}
        canEdit={canWrite}
        onStartEdit={() => {
          setInfoNotice(null);
          setInfoError(null);
          setEditingInfo(true);
        }}
        onSave={() => {
          if (!canWrite || savingInfo) return;
          setInfoError(null);
          setInfoNotice(null);
          if (!onSaveGeneralInfo) {
            setEditingInfo(false);
            setInfoNotice('Basic Organisation information updated.');
            return;
          }
          setSavingInfo(true);
          void onSaveGeneralInfo({
            displayName: generalSettings?.displayName?.trim() || orgName,
            logoUrl: effectiveLogoUrl,
            website: infoWebsite.trim(),
            contactEmail: infoEmail.trim(),
            phoneNumber: infoPhone.trim(),
            address: infoAddress.trim()
          })
            .then(() => {
              setEditingInfo(false);
              setInfoNotice('Basic Organisation information updated.');
            })
            .catch((err) => {
              setInfoError(err instanceof Error ? err.message : 'Unable to save Organisation information.');
            })
            .finally(() => setSavingInfo(false));
        }}
        onCancel={() => {
          setInfoError(null);
          if (generalSettings) {
            setInfoWebsite(generalSettings.website ?? '');
            setInfoEmail(generalSettings.contactEmail ?? '');
            setInfoPhone(generalSettings.phoneNumber ?? '');
            setInfoAddress(generalSettings.address ?? '');
          }
          setEditingInfo(false);
        }}
      >
        {infoError ? (
          <div role="alert" style={{ fontSize: '12px', color: 'var(--cw-status-danger-text)', marginBottom: '8px' }}>
            {infoError}
          </div>
        ) : null}
        {editingInfo ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <TextField label="Website" value={infoWebsite} onChange={(e) => setInfoWebsite(e.target.value)} placeholder="https://studio.example" />
            <TextField label="Contact Email" value={infoEmail} onChange={(e) => setInfoEmail(e.target.value)} placeholder="hello@studio.example" />
            <TextField label="Phone Number" value={infoPhone} onChange={(e) => setInfoPhone(e.target.value)} placeholder="+1 555 0100" />
            <TextField label="Address" value={infoAddress} onChange={(e) => setInfoAddress(e.target.value)} placeholder="Studio street address" />
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px' }}>
            <div><strong>Website:</strong> {infoWebsite || '—'}</div>
            <div><strong>Contact Email:</strong> {infoEmail || '—'}</div>
            <div><strong>Phone Number:</strong> {infoPhone || '—'}</div>
            <div><strong>Address:</strong> {infoAddress || '—'}</div>
            {infoNotice ? <div role="status" style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', marginTop: '4px' }}>{infoNotice}</div> : null}
          </div>
        )}
      </StructuredFormWrapper>

      {onOpenOrgExport ? (
        <div
          style={{
            padding: '16px',
            border: '1px solid var(--cw-border-subtle)',
            borderRadius: 'var(--cw-radius-lg)',
            background: 'var(--cw-bg-surface)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap'
          }}
        >
          <div>
            <strong style={{ fontSize: '14px' }}>Organisation Data Portability</strong>
            <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
              Export authorised Organisation-native shared records and reference-only source manifests.
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={isOffline || orgLifecycle === 'deleted'}
            onClick={onOpenOrgExport}
          >
            Export Organisation Data
          </Button>
        </div>
      ) : null}

      <div
        style={{
          padding: '16px',
          border: '1px solid var(--cw-border-subtle)',
          borderRadius: 'var(--cw-radius-lg)',
          background: 'var(--cw-bg-surface)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}
      >
        <div>
          <h2 style={{ margin: '0 0 4px', fontSize: '15px', fontWeight: 600 }}>
            General — Studio Work Space Stages (Optional)
          </h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            Approved Stages appear in Project Work Space Stage selectors and Dashboard summaries.
            Leave empty if your studio does not require Work Space Stages.
          </p>
        </div>

        {orgLifecycle !== 'active' ? (
          <StatusPill tone="warning">
            Organisation is read-only. Stage edits are paused until service is active.
          </StatusPill>
        ) : null}

        {loading ? (
          <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>Loading Stages…</div>
        ) : draftStages.length === 0 ? (
          <div
            data-testid="org-stage-empty-msg"
            style={{
              padding: '12px',
              borderRadius: 'var(--cw-radius-md)',
              background: 'var(--cw-bg-subtle)',
              fontSize: '13px',
              color: 'var(--cw-text-secondary)'
            }}
          >
            No studio Stages configured yet. Files without a Stage show Not set.
          </div>
        ) : (
          <ul
            data-testid="org-stage-list"
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}
          >
            {draftStages.map((st, idx) => (
              <li
                key={st.id ?? `${st.label}-${idx}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  padding: '8px 10px',
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-md)',
                  background: 'var(--cw-bg-surface)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontWeight: 500, fontSize: '13px' }}>{st.label}</span>
                  {!st.isActive ? <StatusPill tone="neutral">Inactive</StatusPill> : null}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!canWrite || idx === 0}
                    aria-label={`Move Stage ${st.label} up`}
                    onClick={() => handleMove(idx, -1)}
                  >
                    ↑
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!canWrite || idx === draftStages.length - 1}
                    aria-label={`Move Stage ${st.label} down`}
                    onClick={() => handleMove(idx, 1)}
                  >
                    ↓
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!canWrite}
                    onClick={() => {
                      setSavedNotice(null);
                      setDraftStages((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, isActive: !item.isActive } : item
                        )
                      );
                    }}
                  >
                    {st.isActive ? 'Deactivate' : 'Reactivate'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!canWrite}
                    onClick={() => {
                      setSavedNotice(null);
                      setDraftStages((prev) =>
                        prev
                          .filter((_, i) => i !== idx)
                          .map((item, nextIdx) => ({ ...item, sortOrder: nextIdx }))
                      );
                    }}
                  >
                    Remove
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
          <input
            type="text"
            aria-label="New Work Space Stage label"
            data-testid="org-stage-new-input"
            placeholder="Add Stage label (e.g. Concept Design)..."
            value={newLabel}
            disabled={!canWrite}
            onChange={(e) => setNewLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddStage();
              }
            }}
            style={{
              flex: '1 1 220px',
              padding: '7px 10px',
              borderRadius: 'var(--cw-radius-md)',
              border: '1px solid var(--cw-border-strong)',
              font: 'inherit',
              fontSize: '13px'
            }}
          />
          <Button
            type="button"
            variant="secondary"
            data-testid="org-stage-add-btn"
            disabled={!canWrite || !newLabel.trim()}
            onClick={handleAddStage}
          >
            + Add Stage
          </Button>
          <Button
            type="button"
            variant="primary"
            data-testid="org-stage-save-btn"
            disabled={!canWrite}
            onClick={() => void handleSave()}
          >
            {saving ? 'Saving…' : 'Save Stages'}
          </Button>
        </div>

        {errorMsg ? (
          <div role="alert" style={{ fontSize: '13px', color: 'var(--cw-status-danger-text)' }}>
            {errorMsg}
          </div>
        ) : null}
        {savedNotice ? (
          <div style={{ fontSize: '13px', color: 'var(--cw-status-success-text)' }}>{savedNotice}</div>
        ) : null}
      </div>
    </div>
  );
};

export interface OrgSettingsConnectionsPanelProps {
  orgLifecycle: 'active' | 'restricted' | 'pending_deletion' | 'deleted';
  isOffline: boolean;
  connections: OrgManagedConnectionItem[];
  loading?: boolean;
  onAuthorizeConnection: (connectionId: string, providerAccountRef: string) => Promise<void>;
  onReconnectConnection: (connectionId: string) => Promise<void>;
  onDisconnectConnection: (connectionId: string) => Promise<void>;
}

/**
 * Organisation Settings -> Connections panel (UX §10.3):
 * Lightweight provider account & health overview without duplicating Work Space/Library file pickers.
 */
export const OrgSettingsConnectionsPanel: React.FC<OrgSettingsConnectionsPanelProps> = ({
  orgLifecycle,
  isOffline,
  connections,
  loading,
  onAuthorizeConnection,
  onReconnectConnection,
  onDisconnectConnection
}) => {
  const [authDialogConn, setAuthDialogConn] = useState<OrgManagedConnectionItem | null>(null);
  const [accountRefInput, setAccountRefInput] = useState('');
  const [disconnectConn, setDisconnectConn] = useState<OrgManagedConnectionItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canModify = orgLifecycle === 'active' && !isOffline;

  return (
    <div
      data-testid="org-settings-connections-panel"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}
    >
      <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
        Organisation-managed storage provider accounts and health status. Individual file/folder
        selection continues inside Work Space, Library, and Project Documents.
      </div>

      {errorMsg ? (
        <div role="alert" style={{ fontSize: '13px', color: 'var(--cw-status-danger-text)' }}>
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>Loading connections…</div>
      ) : connections.length === 0 ? (
        <ContextualState
          kind="empty"
          title="No Organisation-managed provider accounts connected"
          message="Accounts can also be authorised when adding files or folders inside Work Space or Library. Google/Microsoft sign-in does not automatically authorise cloud storage."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {connections.map((conn) => {
            const tone =
              conn.state === 'connected'
                ? 'success'
                : conn.state === 'reauth_required'
                  ? 'warning'
                  : 'neutral';
            const stateLabel =
              conn.state === 'connected'
                ? 'Connected'
                : conn.state === 'reauth_required'
                  ? 'Needs reauthorisation'
                  : 'Disconnected';
            return (
              <div
                key={conn.connectionId}
                data-testid={`org-connection-row-${conn.connectionId}`}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '12px 14px',
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-md)',
                  background: 'var(--cw-bg-surface)'
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ fontSize: '14px' }}>
                      {providerDisplayLabel(conn.providerKind)}
                    </strong>
                    <span style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
                      {conn.displayName}
                    </span>
                    <StatusPill tone={tone}>{stateLabel}</StatusPill>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
                    Account: {conn.providerAccountRef} · Affected Projects: {conn.affectedProjectCount}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {conn.providerKind === 'google_drive' ||
                  conn.providerKind === 'onedrive' ||
                  conn.providerKind === 'dropbox' ? (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={!canModify || busyId === conn.connectionId}
                      onClick={() => {
                        setAccountRefInput(conn.providerAccountRef || '');
                        setAuthDialogConn(conn);
                      }}
                    >
                      {conn.state === 'reauth_required' ? 'Authorise…' : 'Reauthorise…'}
                    </Button>
                  ) : null}
                  {conn.state === 'disconnected' ? (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={!canModify || busyId === conn.connectionId}
                      onClick={async () => {
                        setBusyId(conn.connectionId);
                        setErrorMsg(null);
                        try {
                          await onReconnectConnection(conn.connectionId);
                        } catch (e) {
                          setErrorMsg(e instanceof Error ? e.message : 'Reconnect failed');
                        } finally {
                          setBusyId(null);
                        }
                      }}
                    >
                      Reconnect
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={!canModify || busyId === conn.connectionId}
                      onClick={() => setDisconnectConn(conn)}
                    >
                      Disconnect
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(authDialogConn)}
        title={`Authorise ${authDialogConn ? providerDisplayLabel(authDialogConn.providerKind) : ''}`}
        onClose={() => setAuthDialogConn(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            Confirm the authorised provider account reference for this storage connection. Sign-in
            identity is kept separate from cloud storage access.
          </p>
          <input
            type="text"
            aria-label="Provider account identifier"
            value={accountRefInput}
            onChange={(e) => setAccountRefInput(e.target.value)}
            style={{
              padding: '8px 10px',
              border: '1px solid var(--cw-border-strong)',
              borderRadius: 'var(--cw-radius-md)',
              font: 'inherit',
              fontSize: '13px'
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <Button type="button" variant="secondary" onClick={() => setAuthDialogConn(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!accountRefInput.trim() || !authDialogConn}
              onClick={async () => {
                if (!authDialogConn) return;
                setBusyId(authDialogConn.connectionId);
                setErrorMsg(null);
                try {
                  await onAuthorizeConnection(authDialogConn.connectionId, accountRefInput.trim());
                  setAuthDialogConn(null);
                } catch (e) {
                  setErrorMsg(e instanceof Error ? e.message : 'Authorisation failed');
                } finally {
                  setBusyId(null);
                }
              }}
            >
              Confirm Authorisation
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(disconnectConn)}
        title="Disconnect storage source?"
        consequence={
          disconnectConn
            ? `Disconnecting "${disconnectConn.displayName}" affects ${disconnectConn.affectedProjectCount} linked Project(s) cleanly: shared availability becomes unavailable in Creative Work OS while physical customer-controlled files remain completely untouched.`
            : ''
        }
        confirmLabel="Disconnect"
        onCancel={() => setDisconnectConn(null)}
        onConfirm={async () => {
          if (!disconnectConn) return;
          setBusyId(disconnectConn.connectionId);
          setErrorMsg(null);
          try {
            await onDisconnectConnection(disconnectConn.connectionId);
            setDisconnectConn(null);
          } catch (e) {
            setErrorMsg(e instanceof Error ? e.message : 'Disconnect failed');
          } finally {
            setBusyId(null);
          }
        }}
      />
    </div>
  );
};
