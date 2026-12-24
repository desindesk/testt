import React from 'react';
import { Alert, Card, Flex, Progress, Skeleton, Spin, Typography } from 'antd';
import { Button } from './Button';

/** Ant Design Spin, announced as a status. */
export const LoadingSpinner: React.FC<{
  size?: number;
  label?: string;
}> = ({ size = 16, label = 'Loading' }) => (
  <span role="status" aria-label={label} style={{ display: 'inline-flex', lineHeight: 0 }}>
    <Spin size={size <= 16 ? 'small' : size >= 32 ? 'large' : 'default'} />
  </span>
);

/** Ant Design Progress in its active state for work whose length is unknown. */
export const LoadingProgressLine: React.FC<{
  label?: string;
}> = ({ label = 'Loading' }) => (
  <div role="progressbar" aria-label={label} aria-busy="true">
    <Progress percent={100} status="active" showInfo={false} size="small" aria-hidden="true" />
  </div>
);

export const LoadingSkeleton: React.FC<{
  width?: string | number;
  height?: string | number;
  borderRadius?: string | number;
}> = ({ width = '100%', height = 14 }) => (
  <Skeleton.Node active aria-hidden="true" style={{ width, height }} />
);

export const LoadingRows: React.FC<{ label: string; columns?: number; rowHeight?: number }> = ({
  label, columns = 1, rowHeight = 32
}) => (
  <div role="status" aria-label={label} aria-busy="true" className="cw-loading-rows">
    {[0, 1, 2].map((row) => (
      <div key={row} aria-hidden="true"
        style={{ display: 'grid', gap: 'var(--cw-space-2)', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: columns }, (_, column) => (
          <Skeleton.Node key={column} active style={{ width: '100%', height: rowHeight }} />
        ))}
      </div>
    ))}
  </div>
);

export type ListLoadState = 'loading' | 'ready' | 'error' | 'offline';

/** Stands in for a list that has no records to show yet, so "still loading" never reads as "empty". */
export const ListStatus: React.FC<{
  state: Exclude<ListLoadState, 'ready'>;
  label: string;
  columns?: number;
  rowHeight?: number;
  onRetry?: () => void;
}> = ({ state, label, columns, rowHeight, onRetry }) =>
  state === 'loading' ? (
    <LoadingRows label={`Loading ${label}`} columns={columns} rowHeight={rowHeight} />
  ) : (
    <Alert
      className="cw-list-status"
      role={state === 'error' ? 'alert' : 'status'}
      type={state === 'error' ? 'error' : 'info'}
      showIcon
      title={
        state === 'error'
          ? `${label} could not be loaded. Check your connection and try again.`
          : `You are offline. ${label} will load when you reconnect.`
      }
      action={state === 'error' && onRetry ? <Button size="sm" onClick={onRetry}>Try again</Button> : undefined}
    />
  );

export interface BrandedBootstrapLoaderProps {
  stageText?: string;
  errorMessage?: string | null;
  onRetry?: () => void;
}

/**
 * Startup surface for web and mobile: an Ant Design Card that shows the real startup stage, with a retry
 * path on failure.
 */
export const BrandedBootstrapLoader: React.FC<BrandedBootstrapLoaderProps> = ({
  stageText = 'Loading workspace...',
  errorMessage = null,
  onRetry
}) => (
  <div
    className="cw-bootstrap-screen"
    data-testid="web-bootstrap-loader"
    role="status"
    aria-live="polite"
    aria-busy={!errorMessage}
  >
    <Card className="cw-bootstrap-card">
      <Flex vertical gap="middle">
        <Flex vertical gap={2}>
          <Typography.Title level={4} style={{ margin: 0 }}>
            Creative Work OS
          </Typography.Title>
          <Typography.Text type="secondary">Studio workspace</Typography.Text>
        </Flex>
        {errorMessage ? (
          <Flex vertical gap="small" align="flex-start">
            <Typography.Text type="danger" role="alert">
              {errorMessage}
            </Typography.Text>
            {onRetry ? (
              <Button variant="primary" size="sm" onClick={onRetry}>
                Retry
              </Button>
            ) : null}
          </Flex>
        ) : (
          <Flex vertical gap="small">
            <LoadingProgressLine label={stageText} />
            <Typography.Text type="secondary" data-testid="web-bootstrap-stage">
              {stageText}
            </Typography.Text>
          </Flex>
        )}
      </Flex>
    </Card>
  </div>
);
