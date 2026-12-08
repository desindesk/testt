import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  style,
  disabled,
  children,
  type = 'button',
  ...rest
}) => {
  const palette: Record<NonNullable<ButtonProps['variant']>, React.CSSProperties> = {
    primary: {
      background: 'var(--cw-accent-primary)',
      color: 'var(--cw-text-on-accent)',
      border: '1px solid var(--cw-accent-primary)'
    },
    secondary: {
      background: 'var(--cw-bg-surface)',
      color: 'var(--cw-text-primary)',
      border: '1px solid var(--cw-border-strong)'
    },
    ghost: {
      background: 'transparent',
      color: 'var(--cw-text-secondary)',
      border: '1px solid transparent'
    },
    danger: {
      background: 'var(--cw-status-danger-text)',
      color: '#ffffff',
      border: '1px solid var(--cw-status-danger-text)'
    }
  };

  return (
    <button
      type={type}
      disabled={disabled}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        padding: size === 'sm' ? '5px 10px' : '8px 14px',
        fontSize: size === 'sm' ? '12px' : '14px',
        fontWeight: 500,
        borderRadius: 'var(--cw-radius-md)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.55 : 1,
        fontFamily: 'inherit',
        lineHeight: 1.3,
        ...palette[variant],
        ...style
      }}
      {...rest}
    >
      {children}
    </button>
  );
};
