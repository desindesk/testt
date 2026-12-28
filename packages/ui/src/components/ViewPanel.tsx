import React, { useState } from 'react';
import { Radio, Select, Tag, Tooltip } from 'antd';
import { Button } from './Button';
import { ChevronDown } from './Icons';
import { anchorPanelEnd, anchorPanelStart } from './anchorPanel';
import { useMenuDismissal } from './useTemporaryOverlay';

/** One View button and panel for sorting, filtering and what is shown, in every module (UX-105). */
export const ViewPanel: React.FC<{ ariaLabel: string; label?: string; tooltip?: string; count?: number; align?: 'start' | 'end'; children: React.ReactNode | ((close: () => void) => React.ReactNode); testId?: string }> = ({ ariaLabel, label = 'View', tooltip = 'Change layout, sorting and visible information', count = 0, align = 'end', children, testId }) => {
  const [open, setOpen] = useState(false);
  const container = useMenuDismissal(open, () => setOpen(false));
  return (
    <div ref={container} style={{ position: 'relative' }}>
      <Tooltip title={open ? undefined : tooltip}>
        <Button variant="secondary" aria-haspopup="dialog" aria-expanded={open} data-testid={testId} onClick={() => setOpen(!open)}>{label}{count ? ` (${count})` : ''} <ChevronDown size={11} /></Button>
      </Tooltip>
      {open ? (
        <div ref={align === 'end' ? anchorPanelEnd : anchorPanelStart} role="dialog" aria-label={ariaLabel} className="cw-view-panel">
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>
      ) : null}
    </div>
  );
};

export const ViewHeading: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="cw-view-heading">{children}</div>;

export const ViewSelect: React.FC<{ label: string; value: string; onChange: (value: string) => void; options: ReadonlyArray<readonly [string, string]> }> = ({ label, value, onChange, options }) => (
  <label className="cw-field">
    <span>{label}</span>
    <Select aria-label={label} value={value} onChange={onChange} style={{ width: '100%' }} options={options.map(([id, text]) => ({ value: id, label: text }))} />
  </label>
);

/** One group of a View menu: a heading and choices of which one is on. */
export const ViewChoice = <T extends string>({ heading, value, options, onChange }: { heading: string; value: T; options: ReadonlyArray<{ id: T; label: React.ReactNode; testId?: string }>; onChange: (next: T) => void }) => (
  <div className="cw-view-group">
    <strong>{heading}</strong>
    <Radio.Group aria-label={heading} value={value} onChange={(event) => onChange(event.target.value as T)}>
      {options.map((option) => <Radio key={option.id} value={option.id} data-testid={option.testId}>{option.label}</Radio>)}
    </Radio.Group>
  </div>
);

/** The filters that are on, each with its own way off. Nothing shows when none are. */
export const FilterChips: React.FC<{ chips: Array<{ id: string; label: string; onRemove: () => void }>; onClear: () => void }> = ({ chips, onClear }) =>
  chips.length === 0 ? null : (
    <div role="group" aria-label="Active filters" className="cw-filter-chips">
      {chips.map((chip) => <Tag key={chip.id} closable={{ 'aria-label': `Remove filter ${chip.label}` }} onClose={(event) => { event.preventDefault(); chip.onRemove(); }}>{chip.label}</Tag>)}
      <Button variant="ghost" onClick={onClear}>Clear filters</Button>
    </div>
  );
