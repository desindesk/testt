import { LoadingRows } from '../components/Loading';
import React, { useEffect, useState } from 'react';
import { Button } from '../components/Button';
import { ImageAssetPicker } from '../components/ImageAssetPicker';
import { StatusPill, TextField } from '../components/InputsAndPills';
import { Facts, StructuredFormWrapper } from '../components/StructureAndForms';
import { showToast } from '../components/Toast';
import { Input, Switch } from 'antd';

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

export interface OrgGeneralSettingsData {
  displayName: string;
  logoUrl: string | null;
  showOrgNameOnHome?: boolean;
  website: string;
  contactEmail: string;
  phoneNumber: string;
  address: string;
}

export interface OrgSettingsBrandingPanelProps {
  orgName: string;
  orgLogoUrl?: string | null;
  showOrgNameOnHome?: boolean;
  generalSettings?: OrgGeneralSettingsData | null;
  orgLifecycle: 'active' | 'restricted' | 'pending_deletion' | 'deleted';
  isOffline: boolean;
  previewUserName?: string | null;
  onSaveGeneralInfo?: (payload: OrgGeneralSettingsData) => Promise<void>;
}

/**
 * Organisation Settings -> Branding panel:
 * Manages Organisation Logo (Upload / Change / Remove), displays registered Organisation Name,
 * toggles whether Organisation Name appears on Home (organisation-wide, default OFF),
 * and shows a live Home Page Branding Preview.
 */
