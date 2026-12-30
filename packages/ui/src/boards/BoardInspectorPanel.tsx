import React, { useMemo, useState } from 'react';
import {
  BoardCanvasItem,
  BoardConnectorItem,
  ConnectorCurveType,
  ConnectorLineStyle
} from '@cwos/domain';
import { Button as AntButton, Input, InputNumber, Select, Slider, Switch, Tabs } from 'antd';
import {
  BgColorsOutlined,
  CopyOutlined,
  DeleteOutlined,
  EyeOutlined,
  FolderOpenOutlined,
  LockOutlined,
  RotateRightOutlined,
  SearchOutlined,
  SwapOutlined,
  UnlockOutlined
} from '@ant-design/icons';
import { CloseIcon } from '../components/Icons';
import { STICKY_COLORS } from './VisualBoardCardRenderer';
import type { BoardPickerItem } from './BoardsWorkspace';

export interface BoardInspectorPanelProps {
  selectedItems: BoardCanvasItem[];
  selectedConnector: BoardConnectorItem | null;
  allItems: BoardCanvasItem[];
  allConnectors: BoardConnectorItem[];
  canEdit: boolean;
  onClose: () => void;
  onUpdateItem: (itemId: string, patch: Partial<BoardCanvasItem>) => void;
  onUpdatePayload: (itemId: string, patch: Record<string, unknown>) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onToggleLockSelected: () => void;
  onLayerMove: (direction: 'front' | 'back') => void;
  onAlign: (mode: 'left' | 'right' | 'top' | 'bottom' | 'centerH' | 'centerV') => void;
  onDistribute: (axis: 'h' | 'v') => void;
  onSmartArrange: (mode: 'row' | 'column' | 'grid' | 'equalise' | 'normalizeW' | 'normalizeH' | 'deoverlap') => void;
  onGroupToggle: () => void;
  onExtractPalette?: (item: BoardCanvasItem) => void;
  onFocusItem: (item: BoardCanvasItem) => void;
  onOpenCwosRecord?: (item: BoardCanvasItem) => void;
  onOpenFileRef?: (item: BoardCanvasItem) => void;
  onRevealFileRef?: (item: BoardCanvasItem) => void;
  onOpenNestedBoard?: (boardId: string) => void;
  onUpdateConnector: (connectorId: string, patch: Partial<BoardConnectorItem>) => void;
  onDeleteConnector: (connectorId: string) => void;
  onBrowseCwosRecords?: (params: { category?: string; q?: string }) => Promise<BoardPickerItem[]>;
  onInsertRelatedRecord?: (record: BoardPickerItem) => void;
}

function itemDisplayName(item: BoardCanvasItem): string {
  const p = item.payload ?? {};
  return String(
    p.name || p.title || p.label || p.fileName || p.caption || p.text || item.kind.replace(/_/g, ' ')
  ).slice(0, 48);
}

const SECTION_LABEL: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: 'var(--cw-text-muted)',
  marginBottom: 6
};

const ROW_STYLE: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  fontSize: 12.5
};

