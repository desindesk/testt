import React, { useMemo, useState } from 'react';
import { Collapse, Input, Select, type CollapseProps } from 'antd';
import { Button } from '../components/Button';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  DeleteIcon,
  EditIcon,
  More,
  PlusIcon
} from '../components/Icons';
import { ConfirmDialog, Dialog, PopoverMenu, type MenuItem } from '../components/Overlays';
import type { OthersSectionModel } from './WorkSpaceTypes';

export const MAX_OTHERS_SECTION_DEPTH = 3;

export function getOthersSectionDepth(
  sections: readonly OthersSectionModel[],
  sectionId: string | null
): number {
  if (!sectionId) return 0;
  const byId = new Map(sections.map((s) => [s.id, s]));
  let depth = 0;
  let cur: string | null = sectionId;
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

export function canAddOthersSubsection(
  sections: readonly OthersSectionModel[],
  parentId: string | null
): boolean {
  return getOthersSectionDepth(sections, parentId) < MAX_OTHERS_SECTION_DEPTH;
}

export function createOthersSection(
  sections: readonly OthersSectionModel[],
  name: string,
  parentId: string | null
): { sections: OthersSectionModel[]; created: OthersSectionModel } | null {
  const trimmed = name.trim();
  if (!trimmed) return null;
  if (!canAddOthersSubsection(sections, parentId)) return null;
  const siblings = sections.filter((s) => s.parentId === parentId);
  const maxOrder = siblings.reduce((m, s) => Math.max(m, s.sortOrder), -1);
  const created: OthersSectionModel = {
    id: `osec-${crypto.randomUUID().slice(0, 8)}`,
    name: trimmed,
    parentId,
    sortOrder: maxOrder + 1
  };
  return { sections: [...sections, created], created };
}

export function reorderOthersSibling(
  sections: readonly OthersSectionModel[],
  sectionId: string,
  delta: -1 | 1
): OthersSectionModel[] {
  const target = sections.find((s) => s.id === sectionId);
  if (!target) return [...sections];
  const siblings = sections
    .filter((s) => s.parentId === target.parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const idx = siblings.findIndex((s) => s.id === sectionId);
  const nextIdx = idx + delta;
  if (idx < 0 || nextIdx < 0 || nextIdx >= siblings.length) return [...sections];
  const swapped = [...siblings];
  const [moved] = swapped.splice(idx, 1);
  swapped.splice(nextIdx, 0, moved!);
  const orderById = new Map(swapped.map((s, i) => [s.id, i]));
  return sections.map((s) => (orderById.has(s.id) ? { ...s, sortOrder: orderById.get(s.id)! } : s));
}

/**
 * Safe Section removal (§12):
 * Promotes all direct items and direct child Subsections to the surviving parent.
 * Never deletes any file, folder, or registered source.
 */
export function removeOthersSectionSafely(
  sections: readonly OthersSectionModel[],
  assignments: Readonly<Record<string, string>>,
  sectionId: string
): { sections: OthersSectionModel[]; assignments: Record<string, string> } {
  const target = sections.find((s) => s.id === sectionId);
  if (!target) return { sections: [...sections], assignments: { ...assignments } };
  const survivingParent = target.parentId;
  const nextSections = sections
    .filter((s) => s.id !== sectionId)
    .map((s) => (s.parentId === sectionId ? { ...s, parentId: survivingParent } : s));
  const nextAssignments: Record<string, string> = {};
  for (const [itemId, assignedSecId] of Object.entries(assignments)) {
    if (assignedSecId === sectionId) {
      if (survivingParent) nextAssignments[itemId] = survivingParent;
    } else {
      nextAssignments[itemId] = assignedSecId;
    }
  }
  return { sections: nextSections, assignments: nextAssignments };
}

export interface OthersSectionsPanelProps {
  sections: readonly OthersSectionModel[];
  assignments: Readonly<Record<string, string>>;
  canEdit: boolean;
  /** Renders the direct items assigned to a given sectionId (in current List or Gallery layout). */
  renderSectionItems: (sectionId: string) => React.ReactNode;
  countSectionItems: (sectionId: string) => number;
  onAddSubsection: (parentId: string, name: string) => void;
  onRenameSection: (sectionId: string, nextName: string) => void;
  onMoveSection: (sectionId: string, delta: -1 | 1) => void;
  onRemoveSection: (sectionId: string) => void;
}

export const OthersSectionsPanel: React.FC<OthersSectionsPanelProps> = ({
  sections,
  assignments,
  canEdit,
  renderSectionItems,
  countSectionItems,
  onAddSubsection,
  onRenameSection,
  onMoveSection,
  onRemoveSection
}) => {
  const [folded, setFolded] = useState<Set<string>>(() => new Set());
  const [addingSubFor, setAddingSubFor] = useState<OthersSectionModel | null>(null);
  const [subName, setSubName] = useState('');
  const [renaming, setRenaming] = useState<OthersSectionModel | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [removing, setRemoving] = useState<OthersSectionModel | null>(null);

  const byParent = useMemo(() => {
    const map = new Map<string | null, OthersSectionModel[]>();
    for (const sec of sections) {
      const list = map.get(sec.parentId) ?? [];
      list.push(sec);
      map.set(sec.parentId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.sortOrder - b.sortOrder);
    }
    return map;
  }, [sections]);

  const totalCount = (sectionId: string): number => {
    const direct = countSectionItems(sectionId);
    const children = byParent.get(sectionId) ?? [];
    return direct + children.reduce((sum, child) => sum + totalCount(child.id), 0);
  };

  const syncKeys = (groupIds: readonly string[], active: string | string[]) => {
    const open = new Set(Array.isArray(active) ? active : [active]);
    setFolded((prev) => {
      const next = new Set(prev);
      for (const id of groupIds) {
        if (open.has(id)) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const renderLevel = (parentId: string | null, depth: number): React.ReactNode => {
    const siblings = byParent.get(parentId) ?? [];
    if (!siblings.length) return null;
    const ids = siblings.map((s) => s.id);
    const activeKeys = ids.filter((id) => !folded.has(id));
    const items: CollapseProps['items'] = siblings.map((sec, idx) => {
      const canSub = depth < MAX_OTHERS_SECTION_DEPTH;
      const count = totalCount(sec.id);
      const directContent = renderSectionItems(sec.id);
      const childSections = renderLevel(sec.id, depth + 1);
      const menuItems: MenuItem[] = [
        ...(canEdit && canSub
          ? [{
              id: 'add-sub',
              group: 'create',
              label: 'Add Subsection',
              icon: <PlusIcon size={14} />,
              onSelect: () => { setSubName(''); setAddingSubFor(sec); }
            }]
          : []),
        ...(canEdit
          ? [
              {
                id: 'move-up',
                group: 'order',
                label: 'Move Up',
                icon: <ArrowUpIcon size={14} />,
                disabled: idx === 0,
                onSelect: () => onMoveSection(sec.id, -1)
              },
              {
                id: 'move-down',
                group: 'order',
                label: 'Move Down',
                icon: <ArrowDownIcon size={14} />,
                disabled: idx === siblings.length - 1,
                onSelect: () => onMoveSection(sec.id, 1)
              },
              {
                id: 'rename',
                group: 'edit',
                label: 'Rename Section',
                icon: <EditIcon size={14} />,
                onSelect: () => { setRenameValue(sec.name); setRenaming(sec); }
              },
              {
                id: 'remove',
                group: 'delete',
                label: 'Remove Section',
                icon: <DeleteIcon size={14} />,
                danger: true,
                onSelect: () => setRemoving(sec)
              }
            ]
          : [])
      ];

      return {
        key: sec.id,
        className: depth === 1 ? 'cw-section-collapse-panel cw-gallery-group' : 'cw-subsection-collapse-panel cw-gallery-group',
        label: (
          <div
            className="cw-collapse-header-row"
            data-testid={`others-section-${sec.id}`}
            data-section-depth={depth}
          >
            <div className="cw-project-main">
              <span className="cw-group-name">{sec.name}</span>
              <span className="cw-section-badge">
                {count} {count === 1 ? 'item' : 'items'}
              </span>
            </div>
            {menuItems.length > 0 ? (
              <div onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
                <PopoverMenu
                  triggerLabel={<More size={14} />}
                  triggerVariant="ghost"
                  inRow
                  ariaLabel={`Section actions for ${sec.name}`}
                  items={menuItems}
                />
              </div>
            ) : null}
          </div>
        ),
        children: (
          <div className="cw-section-collapse-body">
            {/* Direct records appear BEFORE nested Subsections (§11) */}
            {directContent}
            {childSections}
            {!directContent && !childSections ? (
              <p className="cw-collapse-empty">No files or folders in this Section yet. Use an item’s menu to move it here.</p>
            ) : null}
          </div>
        )
      };
    });

    return (
      <Collapse
        className={depth === 1 ? 'cw-sections-collapse' : 'cw-subsections-collapse'}
        data-testid={depth === 1 ? 'others-sections-collapse' : `others-subsections-collapse-${parentId}`}
        activeKey={activeKeys}
        onChange={(nextKeys) => syncKeys(ids, nextKeys)}
        items={items}
        destroyOnHidden
      />
    );
  };

  void assignments;
  if (!sections.length) return null;

  return (
    <div className="cw-others-sections" data-testid="others-sections-root">
      {renderLevel(null, 1)}

      <Dialog
        open={addingSubFor !== null}
        title={addingSubFor ? `Add Subsection in “${addingSubFor.name}”` : 'Add Subsection'}
        onClose={() => setAddingSubFor(null)}
      >
        <form
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!addingSubFor || !subName.trim()) return;
            onAddSubsection(addingSubFor.id, subName.trim());
            setAddingSubFor(null);
          }}
        >
          <label className="cw-field">
            <span>Subsection name</span>
            <Input
              autoFocus
              aria-label="Subsection name"
              data-testid="others-subsection-name-input"
              maxLength={120}
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
            />
          </label>
          <div className="cw-dialog-actions">
            <Button type="button" onClick={() => setAddingSubFor(null)}>Cancel</Button>
            <Button type="submit" variant="primary" data-testid="others-subsection-create-btn" disabled={!subName.trim()}>
              Add Subsection
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={renaming !== null}
        title="Rename Section"
        onClose={() => setRenaming(null)}
      >
        <form
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--cw-space-3)' }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!renaming || !renameValue.trim()) return;
            onRenameSection(renaming.id, renameValue.trim());
            setRenaming(null);
          }}
        >
          <label className="cw-field">
            <span>Section name</span>
            <Input
              autoFocus
              aria-label="Section name"
              maxLength={120}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
            />
          </label>
          <div className="cw-dialog-actions">
            <Button type="button" onClick={() => setRenaming(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={!renameValue.trim()}>Save</Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={removing !== null}
        destructive
        title={removing ? `Remove “${removing.name}” Section?` : 'Remove Section?'}
        consequence="The Section will be removed. Its files and folders will remain available in their original storage."
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) onRemoveSection(removing.id);
          setRemoving(null);
        }}
      />
    </div>
  );
};

