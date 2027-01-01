import React, { useEffect, useRef, useState } from 'react';
import { Tooltip } from 'antd';

export interface InlineRenameInputProps {
  /** Initial item name. */
  value: string;
  /** Accessible label for the inline rename field. */
  ariaLabel: string;
  /** When true, auto-selects only the filename stem (excluding extension) like Windows File Explorer. */
  isFile?: boolean;
  maxLength?: number;
  /** Optional custom validation; return an error message string to block commit and keep editing active. */
  validate?: (trimmed: string) => string | null;
  /** Called only when the trimmed name changed and passed validation. */
  onCommit: (nextName: string) => void | Promise<void>;
  /** Called when cancelled via Escape or exited with an unchanged name. */
  onCancel: () => void;
  testId?: string;
}

const INVALID_FILE_CHARS = /[<>:"/\\|?*\u0000-\u001F]/;

/**
 * Universal Windows File Explorer-style inline rename input.
 * - Auto-focuses and selects existing name (or stem before extension for physical files).
 * - Enter validates and saves; Escape cancels; blur commits valid changes or exits cleanly if unchanged.
 * - Stops pointer and keyboard propagation so global shortcuts, item open, and drag never interfere.
 * - Zero Save/Cancel buttons, zero modal overlays, zero layout shift.
 */
export const InlineRenameInput: React.FC<InlineRenameInputProps> = ({
  value,
  ariaLabel,
  isFile = false,
  maxLength = 120,
  validate,
  onCommit,
  onCancel,
  testId = 'inline-rename-input',
}) => {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const settledRef = useRef(false);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    if (isFile) {
      const dot = value.lastIndexOf('.');
      if (dot > 0) {
        el.setSelectionRange(0, dot);
        return;
      }
    }
    el.select();
  }, [value, isFile]);

  const runCommit = async () => {
    if (settledRef.current || saving) return;
    const trimmed = draft.trim();
    if (!trimmed) {
      setError('Name cannot be empty.');
      inputRef.current?.focus();
      return;
    }
    if (isFile && INVALID_FILE_CHARS.test(trimmed)) {
      setError('A file name cannot contain \\ / : * ? " < > |');
      inputRef.current?.focus();
      return;
    }
    if (trimmed === value.trim()) {
      settledRef.current = true;
      onCancel();
      return;
    }
    const customError = validate?.(trimmed) ?? null;
    if (customError) {
      setError(customError);
      inputRef.current?.focus();
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onCommit(trimmed);
      settledRef.current = true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rename.');
      setSaving(false);
      inputRef.current?.focus();
    }
  };

  return (
    <Tooltip title={error ?? undefined} open={Boolean(error)} color="red">
      <input
        ref={inputRef}
        type="text"
        aria-label={ariaLabel}
        aria-invalid={Boolean(error) || undefined}
        data-testid={testId}
        value={draft}
        maxLength={maxLength}
        disabled={saving}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onChange={(e) => {
          setDraft(e.target.value);
          if (error) setError(null);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            e.preventDefault();
            void runCommit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            settledRef.current = true;
            onCancel();
          }
        }}
        onBlur={() => {
          if (!settledRef.current) void runCommit();
        }}
        style={{
          width: '100%',
          minWidth: 100,
          maxWidth: '100%',
          font: 'inherit',
          color: 'var(--cw-text-primary)',
          background: 'var(--cw-bg-surface)',
          border: `1px solid ${error ? 'var(--cw-danger)' : 'var(--cw-selection)'}`,
          borderRadius: 'var(--cw-radius-sm)',
          padding: '1px 6px',
          lineHeight: '20px',
          outline: 'none',
          boxSizing: 'border-box',
        }}
      />
    </Tooltip>
  );
};
