import React from 'react';
import { Button } from '../components/Button';
import { ArrowUpIcon } from '../components/Icons';

export interface PageNavProps {
  /** To the folder above. */
  onUp?: () => void;
  /** The open folder. In Others, every folder from the top down to it. Empty where no folder is open. */
  trail: Array<{ label: string; onOpen?: () => void }>;
}

const MAC = /Mac/.test(typeof navigator === 'undefined' ? '' : navigator.platform);

/** Shown only inside a folder: the way up, and which folder this is. */
export const PageNav: React.FC<PageNavProps> = ({ onUp, trail }) => (onUp || trail.length ? (
  <nav className="cw-page-nav" data-testid="page-nav" aria-label="Open folder">
    {onUp ? <Button variant="ghost" data-testid="page-up" aria-label="Up to the folder above" title={`Up (${MAC ? 'Cmd' : 'Alt'}+Up)`} onClick={onUp}><ArrowUpIcon size={14} /> Up</Button> : null}
    {trail.map((step, index) => (
      <React.Fragment key={index}>
        {index ? <span aria-hidden="true">/</span> : null}
        {step.onOpen && index < trail.length - 1
          ? <button type="button" className="cw-crumb" title={step.label} onClick={step.onOpen}>{step.label}</button>
          : <span className="cw-crumb" title={step.label} aria-current="page">{step.label}</span>}
      </React.Fragment>
    ))}
  </nav>
) : null);