export const AssignOthersSectionDialog: React.FC<{
  open: boolean;
  itemName: string;
  currentSectionId: string | null;
  sections: readonly OthersSectionModel[];
  onAssign: (sectionId: string | null) => void;
  onClose: () => void;
}> = ({ open, itemName, currentSectionId, sections, onAssign, onClose }) => {
  const [selected, setSelected] = useState<string>(currentSectionId ?? '');

  React.useEffect(() => {
    if (open) setSelected(currentSectionId ?? '');
  }, [open, currentSectionId]);

  const options = useMemo(() => {
    const byParent = new Map<string | null, OthersSectionModel[]>();
    for (const s of sections) {
      const list = byParent.get(s.parentId) ?? [];
      list.push(s);
      byParent.set(s.parentId, list);
    }
    for (const list of byParent.values()) list.sort((a, b) => a.sortOrder - b.sortOrder);
    const flat: Array<{ value: string; label: string }> = [{ value: '', label: 'Ungrouped (Others root)' }];
    const walk = (parentId: string | null, prefix: string) => {
      for (const s of byParent.get(parentId) ?? []) {
        flat.push({ value: s.id, label: prefix ? `${prefix} / ${s.name}` : s.name });
        walk(s.id, prefix ? `${prefix} / ${s.name}` : s.name);
      }
    };
    walk(null, '');
    return flat;
  }, [sections]);

  return (
    <Dialog open={open} title={`Move “${itemName}” to Section`} onClose={onClose}>
      <p className="cw-note" style={{ margin: 0 }}>
        Sections organise items inside Others without moving or modifying files in your storage.
      </p>
      <div className="cw-field">
        <span>Section</span>
        <Select
          aria-label="Section"
          value={selected}
          onChange={setSelected}
          options={options}
        />
      </div>
      <div className="cw-dialog-actions">
        <Button type="button" onClick={onClose}>Cancel</Button>
        <Button type="button" variant="primary" data-testid="others-assign-section-confirm" onClick={() => { onAssign(selected || null); onClose(); }}>
          Save
        </Button>
      </div>
    </Dialog>
  );
};
