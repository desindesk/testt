import React, { useLayoutEffect, useState } from 'react';
import { Button as AntButton, Checkbox, Input, Progress } from 'antd';
import { fileTypeOf } from '@cwos/domain';
import { Button } from '../components/Button';
import {
  ArrowUpIcon, CollapseAllIcon, ArrowDownIcon, DetailsViewIcon, ExpandAllIcon, FileIcon, FolderFilled, ImageFileIcon, PdfFileIcon, SearchIcon, SheetFileIcon, SlidesFileIcon, TextFileIcon, TilesViewIcon, WordFileIcon, ChevronUp, ChevronDown
} from '../components/Icons';
import { PopoverMenu } from '../components/Overlays';
import { SegmentedControl } from '../components/SegmentedControl';

/** Shared by Projects and Work Space, so folders, files and Projects look and act the same in both. */
/** The rows are as wide as their columns, whatever their text, so every column stays in line. */
export const listWidth = (widths: number[]) => `${widths.reduce((sum, width) => sum + width, 80)}px`;
export type ViewMode = 'details' | 'tiles';
export type SortDirection = 'asc' | 'desc';
export interface ExplorerColumn<T extends string = string> { id: T; label: string; width: number; sort?: string; hint?: string }

export const ViewSwitch: React.FC<{ value: ViewMode; onChange: (next: ViewMode) => void }> = ({ value, onChange }) => (
  <SegmentedControl mode="group" ariaLabel="Show as" testId="view-switch" value={value} onChange={onChange} options={[
    { id: 'details', testId: 'view-details', label: <span className="cw-view-option"><DetailsViewIcon size={14} /> Details</span> },
    { id: 'tiles', testId: 'view-tiles', label: <span className="cw-view-option"><TilesViewIcon size={14} /> Tiles</span> }
  ]} />
);

export const FindField: React.FC<{ label: string; value: string; onChange: (next: string) => void; testId?: string }> = ({ label, value, onChange, testId }) => (
  <Input allowClear type="search" className="cw-find" prefix={<SearchIcon size={14} />} aria-label={label} placeholder={label} data-testid={testId} value={value} onChange={(event) => onChange(event.target.value)}
    onKeyDown={(event) => { if (event.key === 'Escape' && value) { event.stopPropagation(); onChange(''); } }} />
);

/** Choosing the same field again turns the order round. */
export const SortMenu: React.FC<{ fields: ReadonlyArray<readonly [string, string]>; by: string; direction: SortDirection; onChange: (by: string, direction: SortDirection) => void; testId?: string }> = ({ fields, by, direction, onChange, testId }) => (
  <PopoverMenu triggerLabel={`Sort: ${fields.find(([id]) => id === by)?.[1] ?? 'Name'}`} align="start" triggerVariant="secondary" menuWidth={200} triggerTestId={testId} ariaLabel="Sort by" items={[
    ...fields.map(([id, label]) => ({ id, label, current: id === by, icon: id === by ? (direction === 'asc' ? <ArrowUpIcon size={12} /> : <ArrowDownIcon size={12} />) : <span />, onSelect: () => onChange(id, id === by && direction === 'asc' ? 'desc' : 'asc') }))
  ]} />
);

export const FoldButtons: React.FC<{ onExpand: () => void; onCollapse: () => void; expanded: boolean; collapsed: boolean }> = ({ onExpand, onCollapse, expanded, collapsed }) => (
  <>
    <Button aria-label="Expand all" title="Expand all" data-testid="expand-all" disabled={expanded} onClick={onExpand}><ExpandAllIcon size={14} /></Button>
    <Button aria-label="Collapse all" title="Collapse all" data-testid="collapse-all" disabled={collapsed} onClick={onCollapse}><CollapseAllIcon size={14} /></Button>
  </>
);

