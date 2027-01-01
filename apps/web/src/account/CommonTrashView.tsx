import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Checkbox, Input } from 'antd';
import {
  Button,
  ConfirmDialog,
  ContextualState,
  DeleteIcon,
  LoadingRows,
  RestoreRecordIcon,
  SegmentedControl,
  formatDate,
  showToast,
} from '@cwos/ui';
import { webApiClient } from '../api/client';

export type CommonTrashModule = 'all' | 'projects' | 'tasks' | 'boards' | 'schedule';

export interface CommonTrashEntry {
  id: string;
  module: Exclude<CommonTrashModule, 'all'>;
  moduleLabel: string;
  name: string;
  originalLocation: string;
  trashedAt: string | null;
  canRestore: boolean;
  canPermanentlyDelete: boolean;
}

export interface CommonTrashViewProps {
  trashedProjects: Array<{
    id: string;
    name: string;
    trashedAt?: string | null;
    effectiveAccess?: string;
    sectionName?: string | null;
  }>;
  isOffline: boolean;
  onAfterChange: () => Promise<void> | void;
}

export const CommonTrashView: React.FC<CommonTrashViewProps> = ({
  trashedProjects,
  isOffline,
  onAfterChange,
}) => {
  const [items, setItems] = useState<CommonTrashEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState<CommonTrashModule>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState<CommonTrashEntry | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tasksRes, boardsRes, scheduleRes] = await Promise.allSettled([
        webApiClient.listMyWorkTasks(true),
        webApiClient.listTrashedBoards(),
        webApiClient.listDeletedScheduleItems(null),
      ]);

      const next: CommonTrashEntry[] = [];

      for (const proj of trashedProjects) {
        next.push({
          id: proj.id,
          module: 'projects',
          moduleLabel: 'Project',
          name: proj.name,
          originalLocation: proj.sectionName ? `Projects / ${proj.sectionName}` : 'Projects',
          trashedAt: proj.trashedAt ?? null,
          canRestore: true,
          canPermanentlyDelete: proj.effectiveAccess === 'full',
        });
      }

      if (tasksRes.status === 'fulfilled') {
        for (const task of tasksRes.value.tasks) {
          if (task.trashedAt || (task as { lifecycle?: string }).lifecycle === 'trashed') {
            next.push({
              id: task.id,
              module: 'tasks',
              moduleLabel: 'Task',
              name: task.title,
              originalLocation: task.projectName ? `${task.projectName} · Tasks` : 'My Work · Tasks',
              trashedAt: task.trashedAt ?? null,
              canRestore: (task as { canRestore?: boolean }).canRestore !== false,
              canPermanentlyDelete: false,
            });
          }
        }
      }

      if (boardsRes.status === 'fulfilled') {
        for (const board of boardsRes.value.boards) {
          next.push({
            id: board.id,
            module: 'boards',
            moduleLabel: 'Board',
            name: board.name,
            originalLocation: 'Boards',
            trashedAt: (board as { trashedAt?: string | null }).trashedAt ?? null,
            canRestore: true,
            canPermanentlyDelete: false,
          });
        }
      }

      if (scheduleRes.status === 'fulfilled') {
        for (const item of scheduleRes.value.items) {
          next.push({
            id: item.id,
            module: 'schedule',
            moduleLabel: (item as { kind?: string; itemType?: string }).kind === 'meeting' || (item as { itemType?: string }).itemType === 'meeting' ? 'Meeting' : 'Schedule',
            name: item.title,
            originalLocation: item.projectName ? `${item.projectName} · Schedule` : 'Schedule',
            trashedAt: (item as { deletedAt?: string | null; trashedAt?: string | null }).deletedAt ?? (item as { trashedAt?: string | null }).trashedAt ?? null,
            canRestore: true,
            canPermanentlyDelete: false,
          });
        }
      }

      next.sort((a, b) => (b.trashedAt ?? '').localeCompare(a.trashedAt ?? ''));
      setItems(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Trash.');
    } finally {
      setLoading(false);
    }
  }, [trashedProjects]);

  useEffect(() => {
    if (!isOffline) {
      void loadAll();
    } else {
      setLoading(false);
    }
  }, [isOffline, loadAll]);

  const counts = useMemo(() => {
    const map: Record<CommonTrashModule, number> = {
      all: items.length,
      projects: 0,
      tasks: 0,
      boards: 0,
      schedule: 0,
    };
    for (const item of items) map[item.module] += 1;
    return map;
  }, [items]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (moduleFilter !== 'all' && item.module !== moduleFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.originalLocation.toLowerCase().includes(q) ||
        item.moduleLabel.toLowerCase().includes(q)
      );
    });
  }, [items, moduleFilter, search]);

  const restoreEntry = async (entry: CommonTrashEntry) => {
    setBusyId(entry.id);
    try {
      if (entry.module === 'projects') await webApiClient.restoreProject(entry.id);
      else if (entry.module === 'tasks') await webApiClient.restoreTask(entry.id);
      else if (entry.module === 'boards') await webApiClient.restorePersonalBoard(entry.id);
      else if (entry.module === 'schedule') await webApiClient.restoreScheduleItem(entry.id);
      setItems((prev) => prev.filter((item) => !(item.id === entry.id && item.module === entry.module)));
      setSelectedIds((prev) => prev.filter((k) => k !== `${entry.module}:${entry.id}`));
      showToast(`Restored “${entry.name}”.`);
      await onAfterChange();
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Could not restore “${entry.name}”.`);
    } finally {
      setBusyId(null);
    }
  };

  const restoreSelected = async () => {
    const targets = visible.filter((item) => selectedIds.includes(`${item.module}:${item.id}`) && item.canRestore);
    for (const entry of targets) {
      await restoreEntry(entry);
    }
  };

  const permanentlyDeleteEntry = async (entry: CommonTrashEntry) => {
    setBusyId(entry.id);
    try {
      if (entry.module === 'projects') {
        await webApiClient.permanentlyDeleteProject(entry.id);
        setItems((prev) => prev.filter((item) => !(item.id === entry.id && item.module === entry.module)));
        setSelectedIds((prev) => prev.filter((k) => k !== `${entry.module}:${entry.id}`));
        showToast(`Permanently deleted “${entry.name}”.`);
        await onAfterChange();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Could not permanently delete “${entry.name}”.`);
    } finally {
      setBusyId(null);
      setPermanentDeleteTarget(null);
    }
  };

  return (
    <section className="cw-settings-card" data-testid="common-trash-view">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0 }}>Common Trash</h2>
          <p className="cw-quiet" style={{ margin: '4px 0 0' }}>
            Recover deleted Projects, Tasks, Boards, Meetings, and Schedule items you have permission to manage.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {selectedIds.length > 0 ? (
            <Button variant="primary" disabled={isOffline || busyId !== null} onClick={() => void restoreSelected()}>
              <RestoreRecordIcon size={14} /> Restore selected ({selectedIds.length})
            </Button>
          ) : null}
          <Button variant="secondary" disabled={isOffline || loading} onClick={() => void loadAll()}>
            Refresh
          </Button>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 14 }}>
        <SegmentedControl<CommonTrashModule>
          mode="group"
          ariaLabel="Filter Trash by module"
          testId="common-trash-filter"
          value={moduleFilter}
          onChange={setModuleFilter}
          options={[
            { id: 'all', label: `All (${counts.all})` },
            { id: 'projects', label: `Projects (${counts.projects})` },
            { id: 'tasks', label: `Tasks (${counts.tasks})` },
            { id: 'boards', label: `Boards (${counts.boards})` },
            { id: 'schedule', label: `Schedule & Meetings (${counts.schedule})` },
          ]}
        />
        <Input.Search
          allowClear
          placeholder="Search deleted items…"
          aria-label="Search deleted items"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ width: 240, maxWidth: '100%' }}
        />
      </div>

      <div style={{ marginTop: 14 }}>
        {isOffline ? (
          <ContextualState
            kind="unavailable"
            title="Trash is unavailable offline"
            message="Reconnect to view and restore deleted items."
          />
        ) : loading ? (
          <LoadingRows label="Loading deleted items" columns={3} />
        ) : error ? (
          <ContextualState
            kind="unavailable"
            title="Could not load Trash"
            message={error}
            action={<Button onClick={() => void loadAll()}>Try again</Button>}
          />
        ) : visible.length === 0 ? (
          <ContextualState
            kind="empty"
            title={search.trim() ? 'No matching deleted items' : 'Trash is empty'}
            message={
              search.trim()
                ? 'Try clearing your search or switching the module filter.'
                : 'Deleted items you are authorised to recover appear here.'
            }
          />
        ) : (
          <div className="cw-person-list" role="list" aria-label="Deleted items">
            {visible.map((entry) => {
              const key = `${entry.module}:${entry.id}`;
              const checked = selectedIds.includes(key);
              const isBusy = busyId === entry.id;
              return (
                <div
                  key={key}
                  role="listitem"
                  data-testid={`common-trash-row-${entry.id}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '10px 12px',
                    borderBottom: '1px solid var(--cw-border-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                    <Checkbox
                      checked={checked}
                      disabled={!entry.canRestore || isBusy}
                      aria-label={`Select ${entry.name}`}
                      onChange={(e) =>
                        setSelectedIds((prev) =>
                          e.target.checked ? [...prev, key] : prev.filter((id) => id !== key)
                        )
                      }
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <strong style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {entry.name}
                        </strong>
                        <span className="cw-section-badge">{entry.moduleLabel}</span>
                      </div>
                      <div className="cw-quiet" style={{ fontSize: 12, marginTop: 2 }}>
                        {entry.originalLocation}
                        {entry.trashedAt ? ` · Deleted ${formatDate(entry.trashedAt)}` : ''}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    {entry.canRestore ? (
                      <Button
                        size="row"
                        variant="secondary"
                        disabled={isBusy}
                        onClick={() => void restoreEntry(entry)}
                      >
                        <RestoreRecordIcon size={13} /> Restore
                      </Button>
                    ) : null}
                    {entry.canPermanentlyDelete ? (
                      <Button
                        size="row"
                        variant="ghost"
                        danger
                        disabled={isBusy}
                        aria-label={`Permanently delete ${entry.name}`}
                        onClick={() => setPermanentDeleteTarget(entry)}
                      >
                        <DeleteIcon size={13} />
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={permanentDeleteTarget !== null}
        title={permanentDeleteTarget ? `Permanently delete “${permanentDeleteTarget.name}”?` : 'Permanently delete?'}
        consequence="This cannot be undone. Customer files in connected storage are not physically deleted."
        confirmLabel="Confirm"
        destructive
        onCancel={() => setPermanentDeleteTarget(null)}
        onConfirm={() => {
          if (permanentDeleteTarget) void permanentlyDeleteEntry(permanentDeleteTarget);
        }}
      />
    </section>
  );
};
