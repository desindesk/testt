import React, { useMemo, useState } from 'react';
import { Input, Select, Tooltip } from 'antd';
import { Button } from './Button';
import { InlineRenameInput } from './InlineRenameInput';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronIcon,
  CollapseAllIcon,
  DeleteIcon,
  EditIcon,
  ExpandAllIcon,
  More,
  MoveIcon,
  PlusIcon
} from './Icons';
import { ConfirmDialog, Dialog, PopoverMenu } from './Overlays';

export interface ManagedSectionNode {
  id: string;
  name: string;
  parentId: string | null;
  sortOrder: number;
  itemCount?: number;
}

export interface ManageSectionsDialogProps {
  open: boolean;
  onClose: () => void;
  sections: readonly ManagedSectionNode[];
  /** Maximum nesting depth (default 3: Section -> Subsection -> Nested Subsection). */
  maxDepth?: number;
  /** Plain description of what the sections organise, used in empty & removal copy. */
  itemNoun?: string;
  busy?: boolean;
  onCreateSection?: (name: string, parentId: string | null) => void | Promise<void>;
  onRenameSection?: (sectionId: string, nextName: string) => void | Promise<void>;
  onReorderSection?: (sectionId: string, delta: -1 | 1) => void | Promise<void>;
  onReparentSection?: (sectionId: string, nextParentId: string | null) => void | Promise<void>;
  onRemoveSection?: (sectionId: string) => void | Promise<void>;
}

function depthOf(byId: Map<string, ManagedSectionNode>, id: string | null): number {
  let depth = 0;
  let cur = id;
  const seen = new Set<string>();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const node = byId.get(cur);
    if (!node) break;
    depth += 1;
    cur = node.parentId;
  }
  return depth;
}

function subtreeHeight(childrenByParent: Map<string | null, ManagedSectionNode[]>, id: string): number {
  const kids = childrenByParent.get(id) ?? [];
  if (kids.length === 0) return 1;
  return 1 + Math.max(...kids.map((k) => subtreeHeight(childrenByParent, k.id)));
}

function descendantIds(childrenByParent: Map<string | null, ManagedSectionNode[]>, id: string): Set<string> {
  const result = new Set<string>();
  const stack = [...(childrenByParent.get(id) ?? [])];
  while (stack.length) {
    const cur = stack.pop()!;
    if (result.has(cur.id)) continue;
    result.add(cur.id);
    for (const child of childrenByParent.get(cur.id) ?? []) stack.push(child);
  }
  return result;
}

/**
 * Shared Manage Sections dialog used across every page that supports organisational Sections
 * (Projects, Others / Workspace, Boards).
 * Enforces max nesting depth (default 3), safe removal with red Confirm dialog,
 * zero decorative section icons, and keyboard-accessible controls.
 */
