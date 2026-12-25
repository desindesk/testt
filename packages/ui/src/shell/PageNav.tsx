import React from 'react';
import { Breadcrumb } from 'antd';
import { Button } from '../components/Button';
import { ArrowLeft, ArrowUpIcon } from '../components/Icons';

export interface PageNavProps {
  /** Missing where the page has its own way back, as a Note has. */
  onBack?: () => void;
  /** Where Back leads when there is nothing before this page. */
  backTitle?: string;
  /** To the folder above. Shown only inside a folder. */
  onUp?: () => void;
  /** From the area to the open page. The last one is where the person is. */
  path: Array<{ label: string; onOpen?: () => void }>;
}

const MAC = /Mac/.test(typeof navigator === 'undefined' ? '' : navigator.platform);

/** The same first row on every page. Back goes to what was open before, Up to the folder above, and a name to that place. */
export const PageNav: React.FC<PageNavProps> = ({ onBack, backTitle, onUp, path }) => (
  <div className="cw-page-nav" data-testid="page-nav">
    {onBack ? <Button variant="ghost" data-testid="page-back" title={backTitle ?? `Back (${MAC ? 'Cmd+[' : 'Alt+Left'})`} onClick={onBack}><ArrowLeft size={14} /> Back</Button> : null}
    {onUp ? <Button variant="ghost" data-testid="page-up" aria-label="Up to the folder above" title={`Up (${MAC ? 'Cmd' : 'Alt'}+Up)`} onClick={onUp}><ArrowUpIcon size={14} /></Button> : null}
    <Breadcrumb aria-label="Where you are" items={path.map((step, index) => ({
      key: index,
      title: step.onOpen && index < path.length - 1
        ? <button type="button" className="cw-crumb" title={step.label} onClick={step.onOpen}>{step.label}</button>
        : <span className="cw-crumb" title={step.label} aria-current={index === path.length - 1 ? 'page' : undefined}>{step.label}</span>
    }))} />
  </div>
);
