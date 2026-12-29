# 06 — Collaboration, Sync & Conflict Report

- **Access Levels Enforced Server-Side:** `owner`, `edit`, `comment`, `view` (`VisualBoardsService.resolveBoardAccess`). View-only and comment-only members cannot create, update, move, resize, or delete items.
- **Record Access Independence:** Referencing a Project, Task, Note, or File on a shared Board never grants access to that underlying record. Inaccessible records render honestly as unavailable (`sourceStatus: 'unavailable'`), and live Progress editing checks the underlying record's permissions and revision (`rowRevision` / `fieldRevisions`).
- **Incremental Sync & Coalescing:** `BoardAutosaveQueue` sends incremental item patches and batch position updates rather than overwriting the full board payload, preventing unrelated edits from colliding.
- **Offline Reconnection:** Pending local queue operations flush in FIFO order upon `online` event or manual `Retry`.
- **Limitation:** Real-time multi-cursor CRDT presence is out of scope for the current HTTP+revision sync architecture; concurrent edits to the same card resolve via latest-committed patch + server revision checks on linked CWOS records.
