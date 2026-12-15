import React, { useState } from 'react';
import { PinIcon, PinnedIcon } from './Icons';

export interface PinToggleProps {
  pinned: boolean;
  itemLabel: string;
  onToggle: () => void | Promise<void>;
  disabled?: boolean;
  size?: number;
  visibility?: 'always' | 'reveal';
  testId?: string;
  className?: string;
}

/**
 * Windows Quick Access-style single-click Pin/Unpin button backed by official Ant Design
 * PushpinOutlined / PushpinFilled icons and Indigo selection / secondary tokens.
 */
export const PinToggle: React.FC<PinToggleProps> = ({
  pinned,
  itemLabel,
  onToggle,
  disabled = false,
  size = 16,
  visibility = 'reveal',
  testId,
  className
}) => {
  const [busy, setBusy] = useState(false);

  const runToggle = async () => {
    if (disabled || busy) return;
    setBusy(true);
    try {
      await onToggle();
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      className={className ? `cw-pin-btn ${className}` : 'cw-pin-btn'}
      data-testid={testId}
      data-pinned={pinned ? 'true' : 'false'}
      data-visibility={visibility}
      aria-label={pinned ? `Unpin ${itemLabel}` : `Pin ${itemLabel}`}
      aria-pressed={pinned}
      title={pinned ? 'Unpin' : 'Pin'}
      disabled={disabled || busy}
      onClick={(e) => {
        e.stopPropagation();
        void runToggle();
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.stopPropagation();
        }
      }}
    >
      {pinned ? <PinnedIcon size={size} /> : <PinIcon size={size} />}
    </button>
  );
};
