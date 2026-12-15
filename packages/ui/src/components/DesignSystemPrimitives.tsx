import React from 'react';
import {
  Alert,
  Card,
  Empty,
  Flex,
  Spin,
  Statistic,
  Tag,
  type AlertProps,
  type CardProps,
  type TagProps,
} from 'antd';
import {
  BellOutlined,
  CheckCircleOutlined,
  CheckOutlined,
  CloseCircleOutlined,
  InfoCircleOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { Sparkle } from './Icons.js';

export type SemanticTone =
  | 'neutral'
  | 'selection'
  | 'information'
  | 'success'
  | 'advisory'
  | 'warning'
  | 'error'
  | 'innovation';

const TONE_ICONS: Record<SemanticTone, React.ReactNode> = {
  innovation: <Sparkle size={16} />,
  selection: <CheckOutlined />,
  information: <InfoCircleOutlined />,
  success: <CheckCircleOutlined />,
  advisory: <BellOutlined />,
  warning: <WarningOutlined />,
  error: <CloseCircleOutlined />,
  neutral: <InfoCircleOutlined />,
};

function toneCssVars(tone: SemanticTone): React.CSSProperties {
  switch (tone) {
    case 'innovation':
      return {
        '--cw-tone-fg': 'var(--cw-ai, #7650A8)',
        '--cw-tone-bg': 'var(--cw-ai-bg, #F3EDFF)',
        '--cw-tone-border': 'var(--cw-ai-border, #E7D5FF)',
        '--cw-tone-accent': 'var(--cw-ai-expressive, #A184E3)',
      } as React.CSSProperties;
    case 'selection':
      return {
        '--cw-tone-fg': 'var(--cw-selection, #5046C8)',
        '--cw-tone-bg': 'var(--cw-selection-bg, #F3F2FC)',
        '--cw-tone-border': 'var(--cw-selection-border, #DCD8FF)',
        '--cw-tone-accent': 'var(--cw-selection-accent, #7971E4)',
      } as React.CSSProperties;
    case 'information':
      return {
        '--cw-tone-fg': 'var(--cw-link, #2458AE)',
        '--cw-tone-bg': 'var(--cw-link-bg, #EDF5FF)',
        '--cw-tone-border': 'var(--cw-link-border, #CCE4FF)',
        '--cw-tone-accent': 'var(--cw-link-accent, #4385DE)',
      } as React.CSSProperties;
    case 'success':
      return {
        '--cw-tone-fg': 'var(--cw-success, #226C53)',
        '--cw-tone-bg': 'var(--cw-success-bg, #EDF8F2)',
        '--cw-tone-border': 'var(--cw-success-border, #BCEBD5)',
        '--cw-tone-accent': 'var(--cw-success-accent, #39A982)',
      } as React.CSSProperties;
    case 'advisory':
      return {
        '--cw-tone-fg': 'var(--cw-advisory-fg, #795300)',
        '--cw-tone-bg': 'var(--cw-advisory-bg, #FFF5D9)',
        '--cw-tone-border': 'var(--cw-advisory-border, #FFE48A)',
        '--cw-tone-accent': 'var(--cw-advisory-accent, #FFD66E)',
      } as React.CSSProperties;
    case 'warning':
      return {
        '--cw-tone-fg': 'var(--cw-warning, #9B4C19)',
        '--cw-tone-bg': 'var(--cw-warning-bg, #FFF1E7)',
        '--cw-tone-border': 'var(--cw-warning-border-light, #FFDEC0)',
        '--cw-tone-accent': 'var(--cw-warning-accent, #EF965A)',
      } as React.CSSProperties;
    case 'error':
      return {
        '--cw-tone-fg': 'var(--cw-danger, #A92E43)',
        '--cw-tone-bg': 'var(--cw-danger-bg, #FDECF0)',
        '--cw-tone-border': 'var(--cw-danger-border, #FFC9D0)',
        '--cw-tone-accent': 'var(--cw-danger-accent, #D95567)',
      } as React.CSSProperties;
    case 'neutral':
    default:
      return {
        '--cw-tone-fg': 'var(--cw-text-strong, #424956)',
        '--cw-tone-bg': 'var(--cw-surface-daylight, #FAFAFC)',
        '--cw-tone-border': 'var(--cw-border-divider, #E5E7EC)',
        '--cw-tone-accent': 'var(--cw-border-control, #858D9B)',
      } as React.CSSProperties;
  }
}

export interface SemanticBannerProps extends Omit<AlertProps, 'type' | 'message'> {
  tone?: SemanticTone;
  title?: React.ReactNode;
  children?: React.ReactNode;
  announce?: boolean;
}

/**
 * Approved Equilibrium Enhanced v1.0 notice banner with a luminous tint, light border and icon.
 * No coloured edge line (AGENTS.md, Adaptive interaction refinement).
 */
export const SemanticBanner: React.FC<SemanticBannerProps> = ({
  tone = 'information',
  title,
  children,
  action,
  announce = false,
  className = '',
  style,
  ...rest
}) => {
  const alertType: AlertProps['type'] =
    tone === 'success' || tone === 'warning' || tone === 'error' ? tone : 'info';

  return (
    <Alert
      {...rest}
      type={alertType}
      title={title}
      description={children}
      showIcon
      icon={TONE_ICONS[tone] ?? <InfoCircleOutlined />}
      action={action}
      className={`cw-semantic-banner cw-semantic-banner--${tone} ${className}`.trim()}
      data-tone={tone}
      style={{ ...toneCssVars(tone), ...style }}
      {...(announce ? { role: tone === 'error' ? 'alert' : 'status' } : {})}
    />
  );
};

export interface StatusTagProps extends Omit<TagProps, 'color'> {
  tone?: SemanticTone;
  children: React.ReactNode;
  'data-testid'?: string;
}

/**
 * Approved Equilibrium Enhanced v1.0 status tag with Micro Dot and semantic surface tint.
 */
export const StatusTag: React.FC<StatusTagProps> = ({
  tone = 'neutral',
  children,
  className = '',
  style,
  ...rest
}) => (
  <Tag
    {...rest}
    className={`cw-status-tag cw-status-tag--${tone} ${className}`.trim()}
    data-tone={tone}
    style={{ ...toneCssVars(tone), ...style }}
  >
    <span className="cw-status-dot" aria-hidden="true" />
    <span>{children}</span>
  </Tag>
);

export const EmptyState: React.FC<{
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
}> = ({ title = 'Nothing here yet', description, action }) => (
  <Empty
    className="cw-empty-state"
    description={
      <Flex vertical gap={4} align="center">
        {title ? <strong style={{ color: 'var(--cw-text-primary)' }}>{title}</strong> : null}
        {description ? <span style={{ color: 'var(--cw-text-secondary)' }}>{description}</span> : null}
      </Flex>
    }
  >
    {action}
  </Empty>
);

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading…' }) => (
  <Flex
    vertical
    align="center"
    gap="small"
    role="status"
    aria-live="polite"
    className="cw-empty-state"
  >
    <Spin />
    <span style={{ color: 'var(--cw-text-secondary)', fontSize: '13px' }}>{label}</span>
  </Flex>
);

export const MetricCard: React.FC<
  CardProps & { tone?: SemanticTone; label: React.ReactNode; value: string | number; detail?: React.ReactNode }
> = ({ tone = 'neutral', label, value, detail, className = '', style, ...props }) => (
  <Card
    size="small"
    {...props}
    className={`cw-metric-card ${className}`.trim()}
    style={{ ...toneCssVars(tone), ...style }}
  >
    <Statistic title={label} value={value} />
    {detail ? <div style={{ color: 'var(--cw-text-secondary)', fontSize: '12px', marginTop: 4 }}>{detail}</div> : null}
  </Card>
);