export const BoardInspectorPanel: React.FC<BoardInspectorPanelProps> = ({
  selectedItems,
  selectedConnector,
  allItems,
  allConnectors,
  canEdit,
  onClose,
  onUpdateItem,
  onUpdatePayload,
  onDuplicateSelected,
  onDeleteSelected,
  onToggleLockSelected,
  onLayerMove,
  onAlign,
  onDistribute,
  onSmartArrange,
  onGroupToggle,
  onExtractPalette,
  onFocusItem,
  onOpenCwosRecord,
  onOpenFileRef,
  onRevealFileRef,
  onOpenNestedBoard,
  onUpdateConnector,
  onDeleteConnector,
  onBrowseCwosRecords,
  onInsertRelatedRecord
}) => {
  const [activeTab, setActiveTab] = useState<'edit' | 'details' | 'related' | 'layers'>('edit');
  const [relatedQuery, setRelatedQuery] = useState('');
  const [relatedResults, setRelatedResults] = useState<BoardPickerItem[]>([]);
  const [searchingRelated, setSearchingRelated] = useState(false);

  const single = selectedItems.length === 1 ? selectedItems[0]! : null;
  const isMulti = selectedItems.length > 1;
  const itemById = useMemo(() => new Map(allItems.map((i) => [i.id, i])), [allItems]);

  const connectedItems = useMemo(() => {
    const ids = new Set(selectedItems.map((i) => i.id));
    if (selectedConnector) {
      const list: BoardCanvasItem[] = [];
      if (selectedConnector.sourceItemId && itemById.has(selectedConnector.sourceItemId)) {
        list.push(itemById.get(selectedConnector.sourceItemId)!);
      }
      if (selectedConnector.targetItemId && itemById.has(selectedConnector.targetItemId)) {
        list.push(itemById.get(selectedConnector.targetItemId)!);
      }
      return list;
    }
    const relatedIds = new Set<string>();
    for (const c of allConnectors) {
      if (c.sourceItemId && ids.has(c.sourceItemId) && c.targetItemId) relatedIds.add(c.targetItemId);
      if (c.targetItemId && ids.has(c.targetItemId) && c.sourceItemId) relatedIds.add(c.sourceItemId);
    }
    return Array.from(relatedIds)
      .map((id) => itemById.get(id))
      .filter((x): x is BoardCanvasItem => Boolean(x));
  }, [selectedItems, selectedConnector, allConnectors, itemById]);

  const runRelatedSearch = async (queryText: string) => {
    if (!onBrowseCwosRecords) return;
    setSearchingRelated(true);
    try {
      const hits = await onBrowseCwosRecords({ q: queryText.trim() || undefined });
      setRelatedResults(hits.slice(0, 8));
    } catch {
      setRelatedResults([]);
    } finally {
      setSearchingRelated(false);
    }
  };

  const headerTitle = selectedConnector
    ? 'Connector'
    : isMulti
      ? `${selectedItems.length} items selected`
      : single
        ? itemDisplayName(single)
        : 'Inspector';

  const renderEditTab = () => {
    if (selectedConnector) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <div style={SECTION_LABEL}>Connector label</div>
            <Input
              size="small"
              disabled={!canEdit}
              value={selectedConnector.label ?? ''}
              placeholder="Label relationship…"
              onChange={(e) => onUpdateConnector(selectedConnector.id, { label: e.target.value })}
            />
          </div>
          <div style={ROW_STYLE}>
            <span>Curve</span>
            <Select
              size="small"
              disabled={!canEdit}
              value={selectedConnector.curveType}
              style={{ width: 130 }}
              options={[
                { value: 'curved', label: 'Curved' },
                { value: 'straight', label: 'Straight' },
                { value: 'elbow', label: 'Elbow' }
              ]}
              onChange={(curveType: ConnectorCurveType) => onUpdateConnector(selectedConnector.id, { curveType })}
            />
          </div>
          <div style={ROW_STYLE}>
            <span>Line style</span>
            <Select
              size="small"
              disabled={!canEdit}
              value={selectedConnector.lineStyle}
              style={{ width: 130 }}
              options={[
                { value: 'solid', label: 'Solid' },
                { value: 'dashed', label: 'Dashed' },
                { value: 'dotted', label: 'Dotted' }
              ]}
              onChange={(lineStyle: ConnectorLineStyle) => onUpdateConnector(selectedConnector.id, { lineStyle })}
            />
          </div>
          <div style={ROW_STYLE}>
            <span>Arrowhead</span>
            <Switch
              size="small"
              disabled={!canEdit}
              checked={selectedConnector.endHead === 'arrow'}
              onChange={(checked) => onUpdateConnector(selectedConnector.id, { endHead: checked ? 'arrow' : 'none' })}
            />
          </div>
          {canEdit ? (
            <AntButton danger size="small" icon={<DeleteOutlined />} onClick={() => onDeleteConnector(selectedConnector.id)}>
              Delete connector
            </AntButton>
          ) : null}
        </div>
      );
    }

    if (isMulti) {
      const allGrouped = selectedItems.every((i) => i.groupId && i.groupId === selectedItems[0]?.groupId);
      const anyLocked = selectedItems.some((i) => i.locked);
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <div style={SECTION_LABEL}>Align</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
              <AntButton size="small" disabled={!canEdit} onClick={() => onAlign('left')}>Left</AntButton>
              <AntButton size="small" disabled={!canEdit} onClick={() => onAlign('centerH')}>Centre H</AntButton>
              <AntButton size="small" disabled={!canEdit} onClick={() => onAlign('right')}>Right</AntButton>
              <AntButton size="small" disabled={!canEdit} onClick={() => onAlign('top')}>Top</AntButton>
              <AntButton size="small" disabled={!canEdit} onClick={() => onAlign('centerV')}>Centre V</AntButton>
              <AntButton size="small" disabled={!canEdit} onClick={() => onAlign('bottom')}>Bottom</AntButton>
            </div>
          </div>
          <div>
            <div style={SECTION_LABEL}>Distribute &amp; Arrange</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
              <AntButton size="small" disabled={!canEdit} onClick={() => onDistribute('h')}>Distribute H</AntButton>
              <AntButton size="small" disabled={!canEdit} onClick={() => onDistribute('v')}>Distribute V</AntButton>
              <AntButton size="small" disabled={!canEdit} onClick={() => onSmartArrange('row')}>Row</AntButton>
              <AntButton size="small" disabled={!canEdit} onClick={() => onSmartArrange('column')}>Column</AntButton>
              <AntButton size="small" disabled={!canEdit} onClick={() => onSmartArrange('grid')}>Grid</AntButton>
              <AntButton size="small" disabled={!canEdit} onClick={() => onSmartArrange('deoverlap')}>Tidy overlaps</AntButton>
              <AntButton size="small" disabled={!canEdit} onClick={() => onSmartArrange('normalizeW')}>Same width</AntButton>
              <AntButton size="small" disabled={!canEdit} onClick={() => onSmartArrange('normalizeH')}>Same height</AntButton>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <AntButton size="small" disabled={!canEdit} onClick={onGroupToggle}>
              {allGrouped ? 'Ungroup selection' : 'Group selection'}
            </AntButton>
            <div style={{ display: 'flex', gap: 6 }}>
              <AntButton size="small" style={{ flex: 1 }} disabled={!canEdit} icon={<CopyOutlined />} onClick={onDuplicateSelected}>Duplicate</AntButton>
              <AntButton size="small" style={{ flex: 1 }} disabled={!canEdit} icon={anyLocked ? <UnlockOutlined /> : <LockOutlined />} onClick={onToggleLockSelected}>
                {anyLocked ? 'Unlock' : 'Lock'}
              </AntButton>
            </div>
            {canEdit ? (
              <AntButton danger size="small" icon={<DeleteOutlined />} onClick={onDeleteSelected}>
                Remove selected ({selectedItems.length})
              </AntButton>
            ) : null}
          </div>
        </div>
      );
    }

    if (!single) {
      return (
        <div style={{ fontSize: 12.5, color: 'var(--cw-text-secondary)', padding: '8px 0' }}>
          Select any card, image, note, material, or connector on the Board to inspect and edit its properties.
        </div>
      );
    }

    const p = single.payload ?? {};
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Image-specific PureRef / Morpholio controls */}
        {single.kind === 'image' ? (
          <>
            <div style={ROW_STYLE}>
              <span>Fit mode</span>
              <Select
                size="small"
                disabled={!canEdit}
                value={String(p.fit ?? 'cover')}
                style={{ width: 120 }}
                options={[
                  { value: 'cover', label: 'Fill (Cover)' },
                  { value: 'contain', label: 'Fit (Contain)' }
                ]}
                onChange={(fit) => onUpdatePayload(single.id, { fit })}
              />
            </div>
            <div style={ROW_STYLE}>
              <span>Crop aspect</span>
              <Select
                size="small"
                disabled={!canEdit}
                value={String(p.cropAspect ?? 'auto')}
                style={{ width: 120 }}
                options={[
                  { value: 'auto', label: 'Original' },
                  { value: 'square', label: 'Square 1:1' },
                  { value: '16:9', label: 'Widescreen 16:9' }
                ]}
                onChange={(cropAspect) => onUpdatePayload(single.id, { cropAspect })}
              />
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <AntButton
                size="small"
                style={{ flex: 1 }}
                disabled={!canEdit}
                icon={<RotateRightOutlined />}
                onClick={() => onUpdatePayload(single.id, { rotate: ((Number(p.rotate ?? 0) + 90) % 360) })}
              >
                Rotate
              </AntButton>
              <AntButton
                size="small"
                disabled={!canEdit}
                icon={<SwapOutlined />}
                title="Flip horizontally"
                onClick={() => onUpdatePayload(single.id, { flipX: !p.flipX })}
              >
                Flip H
              </AntButton>
              <AntButton
                size="small"
                disabled={!canEdit}
                title="Flip vertically"
                onClick={() => onUpdatePayload(single.id, { flipY: !p.flipY })}
              >
                Flip V
              </AntButton>
            </div>
            <div>
              <div style={ROW_STYLE}>
                <span>Opacity</span>
                <span>{Math.round((typeof p.opacity === 'number' ? p.opacity : 1) * 100)}%</span>
              </div>
              <Slider
                min={10}
                max={100}
                disabled={!canEdit}
                value={Math.round((typeof p.opacity === 'number' ? p.opacity : 1) * 100)}
                onChange={(val) => onUpdatePayload(single.id, { opacity: val / 100 })}
              />
            </div>
            <div style={ROW_STYLE}>
              <span>Grayscale</span>
              <Switch
                size="small"
                disabled={!canEdit}
                checked={Boolean(p.grayscale)}
                onChange={(grayscale) => onUpdatePayload(single.id, { grayscale })}
              />
            </div>
            <div>
              <div style={SECTION_LABEL}>Caption</div>
              <Input
                size="small"
                disabled={!canEdit}
                value={String(p.caption ?? '')}
                placeholder="Image caption…"
                onChange={(e) => onUpdatePayload(single.id, { caption: e.target.value })}
              />
            </div>
            {canEdit && onExtractPalette && p.src ? (
              <AntButton size="small" icon={<BgColorsOutlined />} onClick={() => onExtractPalette(single)}>
                Extract colour palette
              </AntButton>
            ) : null}
          </>
        ) : null}

        {/* Material / Furniture card controls */}
        {single.kind === 'material_card' || single.kind === 'furniture_card' ? (
          <>
            <div>
              <div style={SECTION_LABEL}>{single.kind === 'material_card' ? 'Material details' : 'Furniture details'}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <Input
                  size="small"
                  disabled={!canEdit}
                  value={String(p.name ?? '')}
                  placeholder="Name"
                  onChange={(e) => onUpdatePayload(single.id, { name: e.target.value })}
                />
                <Input
                  size="small"
                  disabled={!canEdit}
                  value={String(single.kind === 'material_card' ? (p.manufacturer ?? '') : (p.brand ?? ''))}
                  placeholder={single.kind === 'material_card' ? 'Manufacturer / supplier' : 'Brand / manufacturer'}
                  onChange={(e) =>
                    onUpdatePayload(
                      single.id,
                      single.kind === 'material_card' ? { manufacturer: e.target.value } : { brand: e.target.value }
                    )
                  }
                />
                <Input
                  size="small"
                  disabled={!canEdit}
                  value={String(single.kind === 'material_card' ? (p.productRef ?? '') : (p.dimensions ?? ''))}
                  placeholder={single.kind === 'material_card' ? 'Product code / finish' : 'Dimensions (W × D × H)'}
                  onChange={(e) =>
                    onUpdatePayload(
                      single.id,
                      single.kind === 'material_card' ? { productRef: e.target.value } : { dimensions: e.target.value }
                    )
                  }
                />
                <Input
                  size="small"
                  disabled={!canEdit}
                  value={String(p.sourceUrl ?? '')}
                  placeholder="Specification or source URL"
                  onChange={(e) => onUpdatePayload(single.id, { sourceUrl: e.target.value })}
                />
              </div>
            </div>
          </>
        ) : null}

        {/* Text / Sticky Note / Note styling */}
        {single.kind === 'sticky_note' || single.kind === 'column' ? (
          <div>
            <div style={SECTION_LABEL}>Card colour</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {STICKY_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  disabled={!canEdit}
                  className="cw-board-colour"
                  aria-label={c.label}
                  aria-pressed={p.color === c.value}
                  style={{ background: c.value }}
                  onClick={() => onUpdatePayload(single.id, { color: c.value })}
                />
              ))}
            </div>
          </div>
        ) : null}

        {single.kind === 'text' ? (
          <div style={ROW_STYLE}>
            <span>Font size</span>
            <InputNumber
              size="small"
              min={12}
              max={64}
              disabled={!canEdit}
              value={Number(p.fontSize ?? 22)}
              onChange={(val) => { if (typeof val === 'number') onUpdatePayload(single.id, { fontSize: val }); }}
              style={{ width: 80 }}
            />
          </div>
        ) : null}

        {/* File / CWOS Record / Nested Board open actions */}
        {single.kind === 'file_ref' || single.kind === 'folder_ref' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {onOpenFileRef ? (
              <AntButton size="small" icon={<EyeOutlined />} onClick={() => onOpenFileRef(single)}>Open</AntButton>
            ) : null}
            {onRevealFileRef ? (
              <AntButton size="small" icon={<FolderOpenOutlined />} onClick={() => onRevealFileRef(single)}>Open Source Location</AntButton>
            ) : null}
          </div>
        ) : null}

        {single.kind === 'cwos_record' && onOpenCwosRecord ? (
          <AntButton size="small" icon={<EyeOutlined />} onClick={() => onOpenCwosRecord(single)}>
            Open original record
          </AntButton>
        ) : null}

        {single.kind === 'nested_board' && single.linkedBoardId && onOpenNestedBoard ? (
          <AntButton size="small" icon={<EyeOutlined />} onClick={() => onOpenNestedBoard(single.linkedBoardId!)}>
            Open nested Board
          </AntButton>
        ) : null}

        {/* Common Card Controls */}
        <div>
          <div style={SECTION_LABEL}>Layout &amp; Layer</div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
            <AntButton size="small" style={{ flex: 1 }} disabled={!canEdit} onClick={() => onLayerMove('front')}>Bring to front</AntButton>
            <AntButton size="small" style={{ flex: 1 }} disabled={!canEdit} onClick={() => onLayerMove('back')}>Send to back</AntButton>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <AntButton size="small" style={{ flex: 1 }} icon={<EyeOutlined />} onClick={() => onFocusItem(single)}>Focus</AntButton>
            <AntButton size="small" style={{ flex: 1 }} disabled={!canEdit} icon={<CopyOutlined />} onClick={onDuplicateSelected}>Duplicate</AntButton>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <AntButton
            size="small"
            style={{ flex: 1 }}
            disabled={!canEdit}
            icon={single.locked ? <UnlockOutlined /> : <LockOutlined />}
            onClick={onToggleLockSelected}
          >
            {single.locked ? 'Unlock' : 'Lock'}
          </AntButton>
          {canEdit ? (
            <AntButton danger size="small" style={{ flex: 1 }} icon={<DeleteOutlined />} onClick={onDeleteSelected}>
              Remove
            </AntButton>
          ) : null}
        </div>
      </div>
    );
  };

  const renderDetailsTab = () => {
    if (selectedConnector) {
      const src = selectedConnector.sourceItemId ? itemById.get(selectedConnector.sourceItemId) : null;
      const dst = selectedConnector.targetItemId ? itemById.get(selectedConnector.targetItemId) : null;
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
          <div style={ROW_STYLE}><span style={{ color: 'var(--cw-text-muted)' }}>Type</span><span>Connector</span></div>
          <div style={ROW_STYLE}><span style={{ color: 'var(--cw-text-muted)' }}>From</span><span>{src ? itemDisplayName(src) : 'Canvas point'}</span></div>
          <div style={ROW_STYLE}><span style={{ color: 'var(--cw-text-muted)' }}>To</span><span>{dst ? itemDisplayName(dst) : 'Canvas point'}</span></div>
        </div>
      );
    }

    if (isMulti) {
      const minX = Math.min(...selectedItems.map((i) => i.x));
      const minY = Math.min(...selectedItems.map((i) => i.y));
      const maxX = Math.max(...selectedItems.map((i) => i.x + i.width));
      const maxY = Math.max(...selectedItems.map((i) => i.y + (i.height ?? 140)));
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
          <div style={ROW_STYLE}><span style={{ color: 'var(--cw-text-muted)' }}>Selected</span><span>{selectedItems.length} elements</span></div>
          <div style={ROW_STYLE}><span style={{ color: 'var(--cw-text-muted)' }}>Bounds</span><span>{Math.round(maxX - minX)} × {Math.round(maxY - minY)} px</span></div>
          <div style={ROW_STYLE}><span style={{ color: 'var(--cw-text-muted)' }}>Origin</span><span>X {Math.round(minX)}, Y {Math.round(minY)}</span></div>
        </div>
      );
    }

    if (!single) {
      return <div style={{ fontSize: 12.5, color: 'var(--cw-text-muted)' }}>No element selected.</div>;
    }

    const p = single.payload ?? {};
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12.5 }}>
        <div style={ROW_STYLE}><span style={{ color: 'var(--cw-text-muted)' }}>Kind</span><span style={{ textTransform: 'capitalize' }}>{single.kind.replace(/_/g, ' ')}</span></div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <div>
            <div style={SECTION_LABEL}>X</div>
            <InputNumber size="small" disabled={!canEdit || single.locked} value={Math.round(single.x)} onChange={(x) => { if (typeof x === 'number') onUpdateItem(single.id, { x }); }} style={{ width: '100%' }} />
          </div>
          <div>
            <div style={SECTION_LABEL}>Y</div>
            <InputNumber size="small" disabled={!canEdit || single.locked} value={Math.round(single.y)} onChange={(y) => { if (typeof y === 'number') onUpdateItem(single.id, { y }); }} style={{ width: '100%' }} />
          </div>
          <div>
            <div style={SECTION_LABEL}>Width</div>
            <InputNumber size="small" min={120} max={1400} disabled={!canEdit || single.locked} value={Math.round(single.width)} onChange={(width) => { if (typeof width === 'number') onUpdateItem(single.id, { width }); }} style={{ width: '100%' }} />
          </div>
          <div>
            <div style={SECTION_LABEL}>Layer (Z)</div>
            <InputNumber size="small" disabled value={single.zIndex} style={{ width: '100%' }} />
          </div>
        </div>
        {p.sourcePath ? (
          <div>
            <div style={SECTION_LABEL}>Source storage</div>
            <div style={{ fontSize: 12, color: 'var(--cw-text-secondary)', wordBreak: 'break-all' }}>{String(p.sourcePath)}</div>
          </div>
        ) : null}
        {single.sourceTargetKind ? (
          <div style={ROW_STYLE}>
            <span style={{ color: 'var(--cw-text-muted)' }}>Canonical record</span>
            <span style={{ textTransform: 'capitalize' }}>{single.sourceTargetKind}</span>
          </div>
        ) : null}
        <div style={ROW_STYLE}>
          <span style={{ color: 'var(--cw-text-muted)' }}>Status</span>
          <span>{single.sourceStatus === 'unavailable' ? 'Unavailable / restricted' : single.locked ? 'Locked' : 'Active'}</span>
        </div>
      </div>
    );
  };

  const renderRelatedTab = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <div style={SECTION_LABEL}>Connected on this Board ({connectedItems.length})</div>
        {connectedItems.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--cw-text-muted)' }}>No linked elements on this Board yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {connectedItems.map((ci) => (
              <AntButton
                key={ci.id}
                size="small"
                type="text"
                style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                onClick={() => onFocusItem(ci)}
              >
                {itemDisplayName(ci)}
              </AntButton>
            ))}
          </div>
        )}
      </div>

      {onBrowseCwosRecords ? (
        <div>
          <div style={SECTION_LABEL}>Find related in workspace</div>
          <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
            <Input
              size="small"
              value={relatedQuery}
              placeholder="Search authorised records…"
              onChange={(e) => setRelatedQuery(e.target.value)}
              onPressEnter={() => void runRelatedSearch(relatedQuery)}
            />
            <AntButton
              size="small"
              icon={<SearchOutlined />}
              loading={searchingRelated}
              onClick={() => void runRelatedSearch(relatedQuery)}
            />
          </div>
          {relatedResults.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {relatedResults.map((rec) => (
                <div
                  key={`${rec.targetKind}-${rec.targetId}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    padding: '4px 6px',
                    borderRadius: 6,
                    border: '1px solid var(--cw-border-subtle)',
                    fontSize: 12
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{rec.label}</span>
                  {canEdit && onInsertRelatedRecord ? (
                    <AntButton size="small" type="link" style={{ padding: 0 }} onClick={() => onInsertRelatedRecord(rec)}>
                      Add
                    </AntButton>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  const renderLayersTab = () => {
    const roots = allItems.filter((i) => !i.parentColumnId && !i.inUnsorted).sort((a, b) => b.zIndex - a.zIndex);
    const childrenByCol = new Map<string, BoardCanvasItem[]>();
    for (const it of allItems) {
      if (it.parentColumnId) {
        const list = childrenByCol.get(it.parentColumnId) ?? [];
        list.push(it);
        childrenByCol.set(it.parentColumnId, list);
      }
    }
    return (
      <div data-testid="board-layers-tree" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={SECTION_LABEL}>Board Hierarchy ({allItems.length})</div>
        {roots.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--cw-text-muted)' }}>No elements on this Board yet.</div>
        ) : (
          roots.map((root) => {
            const kids = childrenByCol.get(root.id) ?? [];
            const isSel = selectedItems.some((s) => s.id === root.id);
            return (
              <div key={root.id} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <AntButton
                  size="small"
                  type="text"
                  style={{
                    justifyContent: 'space-between',
                    background: isSel ? 'var(--cw-selection-bg)' : undefined,
                    fontWeight: isSel ? 600 : 400
                  }}
                  onClick={() => onFocusItem(root)}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {itemDisplayName(root)}
                  </span>
                  <span style={{ fontSize: 10.5, color: 'var(--cw-text-muted)', textTransform: 'capitalize' }}>
                    {root.kind.replace(/_/g, ' ')}
                  </span>
                </AntButton>
                {kids.map((child) => {
                  const childSel = selectedItems.some((s) => s.id === child.id);
                  return (
                    <AntButton
                      key={child.id}
                      size="small"
                      type="text"
                      style={{
                        paddingInlineStart: 20,
                        justifyContent: 'space-between',
                        background: childSel ? 'var(--cw-selection-bg)' : undefined
                      }}
                      onClick={() => onFocusItem(child)}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        ↳ {itemDisplayName(child)}
                      </span>
                    </AntButton>
                  );
                })}
              </div>
            );
          })
        )}
      </div>
    );
  };

  return (
    <aside
      data-testid="board-inspector-panel"
      className="cw-board-drawer"
      aria-label="Board element inspector"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <strong style={{ fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {headerTitle}
        </strong>
        <AntButton type="text" size="small" aria-label="Close inspector" onClick={onClose} icon={<CloseIcon size={13} />} />
      </div>
      <Tabs
        size="small"
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k as 'edit' | 'details' | 'related' | 'layers')}
        items={[
          { key: 'edit', label: 'Edit', children: renderEditTab() },
          { key: 'details', label: 'Details', children: renderDetailsTab() },
          { key: 'related', label: 'Related', children: renderRelatedTab() },
          { key: 'layers', label: 'Layers', children: renderLayersTab() }
        ]}
      />
    </aside>
  );
};
