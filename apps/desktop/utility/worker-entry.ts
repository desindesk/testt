import { SafeFileOperationInput, executeSafeFileOperation } from './file-operations/executor';
import { SourceDirectoryMonitor } from './monitoring/monitor';
import { scanDirectoryBounded } from './scanning/scanner';

export type UtilityWorkerRequest =
  | { id: string; kind: 'scan'; rootPath: string; providerKind?: 'local_fs' | 'nas_smb'; maxEntries?: number }
  | { id: string; kind: 'reconcile'; connectionId: string; rootPath: string; providerKind?: 'local_fs' | 'nas_smb' }
  | { id: string; kind: 'execute_file_op'; input: SafeFileOperationInput };

export type UtilityWorkerResponse =
  | { id: string; ok: true; result: unknown }
  | { id: string; ok: false; error: string };

const monitor = new SourceDirectoryMonitor();

export async function handleUtilityRequest(req: UtilityWorkerRequest): Promise<UtilityWorkerResponse> {
  try {
    switch (req.kind) {
      case 'scan': {
        const result = await scanDirectoryBounded({
          rootPath: req.rootPath,
          providerKind: req.providerKind,
          maxEntries: req.maxEntries
        });
        return { id: req.id, ok: true, result };
      }
      case 'reconcile': {
        const result = await monitor.reconcileSource(req.connectionId, req.rootPath, req.providerKind);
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
  }
}

// Electron utilityProcess / Node child_process parentPort listener
const maybeParentPort = (process as unknown as { parentPort?: { on: (ev: string, fn: (msg: { data: UtilityWorkerRequest }) => void) => void; postMessage: (msg: UtilityWorkerResponse) => void } }).parentPort;

if (maybeParentPort) {
  maybeParentPort.on('message', (event) => {
    void handleUtilityRequest(event.data).then((resp) => maybeParentPort.postMessage(resp));
  });
}