export const OrgSettingsBrandingPanel: React.FC<OrgSettingsBrandingPanelProps> = ({
  orgName,
  orgLogoUrl = null,
  showOrgNameOnHome = false,
  generalSettings = null,
  orgLifecycle,
  isOffline,
  previewUserName,
  onSaveGeneralInfo
}) => {
  const effectiveLogoUrl = generalSettings?.logoUrl ?? orgLogoUrl ?? null;
  const effectiveShowName = generalSettings?.showOrgNameOnHome ?? showOrgNameOnHome ?? false;
  const [savingToggle, setSavingToggle] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [logoPreviewFailed, setLogoPreviewFailed] = useState(false);

  useEffect(() => {
    setLogoPreviewFailed(false);
  }, [effectiveLogoUrl]);

  const canWrite = orgLifecycle === 'active' && !isOffline && Boolean(onSaveGeneralInfo);
  const displayOrgName = (generalSettings?.displayName?.trim() || orgName || 'Creative Work OS').trim();
  const sampleFirstName = (previewUserName ?? '').trim().split(/\s+/)[0] || 'there';

  const handleSaveLogo = async (nextLogoUrl: string | null) => {
    if (!onSaveGeneralInfo) return;
    await onSaveGeneralInfo({
      displayName: displayOrgName,
      logoUrl: nextLogoUrl,
      showOrgNameOnHome: effectiveShowName,
      website: generalSettings?.website ?? '',
      contactEmail: generalSettings?.contactEmail ?? '',
      phoneNumber: generalSettings?.phoneNumber ?? '',
      address: generalSettings?.address ?? ''
    });
  };

  const handleToggleShowName = async (checked: boolean) => {
    if (!canWrite || savingToggle || !onSaveGeneralInfo) return;
    setSavingToggle(true);
    setToggleError(null);
    try {
      await onSaveGeneralInfo({
        displayName: displayOrgName,
        logoUrl: effectiveLogoUrl,
        showOrgNameOnHome: checked,
        website: generalSettings?.website ?? '',
        contactEmail: generalSettings?.contactEmail ?? '',
        phoneNumber: generalSettings?.phoneNumber ?? '',
        address: generalSettings?.address ?? ''
      });
      showToast(checked ? 'Organisation name will appear on Home.' : 'Organisation name hidden on Home.');
    } catch (err) {
      setToggleError(err instanceof Error ? err.message : 'Unable to save branding preference. Try again.');
    } finally {
      setSavingToggle(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }} data-testid="org-settings-branding-panel">
      <section className="cw-settings-card" data-testid="org-branding-logo-section">
        <ImageAssetPicker
          kind="logo"
          label="Organisation Logo"
          currentUrl={effectiveLogoUrl}
          canEdit={canWrite}
          emptyHint="Upload a PNG, JPEG, or WebP logo. Displayed at 80 × 80 px on the Home page while preserving its aspect ratio."
          testIdPrefix="org-branding-logo"
          onSave={handleSaveLogo}
        />
      </section>

      <section className="cw-settings-card" data-testid="org-branding-name-section">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="cw-quiet">Organisation Name</span>
          <div data-testid="org-branding-org-name" style={{ fontSize: 16, fontWeight: 600, color: 'var(--cw-text-primary)', overflowWrap: 'anywhere' }}>
            {displayOrgName}
          </div>
        </div>
        <div className="cw-branding-toggle-row">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <label htmlFor="cw-show-org-name-on-home" style={{ fontSize: 14, fontWeight: 500, color: 'var(--cw-text-primary)', cursor: canWrite ? 'pointer' : 'default' }}>
              Show Organisation Name on Home
            </label>
            <span className="cw-quiet" style={{ fontSize: 12 }}>
              Organisation-wide setting. When turned on, everyone in {displayOrgName} sees the organisation name directly below the logo on Home.
            </span>
          </div>
          <Switch
            id="cw-show-org-name-on-home"
            data-testid="org-show-name-on-home-toggle"
            checked={effectiveShowName}
            loading={savingToggle}
            disabled={!canWrite || savingToggle}
            onChange={(checked) => void handleToggleShowName(checked)}
          />
        </div>
        {toggleError ? <p role="alert" className="cw-error-text">{toggleError}</p> : null}
      </section>

      <section className="cw-settings-card" data-testid="org-branding-preview">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <strong style={{ fontSize: 14, color: 'var(--cw-text-primary)' }}>Home Page Branding Preview</strong>
          <span className="cw-quiet" style={{ fontSize: 12 }}>Live preview of how your organisation branding appears above the Home greeting.</span>
        </div>
        <div className="cw-branding-preview-stage">
          <div className="cw-home-head">
            {(effectiveLogoUrl && !logoPreviewFailed) || effectiveShowName ? (
              <div className="cw-home-org-brand">
                {effectiveLogoUrl && !logoPreviewFailed ? (
                  <img
                    src={effectiveLogoUrl}
                    alt={`${displayOrgName} logo`}
                    data-testid="org-branding-preview-logo"
                    className="cw-home-org-logo"
                    onError={() => setLogoPreviewFailed(true)}
                  />
                ) : null}
                {effectiveShowName ? (
                  <p className="cw-home-org" data-testid="org-branding-preview-name">{displayOrgName}</p>
                ) : null}
              </div>
            ) : null}
            <div className="cw-branding-preview-greeting">Good afternoon, {sampleFirstName}.</div>
          </div>
        </div>
      </section>
    </div>
  );
};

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
  const [editingName, setEditingName] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const saveName = async () => {
    const displayName = editingName?.trim();
    if (!displayName || savingName || !onSaveGeneralInfo) return;
    if (displayName === orgName) { setEditingName(null); return; }
    setSavingName(true);
    setNameError(null);
    try {
      // The other details go along as they are saved now, never as they stand half typed below.
      await onSaveGeneralInfo({ displayName, logoUrl: effectiveLogoUrl, website: generalSettings?.website ?? '', contactEmail: generalSettings?.contactEmail ?? '', phoneNumber: generalSettings?.phoneNumber ?? '', address: generalSettings?.address ?? '' });
      setEditingName(null);
      showToast('The studio has its new name.');
    } catch (cause) {
      setNameError(cause instanceof Error ? cause.message : 'The name could not be saved. Try again.');
    } finally {
      setSavingName(false);
    }
  };
  const stagesChanged = draftStages.length !== stages.length || draftStages.some((s, i) => s.label !== stages[i]!.label || s.isActive !== stages[i]!.isActive);

  const handleAddStage = () => {
    const trimmed = newLabel.trim();
    if (!trimmed) {
      setErrorMsg('Write a name for the Stage.');
      return;
    }
    if (draftStages.some((s) => s.label.trim().toLowerCase() === trimmed.toLowerCase())) {
      setErrorMsg(`There is a Stage “${trimmed}” already.`);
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
      setSavedNotice('Studio Stages updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save Stages');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-4)' }}>
      {/* The name first, then the logo (UX §10.2). */}
      <section className="cw-settings-card" data-testid="org-settings-logo-section">
        {editingName === null ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div><span className="cw-quiet">Studio name</span><div data-testid="org-settings-org-name" style={{ fontSize: 18, fontWeight: 600, overflowWrap: 'anywhere' }}>{orgName}</div></div>
            {canWrite && onSaveGeneralInfo ? <Button variant="secondary" data-testid="org-rename-btn" onClick={() => { setNameError(null); setEditingName(orgName); }}>Rename</Button> : null}
          </div>
        ) : (
          <form data-unsaved style={{ display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={(event) => { event.preventDefault(); void saveName(); }}>
            <TextField label="Studio name" required autoFocus maxLength={120} value={editingName} onChange={(event) => setEditingName(event.target.value)} hint="Everyone in the studio sees the new name at once." />
            {nameError ? <p role="alert" className="cw-error-text">{nameError}</p> : null}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button variant="secondary" disabled={savingName} onClick={() => setEditingName(null)}>Cancel</Button>
              <Button type="submit" variant="primary" data-testid="org-rename-save-btn" disabled={savingName || !editingName.trim()}>{savingName ? 'Saving…' : 'Save'}</Button>
            </div>
          </form>
        )}
        <ImageAssetPicker
          kind="logo"
          label="Logo"
          currentUrl={effectiveLogoUrl}
          canEdit={canWrite}
          emptyHint="The top bar shows your studio's name until you choose a logo."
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
      </section>

      {/* Optional Basic Organisation Information (DEF-007: UX §10.2) */}
      <StructuredFormWrapper
        title="Contact details"
        editing={editingInfo}
        saving={savingInfo}
        dirty={infoWebsite !== (generalSettings?.website ?? '') || infoEmail !== (generalSettings?.contactEmail ?? '') || infoPhone !== (generalSettings?.phoneNumber ?? '') || infoAddress !== (generalSettings?.address ?? '')}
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
            setInfoNotice('Contact details saved.');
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
              setInfoNotice('Contact details saved.');
            })
            .catch((err) => {
              setInfoError(err instanceof Error ? err.message : 'The details could not be saved. Try again.');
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
          <div role="alert" style={{ fontSize: '12px', color: 'var(--cw-status-danger-text)', marginBottom: 'var(--cw-space-2)' }}>
            {infoError}
          </div>
        ) : null}
        {editingInfo ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <TextField label="Website" value={infoWebsite} onChange={(e) => setInfoWebsite(e.target.value)} placeholder="https://studio.example" />
            <TextField label="Email" value={infoEmail} onChange={(e) => setInfoEmail(e.target.value)} placeholder="hello@studio.example" />
            <TextField label="Phone" value={infoPhone} onChange={(e) => setInfoPhone(e.target.value)} placeholder="+1 555 0100" />
            <TextField label="Address" value={infoAddress} onChange={(e) => setInfoAddress(e.target.value)} placeholder="Studio street address" />
          </div>
        ) : (
          <div>
            <Facts quiet rows={[['Website', infoWebsite], ['Email', infoEmail], ['Phone', infoPhone], ['Address', infoAddress]]} />
            {infoNotice ? <div role="status" style={{ fontSize: '12px', color: 'var(--cw-text-secondary)', marginTop: '4px' }}>{infoNotice}</div> : null}
          </div>
        )}
      </StructuredFormWrapper>

      <div className="cw-settings-card">
        <div>
          <h2 style={{ margin: '0 0 4px', fontSize: '15px', fontWeight: 600 }}>
            Stages
          </h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            A Stage says how far a file is, for example Concept or Approved. People choose one in the Files of a Project. You can leave this empty.
          </p>
        </div>

        {orgLifecycle !== 'active' ? (
          <StatusPill tone="warning">
            Your Organisation is read-only, so Stages cannot be changed now.
          </StatusPill>
        ) : null}

        {loading ? (
          <LoadingRows label="Loading Stages" />
        ) : draftStages.length === 0 ? (
          <div
            data-testid="org-stage-empty-msg"
            style={{
              padding: 'var(--cw-space-3)',
              borderRadius: 'var(--cw-radius-md)',
              background: 'var(--cw-bg-subtle)',
              fontSize: '13px',
              color: 'var(--cw-text-secondary)'
            }}
          >
            There are no Stages yet. Add the first one below. Files without a Stage show Not set.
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
                  gap: 'var(--cw-space-2)',
                  padding: '8px 10px',
                  border: '1px solid var(--cw-border-subtle)',
                  borderRadius: 'var(--cw-radius-md)',
                  background: 'var(--cw-bg-surface)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
                  <span style={{ fontWeight: 500, fontSize: '13px' }}>{st.label}</span>
                  {!st.isActive ? <StatusPill tone="neutral">Not offered</StatusPill> : null}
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
                </div>
              </li>
            ))}
          </ul>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--cw-space-2)' }}>
          <Input
            type="text"
            aria-label="New Stage label"
            data-testid="org-stage-new-input"
            placeholder="New Stage, for example Concept Design"
            value={newLabel}
            disabled={!canWrite}
            onChange={(e) => setNewLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddStage();
              }
            }}
            style={{ flex: '1 1 220px', fontSize: '13px' }}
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
            disabled={!canWrite || !stagesChanged}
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

      {onOpenOrgExport ? (
        <section className="cw-settings-card">
          <h2>Download your studio's data</h2>
          <p>Everything your Organisation keeps here, and a list of your files. The files themselves stay in your storage.</p>
          <div><Button variant="secondary" disabled={isOffline || orgLifecycle === 'deleted'} onClick={onOpenOrgExport}>Export Organisation Data</Button></div>
        </section>
      ) : null}
    </div>
  );
};
