import React, { useRef, useState } from 'react';
import { Button } from './Button';
import { LoadingSpinner } from './Loading';

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_DIMENSION_PX = 512;

/** `small` always makes a new, small picture: a list can show hundreds of them. */
export async function validateAndPrepareImageFile(file: File, small = false): Promise<string> {
  const limit = small ? 320 : MAX_DIMENSION_PX;
  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.has(mime)) {
    throw new Error('Unsupported file type. Choose a PNG, JPEG, or WebP image.');
  }
  if (file.size === 0) {
    throw new Error('The selected image file is empty.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('Image is too large. Please select an image under 2 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('This picture could not be read. Choose another one.'));
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        resolve(reader.result);
      } else {
        reject(new Error('This picture could not be read. Choose another one.'));
      }
    };
    reader.readAsDataURL(file);
  });

  // Verify the file actually decodes as an image (prevents renamed/corrupt files)
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => {
      if (el.naturalWidth > 0 && el.naturalHeight > 0) {
        resolve(el);
      } else {
        reject(new Error('The selected file is not a valid readable image.'));
      }
    };
    el.onerror = () => reject(new Error('The selected file could not be decoded as a valid image.'));
    el.src = rawDataUrl;
  });

  // Downscale large images safely while preserving aspect ratio and transparency
  if (!small && img.naturalWidth <= limit && img.naturalHeight <= limit) {
    return rawDataUrl;
  }

  try {
    const scale = Math.min(1, limit / img.naturalWidth, limit / img.naturalHeight);
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUrl;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);
    if (small) return canvas.toDataURL('image/webp', 0.85);
    const outputMime = mime === 'image/jpeg' ? 'image/jpeg' : 'image/png';
    return canvas.toDataURL(outputMime, 0.92);
  } catch {
    return rawDataUrl;
  }
}

export interface ImageAssetPickerProps {
  kind: 'logo' | 'avatar';
  label: string;
  currentUrl: string | null | undefined;
  canEdit: boolean;
  saving?: boolean;
  emptyHint: string;
  /** Stands where the picture will be, such as the initials of a person. */
  emptyMark?: React.ReactNode;
  onSave: (nextDataUrl: string | null) => Promise<void>;
  testIdPrefix: string;
}

/**
 * Validated local file picker for Organisation Logo and Profile Photo.
 * Supports PNG, JPEG, and WebP up to 2 MB with real image decoding, aspect-preserved preview,
 * cancel/save confirmation, and removal.
 */