export const ManageSectionsDialog: React.FC<ManageSectionsDialogProps> = ({
  open,
  onClose,
  sections,
  maxDepth = 3,
  itemNoun = 'records',
  busy = false,
  onCreateSection,
  onRenameSection,
  onReorderSection,
  onReparentSection,
  onRemoveSection
}) => {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [creatingParentId, setCreatingParentId] = useState<string | null | undefined>(undefined);
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [movingId, setMovingId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<ManagedSectionNode | null>(null);
  const [working, setWorking] = useState(false);

  const byId = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);
  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, ManagedSectionNode[]>();
    for (const sec of sections) {
      const key = sec.parentId && byId.has(sec.parentId) ? sec.parentId : null;
      const list = map.get(key) ?? [];
      list.push(sec);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, undefined, { numeric: true }));
    }
    return map;
  }, [sections, byId]);

  const roots = childrenByParent.get(null) ?? [];
  const parentIdsWithChildren = useMemo(
    () => sections.filter((s) => (childrenByParent.get(s.id)?.length ?? 0) > 0).map((s) => s.id),
    [sections, childrenByParent]
  );

  const run = async (fn: () => void | Promise<void>) => {
    if (working || busy) return;
    setWorking(true);
    try {
      await fn();
    } finally {
      setWorking(false);
    }
  };

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderTree = (parentId: string | null, depth: number): React.ReactNode => {
    const siblings = childrenByParent.get(parentId) ?? [];
    return siblings.map((sec, idx) => {
      const kids = childrenByParent.get(sec.id) ?? [];
      const hasKids = kids.length > 0;
      const isCollapsed = collapsed.has(sec.id);
      const canAddSub = Boolean(onCreateSection) && depth < maxDepth;
      const isRenaming = renamingId === sec.id;
      const isMoving = movingId === sec.id;

      let moveOptions: Array<{ value: string; label: string }> = [];
      if (isMoving && onReparentSection) {
        const blocked = descendantIds(childrenByParent, sec.id);
        blocked.add(sec.id);
        const height = subtreeHeight(childrenByParent, sec.id);
        moveOptions = [
          { value: '__root__', label: 'Top level (Main Section)' },
          ...sections
            .filter((cand) => !blocked.has(cand.id) && depthOf(byId, cand.id) + height <= maxDepth)
            .map((cand) => ({ value: cand.id, label: cand.name }))
        ];
      }

      const handleDropOnRow = (target: ManagedSectionNode) => {
        const sourceId = draggedId;
        setDraggedId(null);
        setDragOverId(null);
        if (!sourceId || sourceId === target.id || working || busy) return;
        const source = byId.get(sourceId);
        if (!source) return;
        if (source.parentId === target.parentId && onReorderSection) {
          const fromIdx = siblings.findIndex((s) => s.id === source.id);
          const toIdx = siblings.findIndex((s) => s.id === target.id);
          if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
          const delta: -1 | 1 = toIdx > fromIdx ? 1 : -1;
          const steps = Math.abs(toIdx - fromIdx);
          void run(async () => {
            for (let i = 0; i < steps; i++) {
              await onReorderSection(source.id, delta);
            }
          });
          return;
        }
        if (onReparentSection) {
          const forbidden = descendantIds(childrenByParent, source.id);
          forbidden.add(source.id);
          const subH = subtreeHeight(childrenByParent, source.id);
          if (!forbidden.has(target.id) && depthOf(byId, target.id) + subH <= maxDepth) {
            void run(() => onReparentSection(source.id, target.id));
          }
        }
      };

      return (
        <React.Fragment key={sec.id}>
          <div
            data-testid={`manage-section-row-${sec.id}`}
            draggable={!isRenaming && !isMoving && !working && !busy && Boolean(onReorderSection || onReparentSection)}
            onDragStart={(e) => {
              setDraggedId(sec.id);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', sec.id);
            }}
            onDragOver={(e) => {
              if (!draggedId || draggedId === sec.id) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (dragOverId !== sec.id) setDragOverId(sec.id);
            }}
            onDragLeave={() => {
              if (dragOverId === sec.id) setDragOverId(null);
            }}
            onDragEnd={() => {
              setDraggedId(null);
              setDragOverId(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              handleDropOnRow(sec);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '6px 10px',
              marginInlineStart: (depth - 1) * 18,
              border: `1px solid ${dragOverId === sec.id ? 'var(--cw-selection)' : 'var(--cw-border-subtle)'}`,
              borderRadius: 'var(--cw-radius-md)',
              background: depth === 1 ? 'var(--cw-group-header-bg, var(--cw-bg-subtle))' : 'var(--cw-bg-surface)',
              cursor: !isRenaming && !isMoving && (onReorderSection || onReparentSection) ? 'grab' : 'default',
              opacity: draggedId === sec.id ? 0.55 : 1,
              transition: 'background var(--cw-duration-hover) var(--cw-ease-standard), border-color var(--cw-duration-hover) var(--cw-ease-standard)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
              {hasKids ? (
                <Button
                  size="row"
                  variant="ghost"
                  aria-label={isCollapsed ? `Expand ${sec.name}` : `Collapse ${sec.name}`}
                  onClick={() => toggleCollapse(sec.id)}
                >
                  <ChevronIcon expanded={!isCollapsed} size={12} />
                </Button>
              ) : (
                <span style={{ width: 20, flexShrink: 0 }} aria-hidden="true" />
              )}
              {isRenaming && onRenameSection ? (
                <InlineRenameInput
                  value={sec.name}
                  ariaLabel={`Rename ${sec.name}`}
                  onCommit={async (nextName) => {
                    await run(() => onRenameSection(sec.id, nextName));
                    setRenamingId(null);
                  }}
                  onCancel={() => setRenamingId(null)}
                />
              ) : isMoving && onReparentSection ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                  <span style={{ fontWeight: depth === 1 ? 600 : 500, whiteSpace: 'nowrap' }}>{sec.name}</span>
                  <Select
                    size="small"
                    aria-label={`Move ${sec.name} under`}
                    style={{ minWidth: 160, flex: 1 }}
                    value={sec.parentId ?? '__root__'}
                    options={moveOptions}
                    onChange={(nextVal) => {
                      const nextParent = nextVal === '__root__' ? null : nextVal;
                      void run(async () => {
                        await onReparentSection(sec.id, nextParent);
                        setMovingId(null);
                      });
                    }}
                  />
                  <Button size="row" variant="secondary" onClick={() => setMovingId(null)}>
                    Done
                  </Button>
                </div>
              ) : (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontWeight: depth === 1 ? 600 : 500,
                    fontSize: depth === 1 ? 13 : 12.5,
                    color: 'var(--cw-text-primary)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{sec.name}</span>
                  {depth > 1 ? <span className="cw-subgroup-tag">Subgroup</span> : null}
                  {typeof sec.itemCount === 'number' && sec.itemCount > 0 ? (
                    <span className="cw-quiet" style={{ fontWeight: 400 }}>
                      ({sec.itemCount})
                    </span>
                  ) : null}
                </span>
              )}
            </div>

            {!isRenaming && !isMoving ? (
              <div style={{ display: 'inline-flex', gap: 2, flexShrink: 0 }}>
                {canAddSub ? (
                  <Tooltip title="Add Subgroup">
                    <Button
                      size="row"
                      variant="ghost"
                      disabled={working || busy}
                      aria-label={`Add Subgroup to ${sec.name}`}
                      onClick={() => {
                        setNewName('');
                        setCreatingParentId(sec.id);
                        setCollapsed((prev) => {
                          const next = new Set(prev);
                          next.delete(sec.id);
                          return next;
                        });
                      }}
                    >
                      <PlusIcon size={13} />
                    </Button>
                  </Tooltip>
                ) : null}
                {onReorderSection ? (
                  <>
                    <Tooltip title="Move Up">
                      <Button
                        size="row"
                        variant="ghost"
                        disabled={working || busy || idx === 0}
                        aria-label={`Move ${sec.name} up`}
                        onClick={() => void run(() => onReorderSection(sec.id, -1))}
                      >
                        <ArrowUpIcon size={13} />
                      </Button>
                    </Tooltip>
                    <Tooltip title="Move Down">
                      <Button
                        size="row"
                        variant="ghost"
                        disabled={working || busy || idx === siblings.length - 1}
                        aria-label={`Move ${sec.name} down`}
                        onClick={() => void run(() => onReorderSection(sec.id, 1))}
                      >
                        <ArrowDownIcon size={13} />
                      </Button>
                    </Tooltip>
                  </>
                ) : null}
                {onReparentSection ? (
                  <Tooltip title="Move to another Section">
                    <Button
                      size="row"
                      variant="ghost"
                      disabled={working || busy}
                      aria-label={`Move ${sec.name}`}
                      onClick={() => setMovingId(sec.id)}
                    >
                      <MoveIcon size={13} />
                    </Button>
                  </Tooltip>
                ) : null}
                {onRenameSection || onRemoveSection ? (
                  <PopoverMenu
                    triggerLabel={<More size={14} />}
                    triggerVariant="ghost"
                    inRow
                    disabled={working || busy}
                    ariaLabel={`Actions for ${sec.name}`}
                    items={[
                      ...(onRenameSection
                        ? [{
                            id: 'rename',
                            label: 'Rename',
                            icon: <EditIcon size={14} />,
                            onSelect: () => {
                              setRenameValue(sec.name);
                              setRenamingId(sec.id);
                            }
                          }]
                        : []),
                      ...(onRemoveSection
                        ? [{
                            id: 'remove',
                            label: depth > 1 ? 'Delete Subgroup' : 'Delete Group',
                            icon: <DeleteIcon size={14} />,
                            danger: true,
                            onSelect: () => setRemoveTarget(sec)
                          }]
                        : [])
                    ]}
                  />
                ) : null}
              </div>
            ) : null}
          </div>
          {hasKids && !isCollapsed ? renderTree(sec.id, depth + 1) : null}
        </React.Fragment>
      );
    });
  };

  const creatingParent = creatingParentId ? byId.get(creatingParentId) ?? null : null;

  return (
    <>
      <Dialog
        open={open}
        title="Manage Groups"
        description={`Organise, rename, reorder or remove Groups. Removing a Group always preserves its ${itemNoun} and Sub groups.`}
        onClose={() => {
          setCreatingParentId(undefined);
          setRenamingId(null);
          setMovingId(null);
          onClose();
        }}
      >
        <div data-testid="manage-sections-dialog" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="cw-quiet">
              {roots.length} {roots.length === 1 ? 'Group' : 'Groups'}
              {sections.length > roots.length ? ` · ${sections.length - roots.length} ${sections.length - roots.length === 1 ? 'Subgroup' : 'Subgroups'}` : ''}
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {parentIdsWithChildren.length > 0 ? (
                <>
                  <Tooltip title="Expand All">
                    <Button
                      size="row"
                      variant="ghost"
                      aria-label="Expand All Groups"
                      onClick={() => setCollapsed(new Set())}
                    >
                      <ExpandAllIcon size={13} />
                    </Button>
                  </Tooltip>
                  <Tooltip title="Collapse All">
                    <Button
                      size="row"
                      variant="ghost"
                      aria-label="Collapse All Groups"
                      onClick={() => setCollapsed(new Set(parentIdsWithChildren))}
                    >
                      <CollapseAllIcon size={13} />
                    </Button>
                  </Tooltip>
                </>
              ) : null}
              {onCreateSection ? (
                <Button
                  variant="primary"
                  data-testid="manage-sections-add-btn"
                  disabled={working || busy}
                  onClick={() => {
                    setNewName('');
                    setCreatingParentId(null);
                  }}
                >
                  + New Group
                </Button>
              ) : null}
            </div>
          </div>

          {creatingParentId !== undefined && onCreateSection ? (
            <form
              data-testid="manage-sections-create-form"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                padding: 10,
                borderRadius: 'var(--cw-radius-md)',
                border: '1px solid var(--cw-border-subtle)',
                background: 'var(--cw-bg-subtle)'
              }}
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = newName.trim();
                if (!trimmed) return;
                void run(async () => {
                  await onCreateSection(trimmed, creatingParentId);
                  setNewName('');
                  setCreatingParentId(undefined);
                });
              }}
            >
              <label style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--cw-text-primary)' }}>
                {creatingParent ? `Add Subgroup in “${creatingParent.name}”` : 'New Group name'}
              </label>
              <div style={{ display: 'flex', gap: 6 }}>
                <Input
                  autoFocus
                  placeholder={creatingParent ? 'Subgroup name' : 'Group name'}
                  value={newName}
                  maxLength={120}
                  onChange={(e) => setNewName(e.target.value)}
                />
                <Button type="submit" variant="primary" disabled={!newName.trim() || working || busy}>
                  {creatingParent ? 'New Subgroup' : 'New Group'}
                </Button>
                <Button variant="secondary" onClick={() => setCreatingParentId(undefined)}>
                  Cancel
                </Button>
              </div>
            </form>
          ) : null}

          {roots.length === 0 ? (
            <p className="cw-note" style={{ margin: 0 }}>
              No Groups yet. Add a Group to organise {itemNoun}.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 340, overflowY: 'auto' }}>
              {renderTree(null, 1)}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={removeTarget !== null}
        title={removeTarget ? `Remove “${removeTarget.name}” Group?` : 'Remove Group?'}
        consequence={`This Group will be removed. Its ${itemNoun} and any Subgroups will be moved to the parent location. No original files will be deleted.`}
        confirmLabel="Confirm"
        destructive
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (!removeTarget || !onRemoveSection) return;
          const id = removeTarget.id;
          setRemoveTarget(null);
          void run(() => onRemoveSection(id));
        }}
      />
    </>
  );
};
