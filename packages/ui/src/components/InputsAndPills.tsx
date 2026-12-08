import React from 'react';

export interface TextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
}

export const TextField: React.FC<TextFieldProps> = ({ label, id, error, hint, required, style, ...rest }) => {
  const inputId = id ?? `cw-field-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <label htmlFor={inputId} style={{ fontSize: '13px', fontWeight: 500, color: 'var(--cw-text-primary)' }}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <input
        id={inputId}
        required={required}
        aria-invalid={error ? true : undefined}
        style={{
          padding: '8px 10px',
          borderRadius: 'var(--cw-radius-md)',
          border: `1px solid ${error ? 'var(--cw-status-danger-border)' : 'var(--cw-border-strong)'}`,
          background: 'var(--cw-bg-surface)',
          color: 'var(--cw-text-primary)',
          font: 'inherit',
          ...style
        }}
        {...rest}
      />
      {hint && !error ? (
        <span style={{ fontSize: '12px', color: 'var(--cw-text-muted)' }}>{hint}</span>
      ) : null}
      {error ? (
        <span role="alert" style={{ fontSize: '12px', color: 'var(--cw-status-danger-text)' }}>
          {error}
        </span>
      ) : null}
    </div>
  );
};

export interface StatusPillProps {
  tone?: 'neutral' | 'accent' | 'warning' | 'danger' | 'success';
  children: React.ReactNode;
}

export const StatusPill: React.FC<StatusPillProps> = ({ tone = 'neutral', children }) => {
  const tones: Record<NonNullable<StatusPillProps['tone']>, React.CSSProperties> = {
    neutral: {
      background: 'var(--cw-status-neutral-bg)',
      color: 'var(--cw-status-neutral-text)',
      borderColor: 'var(--cw-status-neutral-border)'
    },
    accent: {
      background: 'var(--cw-bg-active-soft)',
      color: 'var(--cw-accent-text)',
      borderColor: 'var(--cw-accent-primary)'
    },
    warning: {
      background: 'var(--cw-status-warning-bg)',
      color: 'var(--cw-status-warning-text)',
      borderColor: 'var(--cw-status-warning-border)'
    },
    danger: {
      background: 'var(--cw-status-danger-bg)',
      color: 'var(--cw-status-danger-text)',
      borderColor: 'var(--cw-status-danger-border)'
    },
    success: {
      background: 'var(--cw-status-success-bg)',
      color: 'var(--cw-status-success-text)',
      borderColor: 'var(--cw-status-success-border)'
    }
  };
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 8px',
        fontSize: '12px',
        fontWeight: 500,
        borderRadius: 'var(--cw-radius-pill)',
        border: '1px solid',
        whiteSpace: 'nowrap',
        ...tones[tone]
      }}
    >
      {children}
    </span>
  );
};
