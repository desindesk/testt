import React from 'react';
import { Button } from '../components/Button';
import { ArrowLeft, ArrowRight, ArrowUpIcon } from '../components/Icons';

export interface PageNavProps {
  /** Missing where the page has its own way back, as a Note has. */
  onBack?: () => void;
  /** Forward in browser history, paired beside Back. */
  onForward?: () => void;
  /** Where Back leads when there is nothing before this page. */
  backTitle?: string;
  /** To the folder above. Shown only inside a folder. */
  onUp?: () => void;
  /** Kept for caller compatibility; breadcrumbs are hidden globally. */
  path: Array<{ label: string; onOpen?: () => void }>;
}

const MAC = /Mac/.test(typeof navigator === 'undefined' ? '' : navigator.platform);

/** The same first row on every page: clean Back/Forward icons and Up to the folder above. */
export const PageNav: React.FC<PageNavProps> = ({ onBack, onForward, backTitle, onUp }) => (
  <div className="cw-page-nav" data-testid="page-nav">
    {(onBack || onForward) ? (
      <div className="cw-page-nav-arrows">
        {onBack ? (
          <Button variant="ghost" className="cw-page-nav-icon-btn" data-testid="page-back" aria-label="Back" title={backTitle ?? `Back (${MAC ? 'Cmd+[' : 'Alt+Left'})`} onClick={onBack}>
            <ArrowLeft size={15} />
          </Button>
        ) : null}
        {onForward ? (
          <Button variant="ghost" className="cw-page-nav-icon-btn" data-testid="page-forward" aria-label="Forward" title={`Forward (${MAC ? 'Cmd+]' : 'Alt+Right'})`} onClick={onForward}>
            <ArrowRight size={15} />
          </Button>
        ) : null}
      </div>
    ) : null}
    {onUp ? <Button variant="ghost" className="cw-page-nav-icon-btn" data-testid="page-up" aria-label="Up to the folder above" title={`Up (${MAC ? 'Cmd' : 'Alt'}+Up)`} onClick={onUp}><ArrowUpIcon size={14} /></Button> : null}
  </div>
);
