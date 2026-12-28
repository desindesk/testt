import React, { useState } from 'react';
import { PinIcon, PinnedIcon } from './Icons';
import { Button, Tooltip } from 'antd';

export interface PinToggleProps {
  pinned: boolean;
  itemLabel: string;
  onToggle: () => void | Promise<void>;
  disabled?: boolean;
  size?: number;
  testId?: string;
  className?: string;
}

/**
 * The mark of something pinned; one click takes the Pin away. Pinning itself is in the menu of an item. Backed by official Ant Design
 * PushpinOutlined / PushpinFilled icons and Indigo selection / secondary tokens.
 */
export const PinToggle: React.FC<PinToggleProps> = ({
  pinned,
  itemLabel,
  onToggle,
  disabled = false,
  size = 16,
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
    <Tooltip title={pinned ? 'Remove this item from the sidebar' : 'Keep this item in the sidebar'}>
      <Button type="text" className={className ? `cw-pin-btn ${className}` : 'cw-pin-btn'} data-testid={testId} data-pinned={pinned ? 'true' : 'false'} aria-label={pinned ? `Unpin ${itemLabel}` : `Pin ${itemLabel}`} aria-pressed={pinned} disabled={disabled || busy} onClick={(e) => {
          e.stopPropagation();
          void runToggle();
        }} onDoubleClick={(e) => e.stopPropagation()} onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.stopPropagation();
          }
        }}>
        {pinned ? <PinnedIcon size={size} /> : <PinIcon size={size} />}
      </Button>
    </Tooltip>
  );
};
