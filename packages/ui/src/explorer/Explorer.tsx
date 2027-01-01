import React, { useLayoutEffect, useState } from 'react';
import { Button as AntButton, Checkbox, Progress } from 'antd';
import { fileTypeOf } from '@cwos/domain';
import { Button } from '../components/Button';
import {
  ArrowUpIcon, CollapseAllIcon, ArrowDownIcon, DetailsViewIcon, ExpandAllIcon, FileIcon, FolderFilled, ImageFileIcon, PdfFileIcon, RestoreRecordIcon, SheetFileIcon, SlidesFileIcon, TextFileIcon, TilesViewIcon, WordFileIcon
} from '../components/Icons';
import { ContextMenu } from '../components/Overlays';
import { ViewChoice } from '../components/ViewPanel';
import { useItemDrag } from '../components/useItemDrag';

/** Shared by Projects and Work Space, so folders, files and Projects look and act the same in both. */
/** The rows are as wide as their columns, whatever their text, so every column stays in line. */
export const listWidth = (widths: number[]) => `${widths.reduce((sum, width) => sum + width, 56)}px`;
export type ViewMode = 'details' | 'tiles';
export type SortDirection = 'asc' | 'desc';
export interface ExplorerColumn<T extends string = string> { id: T; label: string; width: number; sort?: string; hint?: string }

/** The first group of every View menu, the same in Projects, Workspace and Project Work Space. */
export const LayoutChoice: React.FC<{ value: ViewMode; onChange: (next: ViewMode) => void }> = ({ value, onChange }) => (
  <ViewChoice heading="Layout" value={value} onChange={onChange} options={[
    { id: 'details', testId: 'view-details', label: <span className="cw-view-option"><DetailsViewIcon size={14} /> List</span> },
    { id: 'tiles', testId: 'view-tiles', label: <span className="cw-view-option"><TilesViewIcon size={14} /> Gallery</span> }
  ]} />
);

export const FoldChoice: React.FC<{ heading?: string; onExpand: () => void; onCollapse: () => void; expanded: boolean; collapsed: boolean }> = ({ heading = 'Folders', onExpand, onCollapse, expanded, collapsed }) => (
  <div className="cw-view-group" data-columns>
    <strong>{heading}</strong>
    <Button variant="ghost" data-testid="expand-all" disabled={expanded} title={`Expand all ${heading}`} onClick={onExpand}><ExpandAllIcon size={14} /> Expand All</Button>
    <Button variant="ghost" data-testid="collapse-all" disabled={collapsed} title={`Collapse all ${heading}`} onClick={onCollapse}><CollapseAllIcon size={14} /> Collapse All</Button>
  </div>
);

/** What each row and tile shows. A click counts at once. */
export const ShowChoice = <T extends string>({ heading, options, shown, onToggle }: { heading: string; options: ReadonlyArray<readonly [T, string]>; shown: (id: T) => boolean; onToggle: (id: T, on: boolean) => void }) => (
  <div className="cw-view-group" data-columns role="group" aria-label={heading}>
    <strong>{heading}</strong>
    {options.map(([id, label]) => <Checkbox key={id} data-testid={`show-${id}`} checked={shown(id)} onChange={(event) => onToggle(id, event.target.checked)}>{label}</Checkbox>)}
  </div>
);

