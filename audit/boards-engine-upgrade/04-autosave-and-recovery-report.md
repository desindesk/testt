# 04 — Autosave, Offline Persistence & Crash Recovery Report

## Architecture (`packages/ui/src/boards/boardAutosave.ts`)
- Every mutating canvas action (`update_item`, `batch_update`, `delete_item`, `update_meta`) is enqueued into `BoardAutosaveQueue`, scoped strictly to `cwos_board_autosave_queue_v1_<preferenceScopeKey>_<boardId>`.
- **Write-ahead local persistence:** Operations are persisted to `localStorage` *before* dispatching network requests.
- **Coalescing:** Consecutive `update_item` patches for the same item or `update_meta` patches merge in-place, preventing redundant network writes during typing or rapid adjustments. Deleting an item drops any superseded pending updates for that item.
- **Honest Save Status Indicator (`data-testid="board-autosave-status"`):**
  - `Saving…` — active network flush in progress.
  - `Saved locally` — durably queued locally, awaiting flush.
  - `Synced` — server returned HTTP 2xx and queue is empty.
  - `Offline — Saved locally` — `navigator.onLine === false`; automatically flushes on `window.addEventListener('online')`.
  - `Sync failed — Retry` — clickable danger button that immediately retries flushing the durable queue.
- **Crash & Tab-Close Recovery:**
  - `beforeunload` warns only when `autosaveQueue.getPendingCount() > 0`.
  - On reopen / restart, `new BoardAutosaveQueue(scopeKey, boardId)` reloads pending ops from storage and flushes automatically.

## Verification Evidence
- Unit test `persists BoardAutosaveQueue locally, coalesces updates, recovers across restarts, and handles retry honestly` in `tests/unit/boards-engine-upgrade.test.tsx`: **PASS**.
