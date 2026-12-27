import React from 'react';
import { Button } from './Button';

/** The bar for several chosen rows, the same for files and Tasks (UX-108, UX-121). It says how many, and Clear or Escape ends it. */
export const SelectionBar: React.FC<{ count: number; noun: string; onClear: () => void; children: React.ReactNode }> = ({ count, noun, onClear, children }) => (
  <div role="toolbar" aria-label={`Actions for ${count} ${noun}${count === 1 ? '' : 's'}`} className="cw-selection-bar" data-testid="selection-bar">
    <strong role="status">{count} selected</strong>
    {children}
    <Button variant="ghost" onClick={onClear}>Clear</Button>
  </div>
);