export const ImageAssetPicker: React.FC<ImageAssetPickerProps> = ({
  kind,
  label,
  currentUrl,
  canEdit,
  saving = false,
  emptyHint,
  emptyMark,
  onSave,
  testIdPrefix
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [stagedUrl, setStagedUrl] = useState<string | null | undefined>(undefined);
  const [processingFile, setProcessingFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const isDirty = stagedUrl !== undefined && stagedUrl !== (currentUrl ?? null);
  const previewUrl = stagedUrl !== undefined ? stagedUrl : (currentUrl ?? null);
  const busy = saving || submitting || processingFile;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setProcessingFile(true);
    try {
      const prepared = await validateAndPrepareImageFile(file);
      setStagedUrl(prepared);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'This picture could not be opened. Choose another one.');
    } finally {
      setProcessingFile(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!canEdit || busy || stagedUrl === undefined) return;
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onSave(stagedUrl);
      const removed = stagedUrl === null;
      setStagedUrl(undefined);
      setStatusMsg(removed ? `${label} removed.` : `${label} saved.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : `Unable to save ${label.toLowerCase()}.`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = () => {
    setStagedUrl(undefined);
    setErrorMsg(null);
    setStatusMsg(null);
  };

  const chooseLabel = previewUrl
    ? kind === 'logo'
      ? 'Change Logo'
      : 'Change Photo'
    : kind === 'logo'
      ? 'Choose Logo'
      : 'Choose Photo';

  const removeLabel = kind === 'logo' ? 'Remove Logo' : 'Remove Photo';

  return (
    <div
      data-testid={`${testIdPrefix}-picker`}
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        data-testid={`${testIdPrefix}-file-input`}
        aria-label={chooseLabel}
        style={{ display: 'none' }}
        onChange={(e) => void handleFileChange(e)}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-4)', flexWrap: 'wrap' }}>
        <div
          data-testid={`${testIdPrefix}-preview-box`}
          style={{
            width: kind === 'logo' ? '64px' : '56px',
            height: kind === 'logo' ? '64px' : '56px',
            borderRadius: kind === 'logo' ? '10px' : '9999px',
            border: '1px solid var(--cw-border-subtle)',
            background: 'var(--cw-bg-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            flexShrink: 0,
            padding: kind === 'logo' && previewUrl ? '6px' : '0'
          }}
        >
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={`${label} preview`}
              data-testid={`${testIdPrefix}-preview-img`}
              style={{
                maxWidth: '100%',
                maxHeight: '100%',
                width: kind === 'avatar' ? '100%' : 'auto',
                height: kind === 'avatar' ? '100%' : 'auto',
                objectFit: kind === 'avatar' ? 'cover' : 'contain',
                display: 'block'
              }}
            />
          ) : (
            <span style={{ fontSize: '11px', color: 'var(--cw-text-muted)', textAlign: 'center', padding: '4px' }}>
              {emptyMark ?? 'None'}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0, flex: '1 1 220px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--cw-space-2)', flexWrap: 'wrap' }}>
            <Button
              variant="secondary"
              disabled={!canEdit || busy}
              data-testid={`${testIdPrefix}-choose-btn`}
              onClick={() => inputRef.current?.click()}
            >
              {processingFile ? 'Checking…' : chooseLabel}
            </Button>
            {previewUrl ? (
              <Button
                variant="ghost"
                disabled={!canEdit || busy}
                data-testid={`${testIdPrefix}-remove-btn`}
                onClick={() => {
                  setErrorMsg(null);
                  setStatusMsg(null);
                  setStagedUrl(null);
                }}
              >
                {removeLabel}
              </Button>
            ) : null}
          </div>
          <span style={{ fontSize: '12px', color: 'var(--cw-text-secondary)' }}>
            {previewUrl ? 'PNG, JPEG, or WebP up to 2 MB. Aspect ratio is preserved automatically.' : emptyHint}
          </span>
        </div>
      </div>

      {isDirty ? (
        <div
          data-testid={`${testIdPrefix}-pending-actions`}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--cw-space-2)',
            flexWrap: 'wrap',
            padding: '10px 12px',
            borderRadius: 'var(--cw-radius-md)',
            background: 'var(--cw-bg-subtle)',
            border: '1px solid var(--cw-border-subtle)'
          }}
        >
          <span style={{ fontSize: '12px', color: 'var(--cw-text-primary)', marginRight: 'auto' }}>
            {stagedUrl === null ? `Ready to remove ${label.toLowerCase()}.` : `Preview ready. Save to update ${label.toLowerCase()}.`}
          </span>
          <Button
            variant="ghost"
            disabled={busy}
            data-testid={`${testIdPrefix}-cancel-btn`}
            onClick={handleCancel}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!canEdit || busy}
            data-testid={`${testIdPrefix}-save-btn`}
            onClick={() => void handleConfirmSave()}
          >
            {submitting ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <LoadingSpinner size={13} label="Saving" />
                Saving…
              </span>
            ) : (
              `Save ${kind === 'logo' ? 'Logo' : 'Photo'}`
            )}
          </Button>
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          data-testid={`${testIdPrefix}-error`}
          style={{
            fontSize: '12px',
            color: 'var(--cw-status-danger-text)',
            background: 'var(--cw-status-danger-bg)',
            border: '1px solid var(--cw-status-danger-border)',
            borderRadius: 'var(--cw-radius-sm)',
            padding: '8px 10px'
          }}
        >
          {errorMsg}
        </div>
      ) : null}

      {statusMsg ? (
        <div
          role="status"
          data-testid={`${testIdPrefix}-status`}
          style={{ fontSize: '12px', color: 'var(--cw-status-success-text)' }}
        >
          {statusMsg}
        </div>
      ) : null}
    </div>
  );
};
