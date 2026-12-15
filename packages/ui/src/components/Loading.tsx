import React from 'react';
import { Button } from './Button';

export const LoadingSpinner: React.FC<{
  size?: number;
  label?: string;
}> = ({ size = 16, label = 'Loading' }) => (
  <span
    className="cw-spinner"
    role="status"
    aria-label={label}
    style={{ width: `${size}px`, height: `${size}px` }}
  />
);

export const LoadingProgressLine: React.FC<{
  label?: string;
}> = ({ label = 'Loading' }) => (
  <div className="cw-progress-line" role="progressbar" aria-label={label} aria-busy="true">
    <div className="cw-progress-line-bar" />
  </div>
);

export const LoadingSkeleton: React.FC<{
  width?: string | number;
  height?: string | number;
  borderRadius?: string | number;
}> = ({ width = '100%', height = 14, borderRadius = 'var(--cw-radius-sm)' }) => (
  <span
    aria-hidden="true"
    className="cw-skeleton"
    style={{
      width: typeof width === 'number' ? `${width}px` : width,
      height: typeof height === 'number' ? `${height}px` : height,
      borderRadius: typeof borderRadius === 'number' ? `${borderRadius}px` : borderRadius
    }}
  />
);

export interface BrandedBootstrapLoaderProps {
  stageText?: string;
  errorMessage?: string | null;
  onRetry?: () => void;
}

/**
 * Lightweight Creative Work OS branded startup surface for initial web/mobile bootstrap.
 * Shows truthful startup stage without artificial delay and offers a retry path on failure.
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
    <div className="cw-bootstrap-card">
      <div className="cw-bootstrap-brand">
        <span className="cw-bootstrap-mark" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="3" width="8" height="8" rx="2" fill="currentColor" opacity="0.95" />
            <rect x="13" y="3" width="8" height="8" rx="2" fill="currentColor" opacity="0.5" />
            <rect x="3" y="13" width="8" height="8" rx="2" fill="currentColor" opacity="0.5" />
            <rect x="13" y="13" width="8" height="8" rx="2" fill="currentColor" opacity="0.95" />
          </svg>
        </span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
          <strong style={{ fontSize: '18px', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--cw-text-primary)' }}>
            Creative Work OS
          </strong>
          <span style={{ fontSize: '12px', color: 'var(--cw-text-muted)' }}>
            Studio workspace
          </span>
        </div>
      </div>

      {errorMessage ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p role="alert" style={{ margin: 0, fontSize: '13px', color: 'var(--cw-status-danger-text)' }}>
            {errorMessage}
          </p>
          {onRetry ? (
            <div>
              <Button variant="primary" size="sm" onClick={onRetry}>
                Retry
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <LoadingProgressLine label={stageText} />
          <span data-testid="web-bootstrap-stage" style={{ fontSize: '13px', color: 'var(--cw-text-secondary)' }}>
            {stageText}
          </span>
        </div>
      )}
    </div>
  </div>
);
