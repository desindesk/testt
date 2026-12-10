import type { CreativeWorkDesktopApi } from '@cwos/desktop-contracts';
import type { TaskScalarPatch, TaskSummaryRecord } from '@cwos/domain';
import {
  cacheBrowserTasks,
  listBrowserDrafts,
  removeBrowserTask,
  saveBrowserTaskAndEnqueueOp
} from '../offline/indexedDbStore';

export interface LocalTaskSave {
  task: TaskSummaryRecord;
  operationType: 'task_create' | 'task_update';
  payload: TaskScalarPatch & {
    projectId?: string | null;
    assigneeMembershipIds?: string[];
    assigneeTeamIds?: string[];
  };
  baseFieldRevisions?: Record<string, number>;
}

/** Device-durable Tasks: encrypted SQLite in the desktop app, IndexedDB in a browser. */
export interface TaskLocalStore {
  list(): Promise<Array<{ task: TaskSummaryRecord; pending: boolean }>>;
  /** Resolves only after the Task and its queued change are committed together. */
  save(input: LocalTaskSave): Promise<void>;
  cache(tasks: readonly TaskSummaryRecord[]): Promise<void>;
  remove(taskId: string): Promise<void>;
}

const isPending = (state: string) => state !== 'server_accepted' && state !== 'conflict';

const browserStore: TaskLocalStore = {
  async list() {
    const { records } = await listBrowserDrafts();
    return records.flatMap((r) =>
      r.recordKind === 'task' && r.task ? [{ task: r.task, pending: isPending(r.syncState) }] : []
    );
  },
  save: saveBrowserTaskAndEnqueueOp,
  cache: cacheBrowserTasks,
  remove: removeBrowserTask
};

const desktopStore = (bridge: CreativeWorkDesktopApi): TaskLocalStore => ({
  async list() {
    const records = await bridge.listLocalRecords();
    return records.flatMap((r) =>
      r.recordKind === 'task' && r.summary ? [{ task: r.summary, pending: isPending(r.syncState) }] : []
    );
  },
  async save({ task, operationType, payload, baseFieldRevisions }) {
    await bridge.saveLocalDraftAndEnqueueOp({
      recordKind: 'task',
      recordId: task.id,
      projectId: task.projectId ?? task.id,
      title: task.title,
      content: task.description,
      task: { payload, summary: task },
      baseRevision: operationType === 'task_create' ? 0 : task.rowRevision,
      baseFieldRevisions,
      dependsOn: []
    });
  },
  // The main process owns this cache and refreshes it from authorised sync deltas, including removals.
  async cache() {
    await bridge.syncNow();
  },
  async remove() {
    await bridge.syncNow();
  }
});

export const createTaskLocalStore = (bridge: CreativeWorkDesktopApi | null | undefined): TaskLocalStore =>
  bridge ? desktopStore(bridge) : browserStore;
