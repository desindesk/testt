import React from 'react';
import { Input } from 'antd';
import { StatusTag } from './DesignSystemPrimitives';

export interface TextFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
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
      <Input
        id={inputId}
        required={required}
        aria-invalid={error ? true : undefined}
        status={error ? 'error' : undefined}
        style={style}
        {...(rest as Record<string, unknown>)}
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
  'data-testid'?: string;
}

export const StatusPill: React.FC<StatusPillProps> = ({
  tone = 'neutral',
  children,
  'data-testid': testId
}) => {
  const toneMap: Record<
    NonNullable<StatusPillProps['tone']>,
    'neutral' | 'selection' | 'warning' | 'error' | 'success'
  > = {
    neutral: 'neutral',
    accent: 'selection',
    warning: 'warning',
    danger: 'error',
    success: 'success'
  };
  return (
    <StatusTag tone={toneMap[tone]} data-testid={testId} title={typeof children === 'string' ? children : undefined}>
      {children}
    </StatusTag>
  );
};