/** The one header of a list. A label sorts, and the line at its end changes the width. */
export const ColumnHeads: React.FC<{
  columns: ExplorerColumn[];
  template: string;
  sortBy: string;
  direction: SortDirection;
  onSort: (by: string, direction: SortDirection) => void;
  /** `done` is false while the line is being dragged. Without it the widths are fixed. */
  onWidth?: (id: string, width: number, done: boolean) => void;
  /** Double-clicking a column divider resets that column to its responsive auto-fit width. */
  onAutoFit?: (id: string) => void;
  /** Puts a column at another place after the name, which always stays first. By dragging its label, or Alt and an arrow key. */
  onMove?: (id: string, to: number) => void;
  /** Right-clicking the column header offers "Restore Default Columns" (widths, order, visibility only). */
  onRestoreDefaultColumns?: () => void;
  testId?: string;
}> = ({ columns, template, sortBy, direction, onSort, onWidth, onAutoFit, onMove, onRestoreDefaultColumns, testId }) => {
  const drag = useItemDrag<string>();
  const [headerMenu, setHeaderMenu] = useState<{ x: number; y: number } | null>(null);
  const clamp = (width: number) => Math.max(64, Math.min(600, Math.round(width)));
  return (
    <>
    <div
      role="row"
      className="cw-ws-row cw-ws-head"
      data-testid={testId}
      style={{ gridTemplateColumns: template }}
      onContextMenu={onRestoreDefaultColumns ? (event) => {
        event.preventDefault();
        setHeaderMenu({ x: event.clientX, y: event.clientY });
      } : undefined}
    >
      {columns.map((column, index) => {
        const sorted = column.sort === sortBy;
        const movable = Boolean(onMove) && index > 0;
        const grip = movable ? {
          ...drag.source(true, () => [column.id]), 'aria-keyshortcuts': 'Alt+ArrowLeft Alt+ArrowRight',
          onKeyDown: (event: React.KeyboardEvent) => {
            const to = index - 1 + (event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0);
            if (!event.altKey || to === index - 1 || to < 0 || to > columns.length - 2) return;
            event.preventDefault();
            onMove!(column.id, to);
          }
        } : {};
        const hint = `${column.hint ?? (column.sort ? `Sort by ${column.label}` : column.label)}${movable ? '. Drag to move this column' : ''}`;
        return (
          <div key={column.id} {...(movable ? drag.target(column.id, ([held]) => (held && held !== column.id ? 'move' : null), ([held]) => onMove!(held!, index - 1)) : {})} role="columnheader" data-col={column.id} data-testid={`ws-colheader-${column.id}`} aria-sort={column.sort ? (sorted ? (direction === 'asc' ? 'ascending' : 'descending') : 'none') : undefined}>
            {column.sort ? (
              <button type="button" className="cw-column-sort" title={hint} {...grip} onClick={() => onSort(column.sort!, sorted && direction === 'asc' ? 'desc' : 'asc')}>
                <span>{column.label}</span>{sorted ? (direction === 'asc' ? <ArrowUpIcon size={11} /> : <ArrowDownIcon size={11} />) : null}
              </button>
            ) : <span title={movable ? hint : column.hint} tabIndex={movable ? 0 : undefined} {...grip}>{column.label}</span>}
            {onWidth ? <span className="cw-column-edge" role="separator" aria-orientation="vertical" aria-label={`${column.label} column width`} aria-valuemin={64} aria-valuemax={600} aria-valuenow={column.width} tabIndex={0} title={onAutoFit ? 'Drag to resize. Double-click to auto-fit' : 'Drag to change the width'}
              onDoubleClick={onAutoFit ? (event) => { event.preventDefault(); event.stopPropagation(); onAutoFit(column.id); } : undefined}
              onKeyDown={(event) => {
                const by = event.key === 'ArrowLeft' ? -16 : event.key === 'ArrowRight' ? 16 : 0;
                if (!by) return;
                event.preventDefault();
                // From the width on screen, which can be more than the saved one while there is free space.
                onWidth(column.id, clamp((event.currentTarget.parentElement!.getBoundingClientRect().width || column.width) + by), true);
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
              }} /> : null}
          </div>
        );
      })}
      <div role="columnheader"><span className="cw-sr-only">Actions</span></div>
    </div>
    {onRestoreDefaultColumns ? (
      <ContextMenu
        open={Boolean(headerMenu)}
        x={headerMenu?.x ?? 0}
        y={headerMenu?.y ?? 0}
        ariaLabel="Column header options"
        onClose={() => setHeaderMenu(null)}
        items={[{
          id: 'restore-default-columns',
          label: 'Restore Default Columns',
          icon: <RestoreRecordIcon size={15} />,
          onSelect: () => {
            setHeaderMenu(null);
            onRestoreDefaultColumns();
          }
        }]}
      />
    ) : null}
    </>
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

/** Tiles in rows that fit the space. It says how many fit, so a long folder can draw only what is near. */
export function useTileColumns(minimum = 260, gap = 6) {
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

/** Every tile is this high, as in the Tiles view of Windows: the picture on the left, up to three short lines on the right. */
export const TILE_HEIGHT = 76;

export interface ExplorerTileProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title' | 'id'> {
  id: string;
  kind: 'folder' | 'file' | 'project';
  name: string;
  /** Stands in for the name while someone writes it. */
  nameEditor?: React.ReactNode;
  icon: React.ReactNode;
  marks?: React.ReactNode;
  tools?: React.ReactNode;
  /** How much a folder holds, or where a found item is. */
  note?: React.ReactNode;
  description?: React.ReactNode;
  stage?: React.ReactNode;
  progress?: React.ReactNode;
  application?: React.ReactNode;
  referenceNo?: React.ReactNode;
  storage?: React.ReactNode;
  selected?: boolean;
  faded?: boolean;
  testId?: string;
}

export const ExplorerTile: React.FC<ExplorerTileProps> = ({
  id,
  kind,
  name,
  nameEditor,
  icon,
  marks,
  tools,
  note,
  description,
  stage,
  progress,
  application,
  referenceNo,
  storage,
  selected,
  faded,
  testId,
  ...rest
}) => (
  <div role="row" className="cw-pinnable-row cw-tile" data-kind={kind} data-row={id} data-hidden-item={faded || undefined} aria-selected={selected} data-testid={testId} {...rest}>
    <div role="gridcell" className="cw-tile-cell">
      <span className="cw-tile-icon">{icon}</span>
      <div className="cw-tile-title">
        {nameEditor ?? <strong title={name}>{name}</strong>}
        {marks}
        {description ? <div className="cw-tile-text">{description}</div> : null}
        {stage || progress ? <div className="cw-tile-foot">{stage}{progress}</div> : null}
        {application ? <div className="cw-tile-meta-row">{application}</div> : null}
        {referenceNo ? <div className="cw-tile-meta-row cw-quiet">{referenceNo}</div> : null}
        {note || storage ? <div className="cw-tile-meta-row cw-quiet">{note}{note && storage ? ' · ' : ''}{storage}</div> : null}
      </div>
      {tools}
    </div>
  </div>
);

export const OpenButton: React.FC<{ name: string; onOpen: () => void; testId?: string }> = ({ name, onOpen, testId }) => (
  <AntButton type="text" size="small" className="cw-open-row" aria-label={`Open ${name}`} data-testid={testId} onClick={(event) => { event.stopPropagation(); onOpen(); }} onDoubleClick={(event) => event.stopPropagation()}>Open</AntButton>
);
