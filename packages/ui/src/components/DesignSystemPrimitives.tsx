import React from 'react';
import { Alert, Card, Flex, Spin, Statistic, Tag, Typography, type AlertProps, type CardProps, type TagProps } from 'antd';

/**
 * Meaning of a message or status. Each maps onto Ant Design's own semantic types; there is no custom palette.
 * `innovation`, `selection`, `information` and `neutral` read as information; `advisory` reads as a warning.
 */
export type SemanticTone =
  | 'neutral'
  | 'selection'
  | 'information'
  | 'success'
  | 'advisory'
  | 'warning'
  | 'error'
  | 'innovation';

const ALERT_TYPE: Record<SemanticTone, NonNullable<AlertProps['type']>> = {
  neutral: 'info',
  selection: 'info',
  information: 'info',
  innovation: 'info',
  success: 'success',
  advisory: 'warning',
  warning: 'warning',
  error: 'error'
};

/** Official Tag colours: status presets, with `processing` for selection and AI states. */
const TAG_COLOR: Record<SemanticTone, NonNullable<TagProps['color']>> = {
  neutral: 'default',
  selection: 'processing',
  information: 'processing',
  innovation: 'processing',
  success: 'success',
  advisory: 'warning',
  warning: 'warning',
  error: 'error'
};

export interface SemanticBannerProps extends Omit<AlertProps, 'type' | 'message'> {
  tone?: SemanticTone;
  title?: React.ReactNode;
  children?: React.ReactNode;
  /** Announces the banner to screen readers (as an alert for errors, as a status otherwise). */
  announce?: boolean;
}

/** An Ant Design Alert with its official icon for the tone. */
export const SemanticBanner: React.FC<SemanticBannerProps> = ({ tone = 'information', title, children, announce = false, ...rest }) => (
  <Alert
    {...rest}
    type={ALERT_TYPE[tone]}
    title={title}
    description={children}
    showIcon
    data-tone={tone}
    {...(announce ? { role: tone === 'error' ? 'alert' : 'status' } : {})}
  />
);

export interface StatusTagProps extends Omit<TagProps, 'color'> {
  tone?: SemanticTone;
  children: React.ReactNode;
  'data-testid'?: string;
}

/** The text shade of each tone. The lighter accent shade does not reach WCAG AA contrast on its own tint. */
const TAG_TEXT: Partial<Record<SemanticTone, string>> = {
  success: 'var(--cw-success-text)',
  advisory: 'var(--cw-warning-text)',
  warning: 'var(--cw-warning-text)',
  error: 'var(--cw-danger-text)'
};

/** An Ant Design Tag in the official status colour for the tone. */
export const StatusTag: React.FC<StatusTagProps> = ({ tone = 'neutral', children, style, ...rest }) => (
  <Tag
    {...rest}
    color={TAG_COLOR[tone]}
    data-tone={tone}
    style={{ color: TAG_TEXT[tone] ?? (TAG_COLOR[tone] === 'processing' ? 'var(--cw-selection-text)' : undefined), ...style }}
  >
    {children}
  </Tag>
);

/** What belongs here and the next step, in words. No picture, so a small list stays small. */
export const EmptyState: React.FC<{
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
}> = ({ title = 'Nothing here yet', description, action }) => (
  <Flex vertical gap={8} align="center" className="cw-empty-state">
    {title ? <Typography.Text strong>{title}</Typography.Text> : null}
    {description ? <Typography.Text type="secondary">{description}</Typography.Text> : null}
    {action}
  </Flex>
);

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading…' }) => (
  <Flex vertical align="center" gap="small" role="status" aria-live="polite">
    <Spin />
    <Typography.Text type="secondary">{label}</Typography.Text>
  </Flex>
);

export const MetricCard: React.FC<
  CardProps & { tone?: SemanticTone; label: React.ReactNode; value: string | number; detail?: React.ReactNode }
> = ({ tone: _tone, label, value, detail, ...props }) => (
  <Card size="small" {...props}>
    <Statistic title={label} value={value} />
    {detail ? <Typography.Text type="secondary">{detail}</Typography.Text> : null}
  </Card>
);
