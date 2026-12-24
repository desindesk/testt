import React, { useEffect, useMemo, useState } from 'react';
import { Button, Dropdown, Input, Popover, Progress, Select, Space, Table, Tag, Typography, type TableProps } from 'antd';
import { MoreVertical, ChevronDown, FolderIcon } from '../components/Icons';

export type ReorderableColumnKey = 'description' | 'stages' | 'progress';

export const DEFAULT_WORKSPACE_COLUMN_ORDER: ReorderableColumnKey[] = ['description', 'stages', 'progress'];
const STORAGE_KEY = 'cwos-workspace-column-order';

export interface WorkspaceStageDefinition {
  id: string;
  label: string;
  color: string;
  inUseCount?: number;
}

export interface FlexibleWorkspaceFileRow {
  id: string;
  fileName: string;
  isDirectory: boolean;
  description?: string | null;
  stageId?: string | null;
  progressPercent?: number | null;
}

export interface FlexibleWorkspaceTableProps {
  rows: FlexibleWorkspaceFileRow[];
  stages: WorkspaceStageDefinition[];
  canConfigureStages: boolean;
  columnOrder?: ReorderableColumnKey[];
  onColumnOrderChange?: (next: ReorderableColumnKey[]) => void;
  onOpenRow?: (row: FlexibleWorkspaceFileRow) => void;
  onAddStage?: (label: string, color: string) => void;
  onRenameStage?: (stageId: string, nextLabel: string) => void;
  onChangeStageColor?: (stageId: string, nextColor: string) => void;
  onReorderStages?: (nextOrderIds: string[]) => void;
  onRemoveStage?: (stageId: string) => void;
}

const STAGE_COLOR_OPTIONS = ['blue', 'green', 'gold', 'orange', 'red', 'purple', 'cyan', 'default'] as const;