/** Which columns show and in what order. The same moves work with a mouse, a finger and the keyboard. */
export const ColumnChoices = <T extends string>({ columns, hidden, onOrder, onHidden }: { columns: Array<ExplorerColumn<T>>; hidden: T[]; onOrder?: (order: T[]) => void; onHidden: (hidden: T[]) => void }) => {
  const move = (index: number, by: -1 | 1) => {
    const order = columns.map((column) => column.id);
    [order[index], order[index + by]] = [order[index + by]!, order[index]!];
    onOrder!(order);
  };
  return (
    <ul className="cw-column-choices" aria-label="Columns">
      {columns.map((column, index) => (
        <li key={column.id}>
          <Checkbox checked={!hidden.includes(column.id)} onChange={(event) => onHidden(event.target.checked ? hidden.filter((id) => id !== column.id) : [...hidden, column.id])}>{column.label}</Checkbox>
          {onOrder ? (
            <span>
              <Button size="row" variant="ghost" aria-label={`Move ${column.label} column left`} title="Move left" disabled={index === 0} onClick={() => move(index, -1)}><ChevronUp size={11} /></Button>
              <Button size="row" variant="ghost" aria-label={`Move ${column.label} column right`} title="Move right" disabled={index === columns.length - 1} onClick={() => move(index, 1)}><ChevronDown size={11} /></Button>
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
};

/** The one header of a list. A label sorts, and the line at its end changes the width. */
export const ColumnHeads: React.FC<{
  columns: ExplorerColumn[];
  template: string;
  sortBy: string;
  direction: SortDirection;
  onSort: (by: string, direction: SortDirection) => void;
  /** `done` is false while the line is being dragged. */
  onWidth: (id: string, width: number, done: boolean) => void;
  testId?: string;
}> = ({ columns, template, sortBy, direction, onSort, onWidth, testId }) => {
  const clamp = (width: number) => Math.max(64, Math.min(600, Math.round(width)));
  return (
    <div role="row" className="cw-ws-row cw-ws-head" data-testid={testId} style={{ gridTemplateColumns: template }}>
      {columns.map((column) => {
        const sorted = column.sort === sortBy;
        return (
          <div key={column.id} role="columnheader" data-col={column.id} data-testid={`ws-colheader-${column.id}`} aria-sort={column.sort ? (sorted ? (direction === 'asc' ? 'ascending' : 'descending') : 'none') : undefined}>
            {column.sort ? (
              <button type="button" className="cw-column-sort" title={column.hint ?? `Sort by ${column.label}`} onClick={() => onSort(column.sort!, sorted && direction === 'asc' ? 'desc' : 'asc')}>
                <span>{column.label}</span>{sorted ? (direction === 'asc' ? <ArrowUpIcon size={11} /> : <ArrowDownIcon size={11} />) : null}
              </button>
            ) : <span title={column.hint}>{column.label}</span>}
            <span className="cw-column-edge" role="separator" aria-orientation="vertical" aria-label={`${column.label} column width`} aria-valuemin={64} aria-valuemax={600} aria-valuenow={column.width} tabIndex={0} title="Drag to change the width"
              onKeyDown={(event) => {
                const by = event.key === 'ArrowLeft' ? -16 : event.key === 'ArrowRight' ? 16 : 0;
                if (!by) return;
                event.preventDefault();
                onWidth(column.id, clamp(column.width + by), true);
              }}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.preventDefault();
                const edge = event.currentTarget;
                const [from, first] = [event.clientX, edge.parentElement!.getBoundingClientRect().width];
                let width = clamp(first);
                edge.setPointerCapture(event.pointerId);
                const drag = (e: PointerEvent) => { width = clamp(first + e.clientX - from); onWidth(column.id, width, false); };
                const stop = () => {
                  edge.removeEventListener('pointermove', drag); edge.removeEventListener('pointerup', stop); edge.removeEventListener('pointercancel', stop);
                  onWidth(column.id, width, true);
                };
                edge.addEventListener('pointermove', drag); edge.addEventListener('pointerup', stop); edge.addEventListener('pointercancel', stop);
              }} />
          </div>
        );
      })}
      <div role="columnheader"><span className="cw-sr-only">Actions</span></div>
    </div>
  );
};

const TYPES: Array<[RegExp, typeof FileIcon]> = [
  [/^PDF$/, PdfFileIcon], [/^(PNG|JPE?G|TIFF?|WEBP|BMP|GIF|EXR|HEIC|PSD|PSB)$/, ImageFileIcon], [/^(XLSX?|CSV)$/, SheetFileIcon],
  [/^DOCX?$/, WordFileIcon], [/^PPTX?$/, SlidesFileIcon], [/^(TXT|MD|RTF)$/, TextFileIcon]
];
export const FileTypeIcon: React.FC<{ name: string; size?: number }> = ({ name, size = 16 }) => {
  const Icon = TYPES.find(([test]) => test.test(fileTypeOf(name)))?.[1] ?? FileIcon;
  return <span className="cw-file-icon" data-type={fileTypeOf(name)}><Icon size={size} /></span>;
};
export const FolderMark: React.FC<{ size?: number }> = ({ size = 17 }) => <span className="cw-folder-icon"><FolderFilled size={size} /></span>;

const STEP: Record<string, number> = { 'Not Started': 0, 'In Progress': 1, 'Nearly Complete': 2, Complete: 3 };
/** The four Progress values are steps, not a percentage, so the mark shows steps and the word says which. */
export const ProgressMark: React.FC<{ value: string | null }> = ({ value }) => (value ? (
  <span className="cw-progress">
    <span aria-hidden="true"><Progress steps={3} size={{ width: 10, height: 5 } as never} percent={((STEP[value] ?? 0) / 3) * 100} showInfo={false} strokeColor={value === 'Complete' ? 'var(--cw-status-success-text)' : 'var(--cw-selection)'} /></span>
    <span>{value}</span>
  </span>
) : null);

/** A real count: finished files of all files. */
export const CountProgress: React.FC<{ done: number; total: number }> = ({ done, total }) => {
  const percent = total ? Math.floor((done / total) * 100) : 0;
  return total ? (
    <span className="cw-progress" title={`${done} of ${total} files are Complete`}>
      <span aria-hidden="true" className="cw-progress-bar"><Progress percent={percent} size="small" showInfo={false} strokeColor={done === total ? 'var(--cw-status-success-text)' : 'var(--cw-selection)'} /></span>
      <span>{percent}%<span className="cw-sr-only">, {done} of {total} files are Complete</span></span>
    </span>
  ) : <span className="cw-quiet">No files</span>;
};

/** Tiles in rows that fit the space. It says how many fit, so a long folder can draw only what is near. */
export function useTileColumns(minimum = 280, gap = 12) {
  // State and not a ref, because the tiles come and go while the page stays.
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [columns, setColumns] = useState(3);
  useLayoutEffect(() => {
    if (!box) return;
    const measure = () => setColumns(Math.max(1, Math.floor((box.clientWidth + gap) / (minimum + gap))));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, [box, minimum, gap]);
  return { ref: setBox, columns };
}

export interface ExplorerTileProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title' | 'id'> {
  id: string;
  kind: 'folder' | 'file' | 'project';
  name: string;
  icon: React.ReactNode;
  marks?: React.ReactNode;
  tools?: React.ReactNode;
  /** The second line of a folder, or where a found item is. */
  note?: React.ReactNode;
  description?: React.ReactNode;
  stage?: React.ReactNode;
  progress?: React.ReactNode;
  selected?: boolean;
  faded?: boolean;
  testId?: string;
}

export const ExplorerTile: React.FC<ExplorerTileProps> = ({ id, kind, name, icon, marks, tools, note, description, stage, progress, selected, faded, testId, ...rest }) => (
  <div role="row" className="cw-pinnable-row cw-tile" data-kind={kind} data-row={id} data-hidden-item={faded || undefined} aria-selected={selected} data-testid={testId} {...rest}>
    <div role="gridcell" className="cw-tile-cell">
      <div className="cw-tile-top">
        {icon}
        <div className="cw-tile-title"><strong title={name}>{name}</strong>{note ? <span className="cw-quiet">{note}</span> : null}</div>
        {marks}
        {tools}
      </div>
      {kind === 'folder' ? null : <><div className="cw-tile-text">{typeof description === 'string' ? <span>{description}</span> : description}</div><div className="cw-tile-foot">{stage}{progress}</div></>}
    </div>
  </div>
);

export const OpenButton: React.FC<{ name: string; onOpen: () => void; testId?: string }> = ({ name, onOpen, testId }) => (
  <AntButton type="text" size="small" className="cw-open-row" aria-label={`Open ${name}`} data-testid={testId} onClick={(event) => { event.stopPropagation(); onOpen(); }} onDoubleClick={(event) => event.stopPropagation()}>Open</AntButton>
);
