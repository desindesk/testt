import { StorageProviderKind } from '@cwos/domain';
import { SafeFileOperationInput, executeSafeFileOperation } from './file-operations/executor';
import { inspectMetadataOnly } from './indexing/metadata-indexer';
import { SourceDirectoryMonitor } from './monitoring/monitor';
import { scanDirectoryBounded } from './scanning/scanner';

export type UtilityWorkerRequest =
  | { id: string; kind: 'health' }
  | {
      id: string;
      kind: 'scan';
      rootPath: string;
      providerKind?: 'local_fs' | 'nas_smb';
      maxEntries?: number;
      maxDepth?: number;
      offset?: number;
      limit?: number;
    }
  | { id: string; kind: 'reconcile'; connectionId: string; rootPath: string; providerKind?: 'local_fs' | 'nas_smb' }
  | { id: string; kind: 'inspect_metadata'; filePath: string; providerKind?: StorageProviderKind }
  | { id: string; kind: 'execute_file_op'; input: SafeFileOperationInput }
  | { id: string; kind: 'cancel'; targetRequestId: string }
  | { id: string; kind: 'shutdown' };

export type UtilityWorkerResponse =
  | { id: string; ok: true; result: unknown }
  | { id: string; ok: false; error: string };

const monitor = new SourceDirectoryMonitor();
const activeAbortControllers = new Map<string, AbortController>();

export async function handleUtilityRequest(req: UtilityWorkerRequest): Promise<UtilityWorkerResponse> {
  if (req.kind === 'health') {
    return { id: req.id, ok: true, result: { healthy: true, pid: process.pid } };
  }
  if (req.kind === 'cancel') {
    const controller = activeAbortControllers.get(req.targetRequestId);
    if (controller) {
      controller.abort();
      activeAbortControllers.delete(req.targetRequestId);
      return { id: req.id, ok: true, result: { cancelled: true } };
    }
    return { id: req.id, ok: true, result: { cancelled: false } };
  }
  if (req.kind === 'shutdown') {
    for (const c of activeAbortControllers.values()) {
      c.abort();
    }
    activeAbortControllers.clear();
    monitor.stopAll();
    return { id: req.id, ok: true, result: { stopped: true } };
  }

  const controller = new AbortController();
  activeAbortControllers.set(req.id, controller);
  try {
    switch (req.kind) {
      case 'scan': {
        const result = await scanDirectoryBounded({
          rootPath: req.rootPath,
          providerKind: req.providerKind,
          maxEntries: req.maxEntries,
          maxDepth: req.maxDepth,
          offset: req.offset,
          limit: req.limit,
          signal: controller.signal
        });
        return { id: req.id, ok: true, result };
      }
      case 'reconcile': {
        const result = await monitor.reconcileSource(req.connectionId, req.rootPath, req.providerKind);
        return { id: req.id, ok: true, result };
      }
      case 'inspect_metadata': {
        const result = inspectMetadataOnly(req.filePath, { providerKind: req.providerKind });
        return { id: req.id, ok: true, result };
      }
      case 'execute_file_op': {
        const result = await executeSafeFileOperation(req.input);
        return { id: req.id, ok: true, result };
      }
    }
  } catch (err) {
    return {
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : 'Utility worker failure'
    };
  } finally {
    activeAbortControllers.delete(req.id);
  }
}

// Electron utilityProcess / Node child_process parentPort listener
const maybeParentPort = (process as unknown as { parentPort?: { on: (ev: string, fn: (msg: { data: UtilityWorkerRequest }) => void) => void; postMessage: (msg: UtilityWorkerResponse) => void } }).parentPort;

if (maybeParentPort) {
  maybeParentPort.on('message', (event) => {
    void handleUtilityRequest(event.data).then((resp) => maybeParentPort.postMessage(resp));
  });
}