export function loadSavedColumnOrder(): ReorderableColumnKey[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WORKSPACE_COLUMN_ORDER;
    const parsed = JSON.parse(raw) as unknown;
    if (
      Array.isArray(parsed) &&
      parsed.length === 3 &&
      parsed.includes('description') &&
      parsed.includes('stages') &&
      parsed.includes('progress')
    ) {
      return parsed as ReorderableColumnKey[];
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_WORKSPACE_COLUMN_ORDER;
}

/**
 * Flexible Project Workspace Table:
 * - Fixed left "File Name" column (cannot be dragged or moved from position 0)
 * - Reorderable "Description", "Stages", and "Progress" columns via drag-and-drop
 *   or keyboard-accessible Move Left / Move Right controls, persisted per user
 * - Inline "Stages ⌄" dropdown directly beside the Stages column heading
 */
export const FlexibleWorkspaceTable: React.FC<FlexibleWorkspaceTableProps> = ({
  rows,
  stages,
  canConfigureStages,
  columnOrder: controlledOrder,
  onColumnOrderChange,
  onOpenRow,
  onAddStage,
  onRenameStage,
  onChangeStageColor,
  onReorderStages,
  onRemoveStage
}) => {
  const [internalOrder, setInternalOrder] = useState<ReorderableColumnKey[]>(() => loadSavedColumnOrder());
  const columnOrder = controlledOrder ?? internalOrder;
  const setColumnOrder = (updater: ReorderableColumnKey[] | ((prev: ReorderableColumnKey[]) => ReorderableColumnKey[])) => {
    const next = typeof updater === 'function' ? updater(columnOrder) : updater;
    setInternalOrder(next);
    onColumnOrderChange?.(next);
  };
  const [dragKey, setDragKey] = useState<ReorderableColumnKey | null>(null);
  const [newStageLabel, setNewStageLabel] = useState('');
  const [newStageColor, setNewStageColor] = useState<string>('blue');
  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [editingStageLabel, setEditingStageLabel] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(columnOrder));
    } catch {
      // ignore
    }
  }, [columnOrder]);

  const moveColumn = (fromKey: ReorderableColumnKey, toKey: ReorderableColumnKey) => {
    if (fromKey === toKey) return;
    setColumnOrder((prev) => {
      const next = [...prev];
      const fromIdx = next.indexOf(fromKey);
      const toIdx = next.indexOf(toKey);
      if (fromIdx === -1 || toIdx === -1) return prev;
      next.splice(fromIdx, 1);
      next.splice(toIdx, 0, fromKey);
      return next;
    });
  };

  const shiftColumn = (key: ReorderableColumnKey, delta: -1 | 1) => {
    setColumnOrder((prev) => {
      const idx = prev.indexOf(key);
      const target = idx + delta;
      if (idx === -1 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item!);
      return next;
    });
  };

  const stageById = useMemo(() => new Map(stages.map((s) => [s.id, s])), [stages]);

  const stagesPopoverContent = (
    <div style={{ width: 320 }} data-testid="inline-stages-popover">
      <Space orientation="vertical" size="small" style={{ width: '100%' }}>
        <Typography.Text strong>Stages</Typography.Text>
        {stages.map((stage, idx) => (
          <div key={stage.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            {editingStageId === stage.id && canConfigureStages && onRenameStage ? (
              <Space.Compact size="small" style={{ flex: 1 }}>
                <Input
                  size="small"
                  value={editingStageLabel}
                  onChange={(e) => setEditingStageLabel(e.target.value)}
                  onPressEnter={() => {
                    if (editingStageLabel.trim()) {
                      onRenameStage(stage.id, editingStageLabel.trim());
                    }
                    setEditingStageId(null);
                  }}
                />
                <Button
                  size="small"
                  type="primary"
                  onClick={() => {
                    if (editingStageLabel.trim()) {
                      onRenameStage(stage.id, editingStageLabel.trim());
                    }
                    setEditingStageId(null);
                  }}
                >
                  Save
                </Button>
              </Space.Compact>
            ) : (
              <Tag color={stage.color}>{stage.label}</Tag>
            )}
            {canConfigureStages ? (
              <Space size={2}>
                {onChangeStageColor ? (
                  <Select
                    size="small"
                    aria-label={`Color for ${stage.label}`}
                    value={stage.color}
                    style={{ width: 78 }}
                    options={STAGE_COLOR_OPTIONS.map((c) => ({ label: c, value: c }))}
                    onChange={(nextColor) => onChangeStageColor(stage.id, nextColor)}
                  />
                ) : null}
                {onReorderStages ? (
                  <>
                    <Button
                      type="text"
                      size="small"
                      disabled={idx === 0}
                      aria-label={`Move ${stage.label} up`}
                      onClick={() => {
                        const ids = stages.map((s) => s.id);
                        [ids[idx - 1], ids[idx]] = [ids[idx]!, ids[idx - 1]!];
                        onReorderStages(ids);
                      }}
                    >
                      ↑
                    </Button>
                    <Button
                      type="text"
                      size="small"
                      disabled={idx === stages.length - 1}
                      aria-label={`Move ${stage.label} down`}
                      onClick={() => {
                        const ids = stages.map((s) => s.id);
                        [ids[idx], ids[idx + 1]] = [ids[idx + 1]!, ids[idx]!];
                        onReorderStages(ids);
                      }}
                    >
                      ↓
                    </Button>
                  </>
                ) : null}
                {onRenameStage && editingStageId !== stage.id ? (
                  <Button
                    type="text"
                    size="small"
                    onClick={() => {
                      setEditingStageId(stage.id);
                      setEditingStageLabel(stage.label);
                    }}
                  >
                    Rename
                  </Button>
                ) : null}
                {onRemoveStage ? (
                  <Button
                    type="text"
                    size="small"
                    danger
                    disabled={Boolean(stage.inUseCount && stage.inUseCount > 0)}
                    title={stage.inUseCount ? 'Stage is in use and cannot be removed' : 'Remove stage'}
                    onClick={() => onRemoveStage(stage.id)}
                  >
                    Remove
                  </Button>
                ) : null}
              </Space>
            ) : null}
          </div>
        ))}
        {canConfigureStages && onAddStage ? (
          <Space.Compact style={{ width: '100%', marginTop: 4 }}>
            <Input
              size="small"
              placeholder="New stage name"
              value={newStageLabel}
              onChange={(e) => setNewStageLabel(e.target.value)}
            />
            <Select
              size="small"
              aria-label="New stage color"
              value={newStageColor}
              style={{ width: 82 }}
              options={STAGE_COLOR_OPTIONS.map((c) => ({ label: c, value: c }))}
              onChange={(c) => setNewStageColor(c)}
            />
            <Button
              size="small"
              type="primary"
              disabled={!newStageLabel.trim()}
              onClick={() => {
                if (!newStageLabel.trim()) return;
                onAddStage(newStageLabel.trim(), newStageColor);
                setNewStageLabel('');
              }}
            >
              Add
            </Button>
          </Space.Compact>
        ) : (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            View-only access: you can inspect Stages but cannot modify them.
          </Typography.Text>
        )}
      </Space>
    </div>
  );

  const renderDraggableHeader = (key: ReorderableColumnKey, label: React.ReactNode) => {
    const idx = columnOrder.indexOf(key);
    return (
      <div
        draggable
        data-testid={`col-header-${key}`}
        onDragStart={() => setDragKey(key)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => {
          if (dragKey) moveColumn(dragKey, key);
          setDragKey(null);
        }}
        onDragEnd={() => setDragKey(null)}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'grab' }}
      >
        <span>{label}</span>
        <Dropdown
          trigger={['click']}
          menu={{
            items: [
              { key: 'left', label: 'Move left', disabled: idx === 0, onClick: () => shiftColumn(key, -1) },
              { key: 'right', label: 'Move right', disabled: idx === columnOrder.length - 1, onClick: () => shiftColumn(key, 1) },
              { key: 'reset', label: 'Reset column layout', onClick: () => setColumnOrder(DEFAULT_WORKSPACE_COLUMN_ORDER) }
            ]
          }}
        >
          <Button type="text" size="small" aria-label={`Reorder ${key} column`} data-testid={`col-reorder-${key}`}>
            <MoreVertical size={14} />
          </Button>
        </Dropdown>
      </div>
    );
  };

  const columns: TableProps<FlexibleWorkspaceFileRow>['columns'] = [
    {
      key: 'fileName',
      dataIndex: 'fileName',
      title: <span data-testid="col-header-fileName">File Name</span>,
      fixed: 'left',
      render: (_value, row) => (
        <Button type="text" size="small" onClick={() => onOpenRow?.(row)} style={{ paddingInline: 0 }}>
          <Space size={6}>
            {row.isDirectory ? <FolderIcon size={15} /> : null}
            <span>{row.fileName}</span>
          </Space>
        </Button>
      )
    },
    ...columnOrder.map((key) => {
      if (key === 'description') {
        return {
          key: 'description',
          dataIndex: 'description',
          title: renderDraggableHeader('description', 'Description'),
          render: (value: string | null | undefined) => value || '—'
        };
      }
      if (key === 'stages') {
        return {
          key: 'stages',
          dataIndex: 'stageId',
          title: (
            <Space size={4}>
              {renderDraggableHeader('stages', 'Stages')}
              <Popover content={stagesPopoverContent} trigger="click" placement="bottomLeft">
                <Button
                  type="text"
                  size="small"
                  aria-label="Configure Stages"
                  data-testid="inline-stages-trigger"
                  icon={<ChevronDown size={12} />}
                />
              </Popover>
            </Space>
          ),
          render: (stageId: string | null | undefined) => {
            const stage = stageId ? stageById.get(stageId) : null;
            return stage ? <Tag color={stage.color}>{stage.label}</Tag> : '—';
          }
        };
      }
      return {
        key: 'progress',
        dataIndex: 'progressPercent',
        title: renderDraggableHeader('progress', 'Progress'),
        render: (pct: number | null | undefined) =>
          typeof pct === 'number' ? <Progress percent={pct} size="small" style={{ minWidth: 96 }} /> : '—'
      };
    })
  ];

  return (
    <div data-testid="flexible-workspace-table" data-column-order={`fileName,${columnOrder.join(',')}`}>
      <Table<FlexibleWorkspaceFileRow>
        rowKey="id"
        size="small"
        pagination={false}
        scroll={{ x: 'max-content' }}
        columns={columns}
        dataSource={rows}
      />
    </div>
  );
};
