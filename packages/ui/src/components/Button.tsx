import React from 'react';
import { Button as AntButton } from 'antd';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  /** Red destructive styling on secondary or ghost buttons as well as primary danger buttons. */
  danger?: boolean;
  /** Shows a spinner and prevents duplicate clicks during async execution. */
  loading?: boolean;
  /** 32 px on pages. `row` is 24 px, for controls inside a list row only. */
  size?: 'row' | 'md';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  danger = false,
  loading = false,
  size = 'md',
  style,
  disabled,
  children,
  type = 'button',
  onClick,
  ...rest
}) => {
  const antType =
    variant === 'primary' || variant === 'danger'
      ? 'primary'
      : variant === 'ghost'
        ? 'text'
        : 'default';

  return (
    <AntButton
      htmlType={type}
      type={antType}
      danger={variant === 'danger' || danger}
      loading={loading}
      size={size === 'row' ? 'small' : 'middle'}
      disabled={disabled}
      onClick={onClick}
      style={style}
      {...(rest as Record<string, unknown>)}
    >
      {children}
    </AntButton>
  );
};
