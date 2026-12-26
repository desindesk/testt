import React, { useState } from 'react';
import { ConfirmDialog } from './Overlays';
import { useItemDrag, type DropEffect } from './useItemDrag';

export interface DraggableFile {
  inclusionId: string;
  connectionId: string;
  displayName: string;
  relativePath: string;
  parentRelativePath?: string | null;
  isDirectory: boolean;
}

const clean = (path: string | null | undefined) => (path ?? '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');

/** What dropping these files on this folder would do. Null when it would do nothing or is impossible. */
export function fileDropEffect(files: DraggableFile[], folder: DraggableFile, copy: boolean): 'move' | 'copy' | null {
  if (!folder.isDirectory || files.length === 0) return null;
  const into = clean(folder.relativePath);
  for (const file of files) {
    if (file.inclusionId === folder.inclusionId) return null;
    if (file.connectionId !== folder.connectionId) continue;
    const from = clean(file.relativePath);
    if (file.isDirectory && from && (into === from || into.startsWith(`${from}/`))) return null;
    if (!copy && into && clean(file.parentRelativePath) === into) return null;
  }
  return copy ? 'copy' : 'move';
}

/**
 * Moves or copies real files by drag and drop. Dragging moves and Ctrl or Option copies, as in the file manager.
 * Moving several items, or a folder, asks first, because it changes the real storage.
 */
export function useFileDrop<T extends DraggableFile>(transfer: (operation: 'move' | 'copy', file: T, folder: T) => Promise<void>, onError: (message: string) => void, onDone?: () => Promise<void> | void, onMoved?: (files: T[], folder: T) => void) {
  const drag = useItemDrag<T>();
  const [pending, setPending] = useState<{ files: T[]; folder: T } | null>(null);

  const run = async (operation: 'move' | 'copy', files: T[], folder: T) => {
    const failed: string[] = [];
    for (const file of files) {
      try {
        await transfer(operation, file, folder);
      } catch (error) {
        failed.push(`${file.displayName}: ${error instanceof Error ? error.message : 'not completed'}`);
      }
    }
    await onDone?.();
    if (operation === 'move' && !failed.length) onMoved?.(files, folder);
    if (failed.length) onError(`${failed.length} of ${files.length} could not be ${operation === 'move' ? 'moved' : 'copied'}. ${failed.slice(0, 3).join(' ')}`);
  };

  return {
    source: (enabled: boolean, pick: () => T[]) => drag.source(enabled, pick, 'copyMove'),
    target: (enabled: boolean, folder: T) => drag.target(folder.inclusionId,
      (files, event) => (enabled ? fileDropEffect(files, folder, event.ctrlKey || event.altKey) : null),
      (files, effect: DropEffect) => {
        if (effect === 'move' && (files.length > 1 || files.some((f) => f.isDirectory))) setPending({ files, folder });
        else void run(effect === 'copy' ? 'copy' : 'move', files, folder);
      }),
    dialog: (
      <ConfirmDialog open={pending !== null} title={pending ? `Move ${pending.files.length === 1 ? `"${pending.files[0]!.displayName}"` : `${pending.files.length} items`} to "${pending.folder.displayName}"?` : ''}
        consequence="This moves the real files in your storage. Nothing is replaced: if a name is already used, both are kept."
        confirmLabel="Move" onCancel={() => setPending(null)}
        onConfirm={() => { const { files, folder } = pending!; setPending(null); void run('move', files, folder); }} />
    )
  };
}
